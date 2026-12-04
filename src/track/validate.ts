import type { TrackSamples } from './sampling';

export const MIN_SEPARATION = 24;
export const MIN_RADIUS = 35;
/** Samples closer than this along the loop count as adjacent. */
export const ADJACENT_SAMPLES = 16;

export interface ValidationResult {
  minSeparation: number;
  minRadius: number;
  ok: boolean;
}

export function validateTrack(t: TrackSamples): ValidationResult {
  let minSep = Infinity;
  for (let i = 0; i < t.n; i++) {
    for (let j = i + 1; j < t.n; j++) {
      const gap = Math.min(j - i, t.n - (j - i));
      if (gap <= ADJACENT_SAMPLES) continue;
      const d = Math.hypot(t.px[i] - t.px[j], t.pz[i] - t.pz[j]);
      if (d < minSep) minSep = d;
    }
  }
  let minRadius = Infinity;
  for (let i = 0; i < t.n; i++) {
    const a = Math.abs(t.turn[i]);
    if (a > 1e-9) minRadius = Math.min(minRadius, t.spacing / a);
  }
  return { minSeparation: minSep, minRadius, ok: minSep >= MIN_SEPARATION && minRadius >= MIN_RADIUS };
}
