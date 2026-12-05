import { describe, expect, it } from 'vitest';
import { AI_DRIVERS, aiControl, aiWantsItem, createMind, rubberSkill, type HeldItem } from '../../src/ai';
import { RUBBER_SKILL_CAP, TOP_SPEED } from '../../src/constants';
import { createLocator, locate } from '../../src/kart/locate';
import { createInput, createKartState } from '../../src/kart/physics';
import { Race } from '../../src/race';
import { TRACKS, type TrackId } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

function runRace(id: TrackId, laps: number, seed: number, maxTime = 400) {
  const def = TRACKS.find((t) => t.id === id)!;
  const samples = sampleTrack(def.points);
  const race = new Race(samples, 0xffffff, def, seed);
  race.playerAuto = true;
  race.begin(laps);
  const idle = createInput();
  const dt = 1 / 60;
  let t = 0;
  const lapTimes: number[] = [];
  let lastLaps = -1;
  while (race.phase !== 'results' && t < maxTime) {
    race.update(dt, idle, false);
    t += dt;
    const ai = race.karts[0];
    if (ai.loc.laps !== lastLaps) {
      lastLaps = ai.loc.laps;
      if (ai.loc.laps >= 1) lapTimes.push(race.clock.elapsed);
    }
  }
  return { race, lapTimes, t, def };
}

describe('AI drivers', () => {
  it('uses the fixed names', () => {
    expect(AI_DRIVERS.map((d) => d.name)).toEqual(['Rex', 'Mina', 'Bolt', 'Juno', 'Pip']);
    for (const d of AI_DRIVERS) {
      expect(d.skill).toBeGreaterThanOrEqual(0.9);
      expect(d.skill).toBeLessThanOrEqual(0.97);
    }
  });

  for (const id of TRACKS.map((t) => t.id)) {
    it(`finishes a lap on ${id} within 130% of the target lap time, no resets (10 runs)`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const { race, def } = runRace(id, 1, seed);
        const limit = def.lapTarget[1] * 1.3;
        for (const k of race.karts) {
          expect(k.resets, `${k.name} resets seed ${seed}`).toBe(0);
          expect(k.finished, `${k.name} finished seed ${seed}`).toBe(true);
          expect(k.finishTime, `${k.name} time seed ${seed}`).toBeLessThan(limit);
        }
      }
    });
  }

  it('lap times sit inside each track lapTarget (median of the AI field, 3 seeds)', () => {
    for (const def of TRACKS) {
      const med: number[] = [];
      for (let seed = 1; seed <= 3; seed++) {
        const { race } = runRace(def.id, 2, seed);
        const times = race.karts.map((k) => k.finishTime / 2).sort((a, b) => a - b);
        med.push(times[Math.floor(times.length / 2)]);
      }
      const m = med.reduce((a, b) => a + b, 0) / med.length;
      console.log(def.id, 'avg lap', m.toFixed(1));
      expect(m, def.id).toBeGreaterThanOrEqual(def.lapTarget[0]);
      expect(m, def.id).toBeLessThanOrEqual(def.lapTarget[1]);
    }
  }, 60000);

  it('keeps the pack within 8 s of the leader in at least 9 of 10 runs (3 laps)', () => {
    for (const id of TRACKS.map((t) => t.id)) {
      let ok = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const { race } = runRace(id, 3, seed);
        const times = race.karts.map((k) => (k.finished ? k.finishTime : Infinity));
        if (Math.max(...times) - Math.min(...times) <= 8) ok++;
        for (const k of race.karts) expect(k.resets).toBe(0);
      }
      expect(ok, id).toBeGreaterThanOrEqual(9);
    }
  }, 120000);

  it('shifts lane away from a kart just ahead', () => {
    const def = TRACKS[0];
    const t = sampleTrack(def.points);
    const s = createKartState();
    s.x = t.px[10];
    s.z = t.pz[10];
    s.h = Math.atan2(t.fx[10], t.fz[10]);
    s.vx = Math.sin(s.h) * 20;
    s.vz = Math.cos(s.h) * 20;
    s.speed = 20;
    const loc = createLocator(10);
    locate(t, loc, s.x, s.z);
    const other = createKartState();
    other.x = s.x + Math.sin(s.h) * 8;
    other.z = s.z + Math.cos(s.h) * 8;
    const mind = createMind(1);
    const out = createInput();
    for (let i = 0; i < 60; i++) aiControl(t, s, loc, 0.95, 0, 0, out, mind, [{ state: s }, { state: other }], 1 / 60);
    expect(Math.abs(mind.shift)).toBeGreaterThan(2);
    const clear = createMind(1);
    aiControl(t, s, loc, 0.95, 0, 0, out, clear, [{ state: s }], 1 / 60);
    expect(clear.shift).toBe(0);
    expect(out.drift).toBe(false);
  });
});

describe('rubber banding', () => {
  it('speeds up karts behind and eases off karts ahead, within 7% and the 1.04 cap', () => {
    const base = 0.93;
    expect(rubberSkill(base, 200, 0)).toBeCloseTo(base * 1.07, 6);
    expect(rubberSkill(base, 0, 200)).toBeCloseTo(base * 0.93, 6);
    expect(rubberSkill(base, 60, 0)).toBeCloseTo(base * 1.035, 6);
    expect(rubberSkill(base, 100, 100)).toBe(base);
    expect(rubberSkill(0.97, 1000, 0)).toBeLessThanOrEqual(RUBBER_SKILL_CAP);
    expect(rubberSkill(1.0, 1000, 0)).toBe(RUBBER_SKILL_CAP);
    for (let d = -300; d <= 300; d += 10) {
      for (const a of AI_DRIVERS) {
        const r = rubberSkill(a.skill, d, 0);
        expect(r).toBeLessThanOrEqual(RUBBER_SKILL_CAP);
        expect(r / a.skill).toBeGreaterThanOrEqual(0.93 - 1e-9);
        expect(r * TOP_SPEED).toBeGreaterThan(0);
      }
    }
  });
});

describe('AI item use', () => {
  const me = createKartState();
  const near = (fwd: number): { state: ReturnType<typeof createKartState> } => {
    const o = createKartState();
    o.z = fwd;
    return { state: o };
  };
  function wait(item: HeldItem, others: { state: ReturnType<typeof createKartState> }[], secs: number): number {
    const mind = createMind(3);
    let t = 0;
    while (t < secs) {
      if (aiWantsItem(item, mind, me, [{ state: me }, ...others], 0.05)) return t;
      t += 0.05;
    }
    return -1;
  }
  it('uses turbo after a 1.5 to 4 s delay', () => {
    const t = wait('turbo', [], 6);
    expect(t).toBeGreaterThanOrEqual(1.4);
    expect(t).toBeLessThanOrEqual(4.1);
  });
  it('fires a shell only with a kart within 80 ahead (or after the failsafe)', () => {
    expect(wait('shell', [near(60)], 6)).toBeGreaterThan(0);
    expect(wait('shell', [near(120)], 6)).toBe(-1);
  });
  it('drops oil only with a kart within 30 behind', () => {
    expect(wait('oil', [near(-20)], 6)).toBeGreaterThan(0);
    expect(wait('oil', [near(-50)], 6)).toBe(-1);
  });
  it('never holds an item forever', () => {
    expect(wait('shell', [near(500)], 20)).toBeGreaterThan(0);
  });
});
