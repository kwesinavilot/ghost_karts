import { expect, test } from '@playwright/test';

type Hook = { __miniPrix: { state: { x: number; z: number; speed: number } } };

test('loads without console errors and the cube can be driven', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    // Font requests may fail offline; they are the only allowed network use.
    if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(1500);
  await page.keyboard.up('ArrowUp');
  const s = await page.evaluate(() => (window as unknown as Hook).__miniPrix.state);
  expect(Math.hypot(s.x, s.z)).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});
