import { describe, expect, it } from 'vitest';
import { TRACKS } from '../../src/track/data';
import { sampleTrack } from '../../src/track/sampling';
import { validateTrack } from '../../src/track/validate';

describe.each(TRACKS)('track $name', (def) => {
  const t = sampleTrack(def.points);
  it('has 480 equally spaced samples', () => {
    expect(t.n).toBe(480);
    for (let i = 0; i < t.n; i++) {
      const j = (i + 1) % t.n;
      const d = Math.hypot(t.px[j] - t.px[i], t.pz[j] - t.pz[i]);
      expect(d).toBeGreaterThan(t.spacing * 0.9);
      expect(d).toBeLessThan(t.spacing * 1.02);
    }
  });
  it('right vector is (-fz, fx)', () => {
    expect(t.rx[7]).toBeCloseTo(-t.fz[7]);
    expect(t.rz[7]).toBeCloseTo(t.fx[7]);
  });
  it('passes validation (separation >= 24, radius >= 35)', () => {
    const v = validateTrack(t);
    console.log(def.id, 'len', t.length.toFixed(0), 'sep', v.minSeparation.toFixed(1), 'rad', v.minRadius.toFixed(1));
    expect(v.minSeparation).toBeGreaterThanOrEqual(24);
    expect(v.minRadius).toBeGreaterThanOrEqual(35);
  });
  it('has 4 pads and 5 item sets', () => {
    expect(def.pads).toHaveLength(4);
    expect(def.itemSets).toHaveLength(5);
  });
});

import { nearestSampleDist, placeScenery } from '../../src/track/scenery';

describe.each(TRACKS)('scenery $name', (def) => {
  it('keeps trees 22 to 60 units from the road', () => {
    const t = sampleTrack(def.points);
    const spots = placeScenery(t, 150, 42);
    expect(spots.length).toBeGreaterThan(100);
    for (const s of spots) {
      const d = nearestSampleDist(t, s.x, s.z);
      expect(d).toBeGreaterThanOrEqual(22);
      expect(d).toBeLessThanOrEqual(60);
    }
  });
});
