import { TRACK_SAMPLES } from '../constants';

export type Point = readonly [number, number];

export interface TrackSamples {
  n: number;
  /** Arc length between consecutive samples. */
  spacing: number;
  length: number;
  px: Float64Array;
  pz: Float64Array;
  fx: Float64Array;
  fz: Float64Array;
  /** Right vector (-forward.z, forward.x). */
  rx: Float64Array;
  rz: Float64Array;
  /** Signed turn angle from sample i to i+1 (positive = turning left, heading increases). */
  turn: Float64Array;
}

const SUBDIV = 64;

/** Closed centripetal Catmull-Rom through the control points, then equal arc length resample. */
export function sampleTrack(points: readonly Point[], n: number = TRACK_SAMPLES): TrackSamples {
  const m = points.length;
  const dense: number[] = [];
  const at = (i: number): Point => points[((i % m) + m) % m];
  for (let i = 0; i < m; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const t0 = 0;
    const t1 = t0 + Math.pow(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 0.5);
    const t2 = t1 + Math.pow(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 0.5);
    const t3 = t2 + Math.pow(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 0.5);
    for (let s = 0; s < SUBDIV; s++) {
      const t = t1 + ((t2 - t1) * s) / SUBDIV;
      const c: number[] = [0, 0];
      for (let d = 0; d < 2; d++) {
        const a1 = ((t1 - t) / (t1 - t0)) * p0[d] + ((t - t0) / (t1 - t0)) * p1[d];
        const a2 = ((t2 - t) / (t2 - t1)) * p1[d] + ((t - t1) / (t2 - t1)) * p2[d];
        const a3 = ((t3 - t) / (t3 - t2)) * p2[d] + ((t - t2) / (t3 - t2)) * p3[d];
        const b1 = ((t2 - t) / (t2 - t0)) * a1 + ((t - t0) / (t2 - t0)) * a2;
        const b2 = ((t3 - t) / (t3 - t1)) * a2 + ((t - t1) / (t3 - t1)) * a3;
        c[d] = ((t2 - t) / (t2 - t1)) * b1 + ((t - t1) / (t2 - t1)) * b2;
      }
      dense.push(c[0], c[1]);
    }
  }
  const dn = dense.length / 2;
  const cum = new Float64Array(dn + 1);
  for (let i = 0; i < dn; i++) {
    const j = (i + 1) % dn;
    cum[i + 1] = cum[i] + Math.hypot(dense[2 * j] - dense[2 * i], dense[2 * j + 1] - dense[2 * i + 1]);
  }
  const length = cum[dn];
  const spacing = length / n;
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const target = k * spacing;
    while (seg < dn - 1 && cum[seg + 1] < target) seg++;
    const j = (seg + 1) % dn;
    const f = (target - cum[seg]) / Math.max(1e-9, cum[seg + 1] - cum[seg]);
    px[k] = dense[2 * seg] + (dense[2 * j] - dense[2 * seg]) * f;
    pz[k] = dense[2 * seg + 1] + (dense[2 * j + 1] - dense[2 * seg + 1]) * f;
  }
  const fx = new Float64Array(n);
  const fz = new Float64Array(n);
  const rx = new Float64Array(n);
  const rz = new Float64Array(n);
  const turn = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n;
    const b = (i + 1) % n;
    const dx = px[b] - px[a];
    const dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    fx[i] = dx / l;
    fz[i] = dz / l;
    rx[i] = -fz[i];
    rz[i] = fx[i];
  }
  for (let i = 0; i < n; i++) {
    const b = (i + 1) % n;
    // heading h with forward (sin h, cos h): cross/dot of forward vectors
    const cross = fx[i] * fz[b] - fz[i] * fx[b];
    const dot = fx[i] * fx[b] + fz[i] * fz[b];
    turn[i] = Math.atan2(cross, dot);
  }
  return { n, spacing, length, px, pz, fx, fz, rx, rz, turn };
}
