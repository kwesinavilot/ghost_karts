// Pure scenery placement (no Three.js): trees 20 to 60 units from the road, at least 22 from every sample.
import type { TrackSamples } from './sampling';

export const SCENERY_MIN_DIST = 22;
export const SCENERY_MAX_DIST = 60;

export interface ScenerySpot {
  x: number;
  z: number;
  /** 0..1 random values for size, rotation and variety. */
  r1: number;
  r2: number;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nearestSampleDist(t: TrackSamples, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < t.n; i++) {
    const dx = x - t.px[i];
    const dz = z - t.pz[i];
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Rejection sample `count` spots, at least `spacing` apart from each other. */
export function placeScenery(t: TrackSamples, count: number, seed: number, spacing = 7, minDist = SCENERY_MIN_DIST, maxDist = SCENERY_MAX_DIST): ScenerySpot[] {
  const rnd = mulberry32(seed);
  const out: ScenerySpot[] = [];
  let tries = 0;
  while (out.length < count && tries < count * 60) {
    tries++;
    const i = Math.floor(rnd() * t.n);
    const side = rnd() < 0.5 ? -1 : 1;
    const d = minDist + 0.5 + rnd() * (maxDist - minDist - 1);
    const x = t.px[i] + t.rx[i] * side * d;
    const z = t.pz[i] + t.rz[i] * side * d;
    const nd = nearestSampleDist(t, x, z);
    if (nd < minDist || nd > maxDist) continue;
    let ok = true;
    for (let k = 0; k < out.length; k++) {
      if (Math.hypot(out[k].x - x, out[k].z - z) < spacing) {
        ok = false;
        break;
      }
    }
    if (ok) out.push({ x, z, r1: rnd(), r2: rnd() });
  }
  return out;
}
