import { expect, test } from '@playwright/test';

type Hook = {
  __miniPrix: {
    state: { x: number; z: number; speed: number; drifting: number };
    locator: { offset: number; index: number; laps: number };
    info: { render: { calls: number; triangles: number } };
    trackId: string;
    setTrack(id: string): void;
  };
};

test('loads both tracks without console errors and the kart can be driven', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // Font requests may fail offline; they are the only allowed network use.
    if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  for (const id of ['sunny', 'spooky']) {
    await page.evaluate((i) => (window as unknown as Hook).__miniPrix.setTrack(i), id);
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(3000);
    await page.keyboard.up('ArrowUp');
    const r = await page.evaluate(() => {
      const h = (window as unknown as Hook).__miniPrix;
      return { s: { ...h.state }, l: { ...h.locator }, calls: h.info.render.calls, tris: h.info.render.triangles, id: h.trackId };
    });
    expect(r.id).toBe(id);
    expect(r.s.speed).toBeGreaterThan(10);
    expect(r.l.index, JSON.stringify(r)).toBeGreaterThan(0);
    expect(r.calls).toBeLessThan(120);
    expect(r.tris).toBeLessThan(150000);
  }
  expect(errors).toEqual([]);
});

test('driving straight into the wall stops at the barrier', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(4000);
  const off = await page.evaluate(() => Math.abs((window as unknown as Hook).__miniPrix.locator.offset));
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowLeft');
  expect(off).toBeLessThanOrEqual(16.5);
});
