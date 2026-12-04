// Simple line follower used by AI karts and the finish autopilot. No Three.js types.
// FEAT-004 extends this with rubber banding, overtaking and items.
import { TOP_SPEED } from './constants';
import type { KartInput, KartState } from './kart/physics';
import type { Locator } from './kart/locate';
import type { TrackSamples } from './track/sampling';

export interface AIDriver {
  name: string;
  color: number;
  skill: number;
  lane: number;
}

export const AI_DRIVERS: readonly AIDriver[] = [
  { name: 'Rex', color: 0xe8423c, skill: 0.95, lane: -4 },
  { name: 'Mina', color: 0xff7ab8, skill: 0.93, lane: 3 },
  { name: 'Bolt', color: 0xf5b82e, skill: 0.97, lane: -2 },
  { name: 'Juno', color: 0x35c46b, skill: 0.91, lane: 5 },
  { name: 'Pip', color: 0xb455e8, skill: 0.9, lane: 0 },
];

const LOOK_BASE = 6;
const LOOK_SPEED = 0.35;
const CORNER_WINDOW = 18;
const MIN_TARGET_SPEED = 17;

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Fill `out` with the driving input for a kart following the racing line. */
export function aiControl(t: TrackSamples, s: KartState, loc: Locator, skill: number, lane: number, time: number, out: KartInput): void {
  const n = t.n;
  const speed = Math.max(0, s.speed);
  const ti = (loc.index + Math.round(LOOK_BASE + LOOK_SPEED * speed)) % n;
  const off = Math.max(-6, Math.min(6, lane + 2 * Math.sin(time * 0.7 + lane)));
  const tx = t.px[ti] + t.rx[ti] * off;
  const tz = t.pz[ti] + t.rz[ti] * off;
  const diff = wrap(Math.atan2(tx - s.x, tz - s.z) - s.h);
  out.steer = Math.max(-1, Math.min(1, diff * 2.2));

  let turn = 0;
  for (let k = 0; k < CORNER_WINDOW; k++) {
    const a = Math.abs(t.turn[(loc.index + k) % n]);
    if (a > turn) turn = a;
  }
  const maxSpeed = TOP_SPEED * skill;
  const target = Math.min(maxSpeed, Math.max(MIN_TARGET_SPEED, maxSpeed * (1 - 8 * (turn - 0.04))));
  out.gas = s.speed < target;
  out.brake = s.speed > target + 6;
  out.drift = false;
}
