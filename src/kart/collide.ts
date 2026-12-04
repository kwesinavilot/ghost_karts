// Pure kart to kart contact. No Three.js types.
import { KART_CLOSING_MIN, KART_COLLISION_SPEED_LOSS, KART_RADIUS, KART_RESTITUTION } from '../constants';
import type { KartState } from './physics';

/**
 * Push two overlapping karts apart (fully, half each) and, when they were closing,
 * remove the closing speed and cost each 5% speed. Returns true on contact.
 */
export function collidePair(a: KartState, b: KartState): boolean {
  const min = KART_RADIUS * 2;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-6) {
    dx = 1;
    dz = 0;
  }
  const len = d < 1e-6 ? 1 : d;
  const nx = dx / len;
  const nz = dz / len;
  const half = (min - d) / 2;
  a.x -= nx * half;
  a.z -= nz * half;
  b.x += nx * half;
  b.z += nz * half;
  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing > KART_CLOSING_MIN) {
    const j = (closing * (1 + KART_RESTITUTION)) / 2;
    a.vx -= nx * j;
    a.vz -= nz * j;
    b.vx += nx * j;
    b.vz += nz * j;
    const keep = 1 - KART_COLLISION_SPEED_LOSS;
    a.vx *= keep;
    a.vz *= keep;
    b.vx *= keep;
    b.vz *= keep;
  }
  return true;
}

/** Resolve every pair. Allocation free. */
export function collideAll(karts: ReadonlyArray<{ state: KartState }>): void {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) collidePair(karts[i].state, karts[j].state);
  }
}
