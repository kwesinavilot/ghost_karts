import { expect, test, type Page } from '@playwright/test';

type Hook = {
  __ghostPrix: {
    audioStarted: boolean;
    muted: boolean;
    quality: number;
    info: { render: { calls: number; triangles: number } };
    race: { player: { item: { held: string; roulette: number } } };
    startRace(o?: { laps?: number; auto?: boolean }): void;
    advance(s: number): void;
  };
};

const IDS = ['#hud-rank', '#hud-lap', '#hud-times', '#hud-item', '#hud-minimap', '#hud-speed'];

async function startRace(page: Page, url = '/'): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.startRace();
    h.advance(6);
  });
  await page.waitForTimeout(300);
}

async function expectHudInside(page: Page): Promise<void> {
  const vp = page.viewportSize() as { width: number; height: number };
  const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
  for (const id of IDS) {
    const b = await page.locator(id).boundingBox();
    expect(b, id).not.toBeNull();
    const r = b as { x: number; y: number; width: number; height: number };
    expect(r.width, id).toBeGreaterThan(10);
    expect(r.x, id).toBeGreaterThanOrEqual(0);
    expect(r.y, id).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width, id).toBeLessThanOrEqual(vp.width);
    expect(r.y + r.height, id).toBeLessThanOrEqual(vp.height);
    boxes.push({ id, x: r.x, y: r.y, w: r.width, h: r.height });
    // Never covers the road centre (middle third horizontally, vertical 30 to 75 percent)
    const cx0 = vp.width / 3;
    const cx1 = (vp.width * 2) / 3;
    const cy0 = vp.height * 0.3;
    const cy1 = vp.height * 0.75;
    const hit = r.x < cx1 && r.x + r.width > cx0 && r.y < cy1 && r.y + r.height > cy0;
    expect(hit, `${id} covers the centre`).toBe(false);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
    }
  }
}

test('HUD is fully visible at 1920x1080', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await startRace(page);
  await expect(page.locator('#hud-rank')).toHaveText(/^\d \/ 6$/);
  await expect(page.locator('#hud-lap')).toHaveText('Lap 1 / 3');
  await expectHudInside(page);
});

test('HUD is fully visible at 360x640 (desktop pointer)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await startRace(page);
  await expectHudInside(page);
});

test('HUD is visible with touch controls in landscape and all buttons respond', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true });
  const page = await ctx.newPage();
  await startRace(page, '/?touch=1');
  await expectHudInside(page);
  const buttons = page.locator('#touch button');
  const n = await buttons.count();
  expect(n).toBeGreaterThanOrEqual(5);
  for (let i = 0; i < n; i++) {
    const b = await buttons.nth(i).boundingBox();
    expect(b).not.toBeNull();
    const r = b as { width: number; height: number };
    expect(r.width).toBeGreaterThanOrEqual(63.5);
    expect(r.height).toBeGreaterThanOrEqual(63.5);
  }
  // Real multi-touch through CDP: two buttons held at once, then released.
  const f = (await buttons.nth(0).boundingBox()) as { x: number; y: number; width: number; height: number };
  const s = (await buttons.nth(2).boundingBox()) as { x: number; y: number; width: number; height: number };
  const cdp = await ctx.newCDPSession(page);
  const pts = [
    { x: f.x + f.width / 2, y: f.y + f.height / 2, id: 1 },
    { x: s.x + s.width / 2, y: s.y + s.height / 2, id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
  await expect(page.locator('#touch button.on')).toHaveCount(2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#touch button.on')).toHaveCount(0);
  await ctx.close();
});

test('best lap persists across reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('ghostprix.best.sunny', '47.5'));
  await page.reload();
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.startRace();
    h.advance(6);
  });
  await page.waitForTimeout(300);
  await expect(page.locator('#hud-times')).toContainText('Best 0:47.50');
});

test('no audio context before the first interaction, M mutes after', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __ctxCount: number; AudioContext: typeof AudioContext };
    w.__ctxCount = 0;
    const Orig = w.AudioContext;
    w.AudioContext = class extends Orig {
      constructor(o?: AudioContextOptions) {
        super(o);
        w.__ctxCount++;
      }
    } as typeof AudioContext;
  });
  await page.goto('/');
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.startRace();
    h.advance(6);
  });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __ctxCount: number }).__ctxCount)).toBe(0);
  expect(await page.evaluate(() => (window as unknown as Hook).__ghostPrix.audioStarted)).toBe(false);
  await page.keyboard.press('KeyM');
  expect(await page.evaluate(() => (window as unknown as { __ctxCount: number }).__ctxCount)).toBe(1);
  const muted = (): Promise<boolean> => page.evaluate(() => (window as unknown as Hook).__ghostPrix.muted);
  await expect.poll(muted).toBe(true);
  await page.keyboard.press('KeyM');
  await expect.poll(muted).toBe(false);
});

test('render budgets and no network requests after load except fonts', async ({ page }) => {
  const urls: string[] = [];
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  page.on('request', (r) => urls.push(r.url()));
  await page.evaluate(() => {
    const h = (window as unknown as Hook).__ghostPrix;
    h.startRace();
    h.advance(10);
  });
  await page.waitForTimeout(800);
  const info = await page.evaluate(() => {
    const i = (window as unknown as Hook).__ghostPrix.info.render;
    return { calls: i.calls, tris: i.triangles };
  });
  expect(info.calls).toBeLessThan(120);
  expect(info.tris).toBeLessThan(150000);
  const bad = urls.filter((u) => !/fonts\.(googleapis|gstatic)\.com/.test(u) && !u.startsWith('data:') && !u.startsWith('blob:'));
  expect(bad).toEqual([]);
});

test('item slot shows a spinning roulette then the held item', async ({ page }) => {
  await startRace(page);
  await page.evaluate(() => {
    const it = (window as unknown as Hook).__ghostPrix.race.player.item;
    it.held = 'none';
    it.roulette = 1.5;
  });
  await page.waitForTimeout(150);
  await expect(page.locator('#hud-item')).toHaveAttribute('data-item', 'roulette');
  await expect(page.locator('#hud-item.spin')).toHaveCount(1);
  await page.evaluate(() => {
    const it = (window as unknown as Hook).__ghostPrix.race.player.item;
    it.roulette = 0;
    it.held = 'shell';
  });
  await page.waitForTimeout(150);
  await expect(page.locator('#hud-item')).toHaveAttribute('data-item', 'shell');
});
