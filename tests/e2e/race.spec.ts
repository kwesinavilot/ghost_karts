import { expect, test, type Page } from '@playwright/test';

type Hook = {
  __ghostPrix: {
    phase: string;
    race: {
      clock: { elapsed: number };
      paused: boolean;
      results: { name: string; finished: boolean }[];
      player: { loc: { laps: number }; item: { held: string; roulette: number } };
      items: { shells: { active: boolean }[] };
    };
    setTrack(id: string): void;
    useItem(): boolean;
    startRace(o?: { laps?: number; auto?: boolean }): void;
    setAuto(v: boolean): void;
    advance(s: number): void;
  };
};

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

for (const id of ['sunny', 'spooky'] as const) {
  test(`menu to results on ${id} lists six karts`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator('#menu-panel')).toBeVisible();
    await expect(page.locator('#mode-picker')).toBeVisible();
    await page.locator('#mode-free').click();
    await page.locator(`button[data-track="${id}"]`).click();
    await expect(page.locator(`button[data-track="${id}"]`)).toHaveClass(/sel/);
    await page.locator('button[data-laps="2"]').click();
    await page.locator('#start').click();
    await expect(page.locator('#menu-panel')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.phase)).toMatch(/grid|countdown/);
    await page.evaluate(() => {
      const h = (window as unknown as Hook).__ghostPrix;
      h.setAuto(true);
      for (let i = 0; i < 60 && h.phase !== 'results'; i++) h.advance(10);
    });
    await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.phase), { timeout: 15000 }).toBe('results');
    await expect(page.locator('#results-panel tr')).toHaveCount(6, { timeout: 15000 });
    await page.locator('#to-menu').click();
    await expect(page.locator('#menu-panel')).toBeVisible();
    // Back in the same mode view, not the picker
    await expect(page.locator('#free-box')).toBeVisible();
    await expect(page.locator('#mode-picker')).toBeHidden();
    // Choices persist for the session
    await expect(page.locator('button[data-laps="2"]')).toHaveClass(/sel/);
    expect(errors).toEqual([]);
  });
}

for (const id of ['sunny', 'spooky'] as const) {
  test(`scripted player completes 3 laps on ${id} with items and AI`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    const out = await page.evaluate((trackId) => {
      const h = (window as unknown as Hook).__ghostPrix;
      h.setTrack(trackId);
      h.startRace({ laps: 3, auto: true });
      // Give the player a shell part way through and fire it
      h.advance(30);
      h.race.player.item.roulette = 0;
      h.race.player.item.held = 'shell';
      const fired = h.useItem();
      const shellOut = h.race.items.shells.some((s) => s.active);
      for (let i = 0; i < 60 && h.phase !== 'results'; i++) h.advance(10);
      return {
        phase: h.phase,
        laps: h.race.player.loc.laps,
        fired,
        shellOut,
        finished: h.race.results.filter((k) => k.finished).length,
        count: h.race.results.length,
      };
    }, id);
    expect(out.fired).toBe(true);
    expect(out.shellOut).toBe(true);
    expect(out.phase).toBe('results');
    expect(out.laps).toBeGreaterThanOrEqual(3);
    expect(out.count).toBe(6);
    expect(out.finished).toBe(6);
    await expect(page.locator('#results-panel tr')).toHaveCount(6);
    expect(errors).toEqual([]);
  });
}

test('pause on window blur stops the race clock', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.startRace();
    h.advance(8);
  });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const a = await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.clock.elapsed);
  await page.waitForTimeout(800);
  const b = await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.clock.elapsed);
  expect(b).toBe(a);
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.paused)).toBe(true);
  await expect(page.locator('#pause-panel')).toBeVisible();
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(500);
  const c = await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.clock.elapsed);
  expect(c).toBeGreaterThan(b);
});

test('touch buttons exist at least 64px and hold together', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('/?touch=1');
  await page.evaluate(() => (window as unknown as Hook).__ghostPrix.startRace());
  const boxes = await page.locator('#touch button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(boxes.length).toBe(6);
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(64);
    expect(b.height).toBeGreaterThanOrEqual(64);
  }
  await ctx.close();
});

test('driving through an item box fills the HUD item slot', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('#mode-free').click();
  await page.locator('button[data-track="sunny"]').click();
  await page.locator('#start').click();
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    h.advance(6);
  });
  const seen = new Set<string>();
  for (let i = 0; i < 600 && !seen.has('roulette'); i++) {
    await page.evaluate(() => (window as unknown as Hook).__ghostPrix.advance(0.1));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    seen.add((await page.locator('#hud-item').getAttribute('data-item')) ?? '');
  }
  expect(seen.has('roulette')).toBe(true);
  let held = '';
  for (let i = 0; i < 40 && !/^(turbo|shell|oil)$/.test(held); i++) {
    await page.evaluate(() => (window as unknown as Hook).__ghostPrix.advance(0.2));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    held = (await page.locator('#hud-item').getAttribute('data-item')) ?? '';
  }
  expect(held).toMatch(/^(turbo|shell|oil)$/);
  expect(errors).toEqual([]);
});
