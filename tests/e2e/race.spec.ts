import { expect, test, type Page } from '@playwright/test';

type Hook = {
  __miniPrix: {
    phase: string;
    race: { clock: { elapsed: number }; paused: boolean; results: { name: string }[] };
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

for (const [id, name] of [['sunny', 'Sunny Circuit'], ['spooky', 'Spooky Hollow']] as const) {
  test(`menu to results on ${id} lists six karts`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator('#menu-panel')).toBeVisible();
    await page.getByRole('button', { name }).click();
    await page.locator('button[data-laps="2"]').click();
    await page.locator('#start').click();
    await expect(page.locator('#menu-panel')).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as Hook).__miniPrix.phase)).toMatch(/grid|countdown/);
    await page.evaluate(() => {
      const h = (window as unknown as Hook).__miniPrix;
      h.setAuto(true);
      h.advance(240);
    });
    expect(await page.evaluate(() => (window as unknown as Hook).__miniPrix.phase)).toBe('results');
    await expect(page.locator('#results-panel tr')).toHaveCount(6);
    await page.locator('#to-menu').click();
    await expect(page.locator('#menu-panel')).toBeVisible();
    // Choices persist for the session
    await expect(page.locator('button[data-laps="2"]')).toHaveClass(/sel/);
    expect(errors).toEqual([]);
  });
}

test('pause on window blur stops the race clock', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__miniPrix;
    h.startRace();
    h.advance(8);
  });
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  const a = await page.evaluate(() => (window as unknown as Hook).__miniPrix.race.clock.elapsed);
  await page.waitForTimeout(800);
  const b = await page.evaluate(() => (window as unknown as Hook).__miniPrix.race.clock.elapsed);
  expect(b).toBe(a);
  expect(await page.evaluate(() => (window as unknown as Hook).__miniPrix.race.paused)).toBe(true);
  await expect(page.locator('#pause-panel')).toBeVisible();
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(500);
  const c = await page.evaluate(() => (window as unknown as Hook).__miniPrix.race.clock.elapsed);
  expect(c).toBeGreaterThan(b);
});

test('touch buttons exist at least 64px and hold together', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('/?touch=1');
  await page.evaluate(() => (window as unknown as Hook).__miniPrix.startRace());
  const boxes = await page.locator('#touch button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(boxes.length).toBe(6);
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(64);
    expect(b.height).toBeGreaterThanOrEqual(64);
  }
  await ctx.close();
});
