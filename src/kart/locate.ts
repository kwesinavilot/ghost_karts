// Pure track location, laps, progress and barrier. No Three.js types.
import { LOCATE_AHEAD, LOCATE_BEHIND, ROAD_HALF_WIDTH, CURB_OUTER, WALL_DISTANCE, WALL_LOSS_MIN_OUTWARD, WALL_SPEED_LOSS } from '../constants';
import type { TrackSamples } from '../track/sampling';

export interface Locator {
  /** Last nearest sample index. */
  index: number;
  /** Completed laps, may be negative before crossing the line forward the first time. */
  laps: number;
  /** laps x n + index. */
  progress: number;
  /** dot(position - sample, right). Positive = right of the centreline. */
  offset: number;
}

export interface Movable {
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export function createLocator(index = 0): Locator {
  return { index, laps: 0, progress: index, offset: 0 };
}

/** Put the locator at a known sample with zero laps. */
export function resetLocator(l: Locator, index: number): void {
  l.index = index;
  l.laps = 0;
  l.progress = index;
  l.offset = 0;
}

export function locate(t: TrackSamples, l: Locator, x: number, z: number): void {
  const n = t.n;
  let best = l.index;
  let bestD = Infinity;
  for (let k = -LOCATE_BEHIND; k <= LOCATE_AHEAD; k++) {
    const i = (l.index + k + n) % n;
    const dx = x - t.px[i];
    const dz = z - t.pz[i];
    const d = dx * dx + dz * dz;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const prev = l.index;
  // Crossing last to first adds a lap, first to last removes one.
  if (prev > n * 0.75 && best < n * 0.25) l.laps++;
  else if (prev < n * 0.25 && best > n * 0.75) l.laps--;
  l.index = best;
  l.progress = l.laps * n + best;
  l.offset = (x - t.px[best]) * t.rx[best] + (z - t.pz[best]) * t.rz[best];
}

/** True when beyond the curb (grass). */
export function isOffRoad(offset: number): boolean {
  return Math.abs(offset) > CURB_OUTER;
}

export function isOnRoad(offset: number): boolean {
  return Math.abs(offset) <= ROAD_HALF_WIDTH;
}

/**
 * Wall at WALL_DISTANCE from the centreline: push the kart back, remove outward velocity.
 * Real impacts (outward speed above WALL_LOSS_MIN_OUTWARD) also cost WALL_SPEED_LOSS of speed.
 * Returns true on an impact.
 */
export function applyBarrier(t: TrackSamples, l: Locator, m: Movable): boolean {
  const o = l.offset;
  if (Math.abs(o) <= WALL_DISTANCE) return false;
  const side = o > 0 ? 1 : -1;
  const rx = t.rx[l.index] * side;
  const rz = t.rz[l.index] * side;
  const push = Math.abs(o) - WALL_DISTANCE;
  m.x -= rx * push;
  m.z -= rz * push;
  l.offset = side * WALL_DISTANCE;
  const out = m.vx * rx + m.vz * rz;
  if (out <= 0) return false;
  m.vx -= rx * out;
  m.vz -= rz * out;
  if (out > WALL_LOSS_MIN_OUTWARD) {
    m.vx *= 1 - WALL_SPEED_LOSS;
    m.vz *= 1 - WALL_SPEED_LOSS;
  }
  return true;
}
