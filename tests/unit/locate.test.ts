import { describe, expect, it } from 'vitest';
import { createLocator, locate, resetLocator } from '../../src/kart/locate';
import { SUNNY } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';

const t = sampleTrack(SUNNY.points);

function drive(l: ReturnType<typeof createLocator>, from: number, to: number, step: number): void {
  for (let i = from; step > 0 ? i <= to : i >= to; i += step) locate(t, l, t.px[((i % t.n) + t.n) % t.n], t.pz[((i % t.n) + t.n) % t.n]);
}

describe('locate', () => {
  it('forward lap increments on crossing the line', () => {
    const l = createLocator(440);
    drive(l, 440, 480 + 40, 2);
    expect(l.laps).toBe(1);
    expect(l.index).toBe(40);
    expect(l.progress).toBe(480 + 40);
  });

  it('reverse crossing removes a lap, never adds one', () => {
    const l = createLocator(20);
    drive(l, 20, -40, -2);
    expect(l.laps).toBe(-1);
    expect(l.index).toBe(440);
  });

  it('reverse then forward again nets zero laps', () => {
    const l = createLocator(10);
    drive(l, 10, -20, -2);
    drive(l, -20, 30, 2);
    expect(l.laps).toBe(0);
  });

  it('lateral offset is positive to the right of the centreline', () => {
    const l = createLocator(100);
    locate(t, l, t.px[100] + t.rx[100] * 5, t.pz[100] + t.rz[100] * 5);
    expect(l.offset).toBeCloseTo(5, 0);
    resetLocator(l, 100);
    locate(t, l, t.px[100] - t.rx[100] * 5, t.pz[100] - t.rz[100] * 5);
    expect(l.offset).toBeCloseTo(-5, 0);
  });

  it('ranks by progress across the start line', () => {
    const a = createLocator(470);
    const b = createLocator(470);
    drive(a, 470, 480 + 10, 2);
    drive(b, 470, 478, 2);
    expect(a.progress).toBeGreaterThan(b.progress);
  });
});
