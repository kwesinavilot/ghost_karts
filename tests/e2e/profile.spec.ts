import { expect, test, type Page } from '@playwright/test';

type Hook = {
  __ghostPrix: {
    phase: string;
    profile: { name: string; kart: string; unlocked: string[]; chapter: number; spookyChapter: number };
    settings: { laps: number; track: string };
    trackId: string;
    race: { player: { name: string; rank: number; stats: { topSpeed: number } } };
    setAuto(v: boolean): void;
    advance(s: number): void;
    startStory(arc?: 'story' | 'spooky'): boolean;
  };
};

test('name persists, shows in HUD and results, default kart selected', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-story').click();
  const input = page.locator('#player-name');
  await expect(input).toHaveValue('Racer');
  await input.fill('Ada Lace');
  // Typing alone does not save. Leaving the field does.
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.profile.name)).toBe('Racer');
  await input.blur();
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.profile.name)).toBe('Ada Lace');
  await page.locator('[data-kart="wisp"]').click();
  await expect(page.locator('[data-kart="wisp"]')).toHaveClass(/sel/);
  await page.reload();
  await page.locator('#mode-free').click();
  await page.locator('button[data-laps="2"]').click();
  await page.locator('#start').click();
  await expect(page.locator('#hud-name')).toHaveText('Ada Lace');
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    for (let i = 0; i < 60 && h.phase !== 'results'; i++) h.advance(10);
  });
  await expect(page.locator('#results-panel tr.me')).toContainText('Ada Lace', { timeout: 15000 });
  await expect(page.locator('#results-notes')).toContainText('Ada Lace');
});

test('locked karts cannot be selected and show an unlock hint', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-story').click();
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
  await page.locator('#mode-story').click();
  await expect(page.locator('#story-panel')).toContainText('Chapter 1');
  await page.locator('#story-start').click();
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    for (let i = 0; i < 60 && h.phase !== 'results'; i++) h.advance(10);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.phase), { timeout: 15000 }).toBe('results');
  const out = await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    return { phase: h.phase, rank: h.race.player.rank, chapter: h.profile.chapter, unlocked: [...h.profile.unlocked] };
  });
  expect(out.phase).toBe('results');
  await expect(page.locator('#results-notes')).toContainText(/chapter 1/i);
  if (out.rank <= 4) {
    expect(out.chapter).toBe(1);
    expect(out.unlocked).toContain('gloam');
    await expect(page.locator('#results-notes')).toContainText('Kart unlocked');
    await page.reload();
    await page.locator('#mode-story').click();
    await expect(page.locator('[data-kart="gloam"]')).toHaveAttribute('aria-disabled', 'false');
    await page.locator('[data-kart="gloam"]').click();
    await expect(page.locator('[data-kart="gloam"]')).toHaveClass(/sel/);
    expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.race.player.stats.topSpeed)).toBe(1);
  } else {
    expect(out.chapter).toBe(0);
  }
});

test('menu first shows only the three mode buttons', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#mode-picker')).toBeVisible();
  for (const id of ['#mode-story', '#mode-free', '#mode-spooky']) await expect(page.locator(id)).toBeVisible();
  for (const id of ['#story-panel', '#garage', '#player-name', '#free-box', '#start', '#menu-back']) await expect(page.locator(id)).toBeHidden();
});

test('free play has no story panel, story views have no free play controls, back returns', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-free').click();
  await expect(page.locator('#free-box')).toBeVisible();
  await expect(page.locator('#story-panel')).toBeHidden();
  await expect(page.locator('#garage')).toBeHidden();
  await expect(page.locator('button[data-track]')).toHaveCount(6);
  await expect(page.locator('#hazards-toggle')).toBeVisible();
  await page.locator('#menu-back').click();
  await expect(page.locator('#mode-picker')).toBeVisible();
  for (const mode of ['story', 'spooky']) {
    await page.locator(`#mode-${mode}`).click();
    await expect(page.locator('#story-panel')).toBeVisible();
    await expect(page.locator('#garage')).toBeVisible();
    await expect(page.locator('#free-box')).toBeHidden();
    await expect(page.locator('#start')).toBeHidden();
    await expect(page.locator('button[data-track]').first()).toBeHidden();
    await page.locator('#menu-back').click();
  }
});

test('every track is selectable on its own in free play and spooky ones are tagged', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-free').click();
  for (const id of ['sunny', 'spooky', 'harbor', 'patch', 'crypt', 'marsh']) {
    await page.locator(`button[data-track="${id}"]`).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.trackId)).toBe(id);
    await expect(page.locator(`button[data-track="${id}"]`)).toHaveClass(/sel/);
  }
  await expect(page.locator('button[data-track] .tag')).toHaveCount(5);
  await expect(page.locator('button[data-track="sunny"] .tag')).toHaveCount(0);
});

test('last mode and hazards setting persist', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-free').click();
  await page.locator('button[data-track="harbor"]').click();
  await page.locator('#hazards-toggle').click();
  await expect(page.locator('#hazards-toggle')).toContainText('off');
  await page.reload();
  await expect(page.locator('#mode-picker')).toBeVisible();
  await expect(page.locator('#mode-free')).toHaveClass(/last/);
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('ghostprix.settings') ?? '{}'));
  expect(s.mode).toBe('free');
  expect(s.hazards).toBe(false);
});

test('a story chapter keeps the free play laps setting', async ({ page }) => {
  await page.goto('/');
  await page.locator('#mode-free').click();
  await page.locator('button[data-laps="5"]').click();
  await page.locator('#menu-back').click();
  await page.locator('#mode-story').click();
  await page.locator('#story-start').click();
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.setAuto(true);
    for (let i = 0; i < 60 && h.phase !== 'results'; i++) h.advance(10);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.phase), { timeout: 15000 }).toBe('results');
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.settings.laps)).toBe(5);
  await page.locator('#to-menu').click();
  await expect(page.locator('#story-panel')).toBeVisible();
  await page.locator('#menu-back').click();
  await page.locator('#mode-free').click();
  await expect(page.locator('button[data-laps="5"]')).toHaveClass(/sel/);
});

test('spooky story starts on a spooky track and old saves load', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('ghostprix.profile')) localStorage.setItem('ghostprix.profile', JSON.stringify({ v: 1, profile: { name: 'Old', chapter: 1 } }));
  });
  await page.goto('/');
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.profile.spookyChapter)).toBe(0);
  await page.locator('#mode-spooky').click();
  await expect(page.locator('#story-panel')).toContainText('Chapter 1 of 4');
  await page.locator('#story-start').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as Hook).__ghostPrix.trackId)).toBe('harbor');
  await expect(page.locator('#menu-panel')).toBeHidden();
});

async function checkModeViews(page: Page, w: number, h: number): Promise<void> {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/');
  for (const id of ['#mode-story', '#mode-free', '#mode-spooky']) {
    const b = await page.locator(id).boundingBox();
    expect(b, id).not.toBeNull();
    const r = b as { x: number; y: number; width: number; height: number };
    expect(r.width).toBeGreaterThanOrEqual(64);
    expect(r.height).toBeGreaterThanOrEqual(64);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(w);
    await expect(page.locator(id)).toBeInViewport();
  }
  await page.locator('#mode-free').click();
  await page.locator('#start').scrollIntoViewIfNeeded();
  await expect(page.locator('#start')).toBeInViewport();
  await page.locator('#menu-back').click();
  await page.locator('#mode-story').click();
  await page.locator('#story-start').scrollIntoViewIfNeeded();
  await expect(page.locator('#story-start')).toBeInViewport();
}

test('mode views fit at 360x640', async ({ page }) => {
  await checkModeViews(page, 360, 640);
});

test('mode views fit at 1920x1080', async ({ page }) => {
  await checkModeViews(page, 1920, 1080);
});

test('menu fits at 360x640 with 64px kart buttons', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 } });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.locator('#mode-story').click();
  const boxes = await page.locator('#garage button').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
  expect(boxes.length).toBe(5);
  for (const b of boxes) {
    expect(b.width).toBeGreaterThanOrEqual(64);
    expect(b.height).toBeGreaterThanOrEqual(64);
  }
  await page.locator('#story-start').scrollIntoViewIfNeeded();
  await expect(page.locator('#story-start')).toBeInViewport();
  await ctx.close();
});
