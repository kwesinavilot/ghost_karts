import { expect, test } from '@playwright/test';

type Hook = {
  __ghostPrix: {
    phase: string;
    profile: { name: string; kart: string; unlocked: string[]; chapter: number };
    race: { player: { name: string; rank: number; stats: { topSpeed: number } } };
    setAuto(v: boolean): void;
    advance(s: number): void;
    startStory(): boolean;
  };
};

test('name persists, shows in HUD and results, default kart selected', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('#player-name');
  await expect(input).toHaveValue('Racer');
  await input.fill('Ada Lace');
  await page.locator('[data-kart="wisp"]').click();
  await expect(page.locator('[data-kart="wisp"]')).toHaveClass(/sel/);
  await page.reload();
  await expect(page.locator('#player-name')).toHaveValue('Ada Lace');
  await page.locator('button[data-laps="2"]').click();
  await page.locator('#start').click();
  await expect(page.locator('#hud-name')).toHaveText('Ada Lace');
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    h.advance(240);
  });
  await expect(page.locator('#results-panel tr.me')).toContainText('Ada Lace');
  await expect(page.locator('#results-notes')).toContainText('Ada Lace');
});

test('locked karts cannot be selected and show an unlock hint', async ({ page }) => {
  await page.goto('/');
  const phantom = page.locator('[data-kart="phantom"]');
  await expect(phantom).toHaveAttribute('aria-disabled', 'true');
  await phantom.click({ force: true });
  await expect(phantom).not.toHaveClass(/sel/);
  await expect(page.locator('[data-kart="wisp"]')).toHaveClass(/sel/);
  await expect(page.locator('#kart-info')).toContainText('locked');
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.profile.kart)).toBe('wisp');
});

test('story panel lists chapter 1 and winning it unlocks a kart that persists', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#story-panel')).toContainText('Chapter 1');
  await page.locator('#story-start').click();
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    h.advance(240);
  });
  const out = await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    return { phase: h.phase, rank: h.race.player.rank, chapter: h.profile.chapter, unlocked: [...h.profile.unlocked] };
  });
  expect(out.phase).toBe('results');
  await expect(page.locator('#results-notes')).toContainText('Chapter 1');
  if (out.rank <= 4) {
    expect(out.chapter).toBe(1);
    expect(out.unlocked).toContain('gloam');
    await expect(page.locator('#results-notes')).toContainText('Kart unlocked');
    await page.reload();
    await expect(page.locator('[data-kart="gloam"]')).toHaveAttribute('aria-disabled', 'false');
    await page.locator('[data-kart="gloam"]').click();
    await expect(page.locator('[data-kart="gloam"]')).toHaveClass(/sel/);
    expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.player.stats.topSpeed)).toBe(1);
  } else {
    expect(out.chapter).toBe(0);
  }
});

test('menu fits at 360x640 with 64px kart buttons', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } });
  const page = await ctx.newPage();
  await page.goto('/');
  const boxes = await page.locator('#garage button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(boxes.length).toBe(5);
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(64);
    expect(b.height).toBeGreaterThanOrEqual(64);
  }
  await expect(page.locator('#start')).toBeAttached();
  await page.locator('#start').scrollIntoViewIfNeeded();
  await expect(page.locator('#start')).toBeInViewport();
  await ctx.close();
});
