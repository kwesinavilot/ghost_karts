import { describe, expect, it } from 'vitest';
import {
  HAZARD_GHOST_ORBIT_RADIUS,
  HAZARD_GHOST_SIDE,
  HAZARD_NEAR_SAMPLES,
  HAZARD_PROJECTILE_MAX,
  HAZARD_PUMPKIN_RADIUS,
  HAZARD_SPIN,
  HAZARD_START_CLEAR_SAMPLES,
  HAZARD_START_DELAY,
  ROAD_HALF_WIDTH,
  SPIN_PROTECTION,
} from '../../src/constants';
import {
  blocksFullWidth,
  canHit,
  clearOfStart,
  freeRoadGap,
  HazardSystem,
  hazardsEnabled,
  loopDistance,
  pumpkinLandingOffset,
  type HazardKart,
} from '../../src/hazards';
import { createLocator, locate } from '../../src/kart/locate';
import { createInput, createKartState } from '../../src/kart/physics';
import { Race } from '../../src/race';
import { SUNNY, TRACKS } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

const SPOOKY_TRACKS = TRACKS.filter((t) => t.spooky);

function makeKarts(t: ReturnType<typeof sampleTrack>, indices: number[]): HazardKart[] {
  return indices.map((idx) => {
    const state = createKartState();
    state.x = t.px[idx];
    state.z = t.pz[idx];
    state.h = Math.atan2(t.fx[idx], t.fz[idx]);
    state.vx = t.fx[idx] * 20;
    state.vz = t.fz[idx] * 20;
    state.speed = 20;
    const loc = createLocator(idx);
    locate(t, loc, state.x, state.z);
    return { state, loc };
  });
}

/** Drive karts along the centreline at 20 u/s so hazard code sees realistic motion. */
function advance(t: ReturnType<typeof sampleTrack>, karts: HazardKart[], dt: number): void {
  for (const k of karts) {
    const idx = k.loc.index;
    const s = k.state;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    locate(t, k.loc, s.x, s.z);
    const j = k.loc.index;
    if (j !== idx) {
      s.vx = t.fx[j] * 20;
      s.vz = t.fz[j] * 20;
    }
    if (s.spin > 0) s.spin = Math.max(0, s.spin - dt);
    else if (s.protection > 0) s.protection = Math.max(0, s.protection - dt);
  }
}

describe('fairness helpers', () => {
  it('enables hazards on spooky tracks or when the setting is on', () => {
    expect(hazardsEnabled(SUNNY, false)).toBe(false);
    expect(hazardsEnabled(SUNNY, true)).toBe(true);
    for (const d of SPOOKY_TRACKS) expect(hazardsEnabled(d, false)).toBe(true);
  });
  it('loop distance wraps and the start zone is excluded', () => {
    expect(loopDistance(2, 478, 480)).toBe(4);
    expect(clearOfStart(10, 480)).toBe(false);
    expect(clearOfStart(470, 480)).toBe(false);
    expect(clearOfStart(HAZARD_START_CLEAR_SAMPLES, 480)).toBe(true);
  });
  it('a pumpkin landing never blocks the full road width, on either side, for any roll of u', () => {
    for (const sign of [-1, 1]) {
      for (let u = 0; u <= 1.0001; u += 0.05) {
        const off = pumpkinLandingOffset(sign, u);
        expect(Math.sign(off)).toBe(sign);
        expect(blocksFullWidth(off)).toBe(false);
        expect(freeRoadGap(off)).toBeGreaterThanOrEqual(ROAD_HALF_WIDTH);
      }
    }
    expect(blocksFullWidth(0)).toBe(true);
    expect(blocksFullWidth(HAZARD_PUMPKIN_RADIUS - 0.5)).toBe(true);
  });
  it('protection and the repeat lock prevent hits', () => {
    const k = createKartState();
    expect(canHit(k, -1, 0, 3, 20)).toBe(true);
    k.protection = 1;
    expect(canHit(k, -1, 0, 3, 20)).toBe(false);
    k.protection = 0;
    k.spin = 0.5;
    expect(canHit(k, -1, 0, 3, 20)).toBe(false);
    k.spin = 0;
    expect(canHit(k, 3, 18, 3, 20)).toBe(false);
    expect(canHit(k, 3, 18, 4, 20)).toBe(true);
    expect(canHit(k, 3, 5, 3, 20)).toBe(true);
  });
});

describe.each(SPOOKY_TRACKS)('hazards on $name', (def) => {
  const t = sampleTrack(def.points);

  it('is deterministic under a seed', () => {
    const run = (seed: number): string => {
      const karts = makeKarts(t, [100, 108, 116]);
      const h = new HazardSystem(t, def, karts, seed);
      for (let i = 0; i < 60 * 60; i++) {
        h.update(1 / 60);
        advance(t, karts, 1 / 60);
      }
      return JSON.stringify([h.hits, h.ghosts.map((g) => [g.x, g.z, g.throwTimer]), h.pumpkins.map((p) => [p.active, p.x, p.z]), karts.map((k) => [k.state.x, k.state.spin])]);
    };
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it('keeps ghost anchors and pumpkin sites clear of the start and beside the road', () => {
    const h = new HazardSystem(t, def, makeKarts(t, [100]), 3);
    for (const g of h.ghosts) {
      expect(clearOfStart(g.sample, t.n)).toBe(true);
      expect(HAZARD_GHOST_SIDE - HAZARD_GHOST_ORBIT_RADIUS).toBeGreaterThan(ROAD_HALF_WIDTH - 4);
    }
    for (const s of h.sites) expect(clearOfStart(s.sample, t.n)).toBe(true);
  });

  it('never acts before the start delay', () => {
    const karts = makeKarts(t, [100, 110]);
    const h = new HazardSystem(t, def, karts, 9);
    let acted = false;
    h.onEvent = () => (acted = true);
    for (let i = 0; i < (HAZARD_START_DELAY - 0.5) * 60; i++) h.update(1 / 60);
    expect(acted).toBe(false);
    expect(h.ghosts.every((g) => !g.active)).toBe(true);
    expect(h.pumpkins.every((p) => !p.active)).toBe(true);
  });

  it('landed pumpkins never block the full width and obey the local density limit', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const karts = makeKarts(t, [60, 70, 80]);
      const h = new HazardSystem(t, def, karts, seed);
      let landedSeen = 0;
      for (let i = 0; i < 60 * 200; i++) {
        h.update(1 / 60);
        advance(t, karts, 1 / 60);
        for (const p of h.pumpkins) {
          if (!p.active) continue;
          expect(clearOfStart(p.sample, t.n)).toBe(true);
          if (p.landed) {
            landedSeen++;
            expect(Math.sign(p.offset)).toBe(p.sign);
            expect(blocksFullWidth(p.offset)).toBe(false);
          }
        }
        for (const a of h.pumpkins) for (const b of h.pumpkins) {
          if (a !== b && a.active && b.active) expect(loopDistance(a.sample, b.sample, t.n)).toBeGreaterThanOrEqual(HAZARD_NEAR_SAMPLES);
        }
        for (const a of h.projectiles) for (const b of h.projectiles) {
          if (a !== b && a.active && b.active) expect(loopDistance(a.sample, b.sample, t.n)).toBeGreaterThanOrEqual(HAZARD_NEAR_SAMPLES);
        }
        expect(h.projectiles.filter((p) => p.active).length).toBeLessThanOrEqual(HAZARD_PROJECTILE_MAX);
      }
      expect(landedSeen, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('a hit causes a spin-out of the expected length and the hit kart is then protected', () => {
    const karts = makeKarts(t, [100]);
    const h = new HazardSystem(t, def, karts, 1);
    h.time = HAZARD_START_DELAY + 1;
    const g = h.ghosts[0];
    g.sample = 100;
    // Place a projectile directly on the kart.
    const p = h.projectiles[0];
    p.active = true;
    p.id = 50;
    p.x = karts[0].state.x;
    p.z = karts[0].state.z;
    p.vx = 0;
    p.vz = 0;
    p.age = 0;
    p.sample = 100;
    h.update(1 / 60);
    expect(karts[0].state.spin).toBeCloseTo(HAZARD_SPIN, 5);
    expect(karts[0].state.spinDuration).toBeCloseTo(HAZARD_SPIN, 5);
    expect(h.hits).toBe(1);
    expect(p.active).toBe(false);
    // Same kart while spinning or protected is not hit again.
    karts[0].state.spin = 0;
    karts[0].state.protection = SPIN_PROTECTION;
    p.active = true;
    p.id = 51;
    p.x = karts[0].state.x;
    p.z = karts[0].state.z;
    p.age = 0;
    h.update(1 / 60);
    expect(h.hits).toBe(1);
    expect(karts[0].state.spin).toBe(0);
  });

  it('a pumpkin on the road hits a kart once and is then gone', () => {
    const karts = makeKarts(t, [200]);
    const h = new HazardSystem(t, def, karts, 1);
    h.time = HAZARD_START_DELAY + 1;
    const p = h.pumpkins[0];
    p.active = true;
    p.landed = true;
    p.age = 0;
    p.sample = 200;
    p.sign = 1;
    p.x = karts[0].state.x;
    p.z = karts[0].state.z;
    h.update(1 / 60);
    expect(h.hits).toBe(1);
    expect(p.active).toBe(false);
    expect(karts[0].state.spin).toBeGreaterThan(0.9);
  });
});

describe('AI race with hazards on', () => {
  for (const def of SPOOKY_TRACKS) {
    it(`no kart is stuck for more than 3 s on ${def.name}`, () => {
      const samples = sampleTrack(def.points);
      let totalHits = 0;
      for (const seed of [4, 5, 6]) {
        const race = new Race(samples, 0xffffff, def, seed);
        race.playerAuto = true;
        race.begin(3);
        const idle = createInput();
        const hz = new HazardSystem(samples, def, race.karts, seed);
        const dt = 1 / 60;
        const slow = new Float64Array(race.karts.length);
        let t = 0;
        let maxSlow = 0;
        while (race.phase !== 'results' && t < 400) {
          race.update(dt, idle, false);
          if (race.phase === 'race' || race.phase === 'finish') {
            hz.update(dt);
            for (let i = 0; i < race.karts.length; i++) {
              const k = race.karts[i];
              if (k.finished) continue;
              if (Math.hypot(k.state.vx, k.state.vz) < 3) slow[i] += dt;
              else slow[i] = 0;
              maxSlow = Math.max(maxSlow, slow[i]);
            }
          }
          t += dt;
        }
        expect(race.phase).toBe('results');
        expect(maxSlow, `seed ${seed}`).toBeLessThan(3);
        for (const k of race.karts) expect(k.resets, `${k.name} seed ${seed}`).toBe(0);
        totalHits += hz.hits;
      }
      expect(totalHits).toBeGreaterThan(0);
    }, 60000);
  }
});
