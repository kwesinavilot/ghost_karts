import { expect, test, type Page } from '@playwright/test';

type Hook = {
  __ghostPrix: {
    race: {
      hazards: { enabled: boolean; hits: number; time: number; ghosts: { active: boolean }[] };
      karts: { state: { spin: number } }[];
    };
    info: { render: { calls: number; triangles: number } };
    settings: { hazards: boolean };
    setTrack(id: string): void;
    startRace(o?: { laps?: number; auto?: boolean }): void;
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

async function run(page: Page, track: string, hazards: boolean) {
  await page.goto('/');
  await page.waitForFunction(() => !!(window as unknown as Hook).__ghostPrix);
  return page.evaluate(
    async ([id, on]) => {
      const h = (window as unknown as Hook).__ghostPrix;
      h.setTrack(id as string);
      h.settings.hazards = on as boolean;
      h.startRace({ laps: 3, auto: true });
      h.advance(40);
      await new Promise((r) => setTimeout(r, 300));
      return {
        enabled: h.race.hazards.enabled,
        time: h.race.hazards.time,
        ghosts: h.race.hazards.ghosts.filter((g) => g.active).length,
        calls: h.info.render.calls,
        tris: h.info.render.triangles,
      };
    },
    [track, hazards] as const,
  );
}

test('spooky free play race runs hazards with no console errors', async ({ page }) => {
  const errors = watchErrors(page);
  const r = await run(page, 'spooky', true);
  expect(r.enabled).toBe(true);
  expect(r.time).toBeGreaterThan(20);
  expect(r.ghosts).toBeGreaterThan(0);
  expect(r.calls).toBeLessThan(120);
  expect(r.tris).toBeLessThan(150000);
  expect(errors).toEqual([]);
});

test('hazards toggle off disables them on a spooky track', async ({ page }) => {
  const errors = watchErrors(page);
  const r = await run(page, 'crypt', false);
  expect(r.enabled).toBe(false);
  expect(r.time).toBe(0);
  expect(r.ghosts).toBe(0);
  expect(errors).toEqual([]);
});

test('sunny circuit has no hazards', async ({ page }) => {
  const r = await run(page, 'sunny', true);
  expect(r.enabled).toBe(false);
  expect(r.ghosts).toBe(0);
});
