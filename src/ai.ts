// AI drivers: line following, corner speed, lanes, overtaking, rubber banding, item use.
// Pure logic, no Three.js types. AI karts never drift.
import {
  AI_BRAKE_OVER,
  AI_CORNER_FREE_TURN,
  AI_CORNER_GAIN,
  AI_CORNER_WINDOW,
  AI_ITEM_DELAY_MAX,
  AI_ITEM_DELAY_MIN,
  AI_ITEM_FORCE_AFTER,
  AI_LANE_LIMIT,
  AI_LOOK_BASE,
  AI_LOOK_SPEED,
  AI_MIN_TARGET_SPEED,
  AI_OIL_RANGE,
  AI_OIL_SIDE,
  AI_OVERTAKE_AHEAD,
  AI_OVERTAKE_SHIFT,
  AI_OVERTAKE_SIDE,
  AI_SHELL_RANGE,
  AI_SHELL_SIDE,
  AI_SHIFT_RATE,
  AI_STEER_GAIN,
  AI_WEAVE,
  ROAD_HALF_WIDTH,
  RUBBER_RANGE,
  RUBBER_SKILL_CAP,
  RUBBER_WINDOW,
  TOP_SPEED,
} from './constants';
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
  { name: 'Mina', color: 0xff7ab8, skill: 0.94, lane: 3 },
  { name: 'Bolt', color: 0xf5b82e, skill: 0.96, lane: -2 },
  { name: 'Juno', color: 0x35c46b, skill: 0.93, lane: 5 },
  { name: 'Pip', color: 0xb455e8, skill: 0.92, lane: 0 },
];

export type HeldItem = 'none' | 'turbo' | 'shell' | 'oil';

/** Per driver mutable AI memory. */
export interface AIMind {
  /** Current sideways shift for overtaking, eased toward its target. */
  shift: number;
  holding: boolean;
  itemDelay: number;
  itemHeld: number;
  rng: number;
}

export function createMind(seed = 1): AIMind {
  return { shift: 0, holding: false, itemDelay: 0, itemHeld: 0, rng: (seed * 2654435761) >>> 0 || 1 };
}

export function resetMind(m: AIMind): void {
  m.shift = 0;
  m.holding = false;
  m.itemDelay = 0;
  m.itemHeld = 0;
}

/** Small seeded generator (mulberry32) so tests are repeatable. */
export function nextRandom(m: { rng: number }): number {
  m.rng = (m.rng + 0x6d2b79f5) >>> 0;
  let t = m.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export interface HasState {
  state: KartState;
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Skill after rubber banding. Karts behind the player speed up by up to 7%, karts far ahead ease off.
 * Never exceeds the 1.04 cap.
 */
export function rubberSkill(base: number, playerProgress: number, aiProgress: number): number {
  const strength = Math.max(-1, Math.min(1, (playerProgress - aiProgress) / RUBBER_WINDOW));
  return Math.min(RUBBER_SKILL_CAP, base * (1 + RUBBER_RANGE * strength));
}

/** Target speed for the sharpest turn over the next samples. */
export function cornerSpeed(t: TrackSamples, index: number, skill: number): number {
  const n = t.n;
  let turn = 0;
  for (let k = 0; k < AI_CORNER_WINDOW; k++) {
    const a = Math.abs(t.turn[(index + k) % n]);
    if (a > turn) turn = a;
  }
  const maxSpeed = TOP_SPEED * skill;
  return Math.min(maxSpeed, Math.max(AI_MIN_TARGET_SPEED, maxSpeed * (1 - AI_CORNER_GAIN * (turn - AI_CORNER_FREE_TURN))));
}

/**
 * Fill `out` with the driving input for a kart following the racing line.
 * With `mind` and `others` the kart also shifts lane to overtake a kart just ahead.
 */
export function aiControl(
  t: TrackSamples,
  s: KartState,
  loc: Locator,
  skill: number,
  lane: number,
  time: number,
  out: KartInput,
  mind?: AIMind,
  others?: ReadonlyArray<HasState>,
  dt = 0,
): void {
  const n = t.n;
  const speed = Math.max(0, s.speed);
  const sinH = Math.sin(s.h);
  const cosH = Math.cos(s.h);

  let shift = 0;
  if (mind) {
    let want = 0;
    if (others) {
      for (let i = 0; i < others.length; i++) {
        const o = others[i].state;
        if (o === s) continue;
        const dx = o.x - s.x;
        const dz = o.z - s.z;
        const fwd = dx * sinH + dz * cosH;
        if (fwd <= 0 || fwd > AI_OVERTAKE_AHEAD) continue;
        const side = -dx * cosH + dz * sinH;
        if (Math.abs(side) > AI_OVERTAKE_SIDE) continue;
        want = side > 0 || (side === 0 && lane > 0) ? -AI_OVERTAKE_SHIFT : AI_OVERTAKE_SHIFT;
        break;
      }
    }
    mind.shift += (want - mind.shift) * Math.min(1, AI_SHIFT_RATE * dt);
    shift = mind.shift;
  }

  const ti = (loc.index + Math.round(AI_LOOK_BASE + AI_LOOK_SPEED * speed)) % n;
  const lanePart = Math.max(-AI_LANE_LIMIT, Math.min(AI_LANE_LIMIT, lane + AI_WEAVE * Math.sin(time * 0.7 + lane)));
  const off = Math.max(-(ROAD_HALF_WIDTH - 1.5), Math.min(ROAD_HALF_WIDTH - 1.5, lanePart + shift));
  const tx = t.px[ti] + t.rx[ti] * off;
  const tz = t.pz[ti] + t.rz[ti] * off;
  const diff = wrap(Math.atan2(tx - s.x, tz - s.z) - s.h);
  // Positive steer is left, which is a positive heading change (right steer decreases h).
  out.steer = Math.max(-1, Math.min(1, diff * AI_STEER_GAIN));

  const target = cornerSpeed(t, loc.index, skill);
  out.gas = s.speed < target;
  out.brake = s.speed > target + AI_BRAKE_OVER;
  out.drift = false;
}

/**
 * Decide whether an AI (or autopilot) kart uses its held item now.
 * Waits 1.5 to 4 s after getting the item. Turbo at once, shell with a kart within 80 ahead,
 * oil with a kart within 30 behind. Fires anyway after a long wait so nothing is held forever.
 */
export function aiWantsItem(item: HeldItem, mind: AIMind, s: KartState, others: ReadonlyArray<HasState>, dt: number): boolean {
  if (item === 'none') {
    mind.holding = false;
    mind.itemHeld = 0;
    return false;
  }
  if (!mind.holding) {
    mind.holding = true;
    mind.itemHeld = 0;
    mind.itemDelay = AI_ITEM_DELAY_MIN + nextRandom(mind) * (AI_ITEM_DELAY_MAX - AI_ITEM_DELAY_MIN);
  }
  mind.itemHeld += dt;
  if (mind.itemHeld < mind.itemDelay) return false;
  if (item === 'turbo') return true;
  if (mind.itemHeld > mind.itemDelay + AI_ITEM_FORCE_AFTER) return true;
  const sinH = Math.sin(s.h);
  const cosH = Math.cos(s.h);
  for (let i = 0; i < others.length; i++) {
    const o = others[i].state;
    if (o === s) continue;
    const dx = o.x - s.x;
    const dz = o.z - s.z;
    const fwd = dx * sinH + dz * cosH;
    const side = Math.abs(-dx * cosH + dz * sinH);
    if (item === 'shell' && fwd > 0 && fwd <= AI_SHELL_RANGE && side <= AI_SHELL_SIDE) return true;
    if (item === 'oil' && fwd < 0 && -fwd <= AI_OIL_RANGE && side <= AI_OIL_SIDE) return true;
  }
  return false;
}
