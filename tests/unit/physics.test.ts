import { describe, expect, it } from 'vitest';
import { BOOST_SPEED_MULT, DRIFT_LEVELS, OFFROAD_TOP_SPEED_MULT, TOP_SPEED } from '../../src/constants';
import { addBoost, createInput, createKartState, spinOut, step } from '../../src/kart/physics';
import { applyBarrier, createLocator, locate } from '../../src/kart/locate';
import { sampleTrack } from '../../src/track/sampling';
import { SUNNY } from '../../src/track/data';

const DT = 1 / 60;

function run(s: ReturnType<typeof createKartState>, i: ReturnType<typeof createInput>, secs: number, off = false): void {
  for (let k = 0; k < Math.round(secs / DT); k++) step(s, i, off, DT);
}

function fastKart() {
  const s = createKartState();
  const i = createInput();
  i.gas = true;
  run(s, i, 4);
  return { s, i };
}

describe('handling', () => {
  it('reaches near top speed within 2 s of gas', () => {
    const s = createKartState();
    const i = createInput();
    i.gas = true;
    run(s, i, 2);
    expect(s.speed).toBeGreaterThan(TOP_SPEED * 0.9);
    expect(s.speed).toBeLessThanOrEqual(TOP_SPEED);
  });

  it('caps off-road speed at half of top speed', () => {
    const s = createKartState();
    const i = createInput();
    i.gas = true;
    run(s, i, 8, true);
    expect(s.speed).toBeLessThanOrEqual(TOP_SPEED * OFFROAD_TOP_SPEED_MULT + 0.01);
    expect(s.speed).toBeGreaterThan(TOP_SPEED * OFFROAD_TOP_SPEED_MULT * 0.7);
  });

  it('boost raises the cap to 1.38x top speed', () => {
    const { s, i } = fastKart();
    addBoost(s, 3);
    run(s, i, 2.5);
    expect(s.speed).toBeGreaterThan(TOP_SPEED * 1.3);
    expect(s.speed).toBeLessThanOrEqual(TOP_SPEED * BOOST_SPEED_MULT + 0.01);
  });

  it('brakes to a stop then reverses up to 8 u/s', () => {
    const { s } = fastKart();
    const i = createInput();
    i.brake = true;
    run(s, i, 6);
    expect(s.speed).toBeCloseTo(-8, 1);
  });

  it('kills sideways velocity faster on road than on grass, slowest while drifting', () => {
    const side = (off: boolean, drift: boolean): number => {
      const s = createKartState();
      s.vx = -10; // sideways to heading 0 (right = (-1,0))
      s.vz = 20;
      s.drifting = drift ? 1 : 0;
      const inp = createInput();
      inp.drift = drift;
      step(s, inp, off, 0.2);
      return Math.abs(s.vx);
    };
    expect(side(false, false)).toBeLessThan(side(true, false));
    expect(side(true, false)).toBeLessThan(side(false, true));
  });

  it('turns left with positive steer (heading increases)', () => {
    const { s } = fastKart();
    const i = createInput();
    i.gas = true;
    i.steer = 1;
    const h0 = s.h;
    run(s, i, 0.5);
    expect(s.h).toBeGreaterThan(h0);
  });

  it('barrier removes outward velocity and costs speed', () => {
    const t = sampleTrack(SUNNY.points);
    const l = createLocator(100);
    const m = { x: t.px[100] + t.rx[100] * 17, z: t.pz[100] + t.rz[100] * 17, vx: t.rx[100] * 10 + t.fx[100] * 20, vz: t.rz[100] * 10 + t.fz[100] * 20 };
    locate(t, l, m.x, m.z);
    expect(applyBarrier(t, l, m)).toBe(true);
    const out = m.vx * t.rx[l.index] + m.vz * t.rz[l.index];
    expect(out).toBeCloseTo(0, 6);
    expect(Math.hypot(m.vx, m.vz)).toBeCloseTo(20 * 0.75, 1);
    expect(Math.abs(l.offset)).toBeLessThanOrEqual(16.0001);
  });
});

describe('drift', () => {
  function drift(seconds: number, steerHold = 0): { s: ReturnType<typeof createKartState>; i: ReturnType<typeof createInput> } {
    const { s, i } = fastKart();
    i.steer = 1;
    i.drift = true;
    run(s, i, 0.1);
    expect(s.drifting).toBe(1);
    i.steer = steerHold;
    run(s, i, seconds);
    return { s, i };
  }

  it('does not start below 14 u/s or with little steering', () => {
    const s = createKartState();
    const i = createInput();
    i.gas = true;
    i.drift = true;
    i.steer = 1;
    run(s, i, 0.3);
    expect(s.drifting).toBe(0);
    const f = fastKart();
    f.i.drift = true;
    f.i.steer = 0.2;
    run(f.s, f.i, 0.2);
    expect(f.s.drifting).toBe(0);
  });

  it('release under 0.8 s of charge gives no boost', () => {
    const { s, i } = drift(0.3);
    i.drift = false;
    step(s, i, false, DT);
    expect(s.boost).toBe(0);
    expect(s.turboEvent).toBe(0);
  });

  it.each([
    [1, 0.95],
    [2, 1.9],
    [3, 2.9],
  ])('level %i boost on release', (level, secs) => {
    const { s, i } = drift(secs);
    expect(s.driftLevel).toBe(level);
    i.drift = false;
    step(s, i, false, DT);
    expect(s.turboEvent).toBe(level);
    expect(s.boost).toBeGreaterThan(DRIFT_LEVELS[level - 1].boost - 0.05);
    expect(s.boost).toBeLessThanOrEqual(DRIFT_LEVELS[level - 1].boost);
  });

  it('drifting 2 s then releasing gives 1.2 s boost', () => {
    const { s, i } = drift(1.9);
    i.drift = false;
    step(s, i, false, DT);
    expect(s.boost).toBeGreaterThan(1.15);
    expect(s.boost).toBeLessThanOrEqual(1.2);
  });

  it('steering into the turn charges faster', () => {
    const a = drift(1, 0);
    const b = drift(1, 1);
    expect(b.s.driftCharge).toBeGreaterThan(a.s.driftCharge * 1.2);
  });

  it('drift never reverses the turn direction', () => {
    const { s, i } = drift(0);
    i.steer = -1;
    const h0 = s.h;
    run(s, i, 0.3);
    expect(s.h).toBeGreaterThan(h0);
  });
});

describe('spin-out', () => {
  it('drops speed to 35%, disables controls, then grants protection', () => {
    const { s, i } = fastKart();
    const v0 = Math.hypot(s.vx, s.vz);
    expect(spinOut(s, 1)).toBe(true);
    expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(v0 * 0.35, 3);
    expect(spinOut(s, 1)).toBe(false);
    i.steer = 1;
    const h0 = s.h;
    run(s, i, 0.5);
    expect(s.h).toBeCloseTo(h0, 6);
    run(s, i, 0.6);
    expect(s.spin).toBe(0);
    expect(s.protection).toBeGreaterThan(1);
    expect(spinOut(s, 1)).toBe(false);
  });
});
