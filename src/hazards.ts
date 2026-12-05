// Spooky track hazards: ghosts that circle beside the road and throw items, and pumpkins that
// fly into the road. Pure rules, no Three.js, no DOM. Fixed-step friendly and deterministic under a seed.
// All pools are preallocated, nothing is allocated per step.
import { nextRandom } from './ai';
import {
  HAZARD_GHOST_COUNT,
  HAZARD_GHOST_HEIGHT,
  HAZARD_GHOST_ORBIT_RADIUS,
  HAZARD_GHOST_ORBIT_SPEED,
  HAZARD_GHOST_RANGE,
  HAZARD_GHOST_SIDE,
  HAZARD_GHOST_THROW_MAX,
  HAZARD_GHOST_THROW_MIN,
  HAZARD_NEAR_SAMPLES,
  HAZARD_PROJECTILE_LIFE,
  HAZARD_PROJECTILE_MAX,
  HAZARD_PROJECTILE_RADIUS,
  HAZARD_PROJECTILE_SPEED,
  HAZARD_PUMPKIN_AHEAD_MAX,
  HAZARD_PUMPKIN_AHEAD_MIN,
  HAZARD_PUMPKIN_ARC,
  HAZARD_PUMPKIN_FLIGHT,
  HAZARD_PUMPKIN_LAND_MAX,
  HAZARD_PUMPKIN_LAUNCH_SIDE,
  HAZARD_PUMPKIN_LIFE,
  HAZARD_PUMPKIN_MAX,
  HAZARD_PUMPKIN_PERIOD_MAX,
  HAZARD_PUMPKIN_PERIOD_MIN,
  HAZARD_PUMPKIN_RADIUS,
  HAZARD_PUMPKIN_ROLL,
  HAZARD_PUMPKIN_SITES,
  HAZARD_REPEAT_LOCK,
  HAZARD_SPIN,
  HAZARD_START_CLEAR_SAMPLES,
  HAZARD_START_DELAY,
  ROAD_HALF_WIDTH,
} from './constants';
import type { Locator } from './kart/locate';
import { isProtected, spinOut, type KartState } from './kart/physics';
import type { TrackDef } from './track/data';
import type { TrackSamples } from './track/sampling';

export interface HazardKart {
  state: KartState;
  loc: Locator;
}

export type HazardEvent = 'throw' | 'pumpkin' | 'hit' | 'smash';

// ---- Pure fairness helpers ----

/** Hazards run on spooky tracks, or anywhere when the player turned them on. */
export function hazardsEnabled(def: TrackDef, setting: boolean): boolean {
  return def.spooky || setting;
}

/** Shortest distance between two sample indices around the loop. */
export function loopDistance(a: number, b: number, n: number): number {
  const d = Math.abs(a - b) % n;
  return Math.min(d, n - d);
}

/** True when a sample is far enough from the start line for a hazard. */
export function clearOfStart(sample: number, n: number): boolean {
  return loopDistance(sample, 0, n) >= HAZARD_START_CLEAR_SAMPLES;
}

/** Road width left free beside a pumpkin whose centre is `offset` from the centreline. */
export function freeRoadGap(offset: number, radius: number = HAZARD_PUMPKIN_RADIUS): number {
  const left = Math.max(0, offset - radius + ROAD_HALF_WIDTH);
  const right = Math.max(0, ROAD_HALF_WIDTH - (offset + radius));
  return Math.max(left, right);
}

/** A pumpkin blocks the road when no gap of at least one half road width remains. */
export function blocksFullWidth(offset: number, radius: number = HAZARD_PUMPKIN_RADIUS): boolean {
  return freeRoadGap(offset, radius) < ROAD_HALF_WIDTH;
}

/** Landing offset for a pumpkin on one side (sign +1 or -1) of the centreline, u in 0..1. Never crosses the centre. */
export function pumpkinLandingOffset(sign: number, u: number): number {
  const lo = HAZARD_PUMPKIN_RADIUS + 0.2;
  const o = lo + Math.min(1, Math.max(0, u)) * (HAZARD_PUMPKIN_LAND_MAX - lo);
  return (sign < 0 ? -1 : 1) * o;
}

/** A kart may be hit when it is not spinning or protected and this hazard did not hit it recently. */
export function canHit(k: KartState, lastHitBy: number, lastHitAt: number, hazardId: number, now: number): boolean {
  if (isProtected(k)) return false;
  if (lastHitBy === hazardId && now - lastHitAt < HAZARD_REPEAT_LOCK) return false;
  return true;
}

// ---- Entities ----

export interface Ghost {
  id: number;
  active: boolean;
  /** Anchor sample on the track and side of the road (+1 right, -1 left). */
  sample: number;
  side: number;
  cx: number;
  cz: number;
  angle: number;
  x: number;
  y: number;
  z: number;
  throwTimer: number;
}

export interface Projectile {
  id: number;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  /** Sample nearest to the launch point. */
  sample: number;
  owner: number;
}

export interface Pumpkin {
  id: number;
  active: boolean;
  /** Launch and landing positions. */
  sx: number;
  sz: number;
  lx: number;
  lz: number;
  x: number;
  y: number;
  z: number;
  age: number;
  sample: number;
  /** Side of the centreline it lands on, +1 right, -1 left. */
  sign: number;
  /** Lateral offset from the centreline right now. */
  offset: number;
  landed: boolean;
}

export interface PumpkinSite {
  sample: number;
  sign: number;
  u: number;
}

const GHOST_ID_BASE = 0;
const PUMPKIN_ID_BASE = 100;

export class HazardSystem {
  readonly ghosts: Ghost[] = [];
  readonly projectiles: Projectile[] = [];
  readonly pumpkins: Pumpkin[] = [];
  readonly sites: PumpkinSite[] = [];
  time = 0;
  hits = 0;
  onEvent: ((e: HazardEvent, x: number, z: number, kart: number) => void) | null = null;
  private readonly rng: { rng: number };
  private pumpkinTimer = 0;
  private readonly lastHitBy: Int32Array;
  private readonly lastHitAt: Float32Array;

  constructor(private readonly t: TrackSamples, def: TrackDef, private readonly karts: HazardKart[], seed = 1, public enabled = true) {
    this.rng = { rng: ((seed + def.seed * 7919) * 2654435761) >>> 0 || 1 };
    this.lastHitBy = new Int32Array(karts.length).fill(-1);
    this.lastHitAt = new Float32Array(karts.length);
    const n = t.n;
    // Ghost anchors are spread evenly round the loop, jittered, never near the start.
    for (let i = 0; i < HAZARD_GHOST_COUNT; i++) {
      const span = n / HAZARD_GHOST_COUNT;
      let s = Math.floor(span * i + span * 0.5 + (nextRandom(this.rng) - 0.5) * span * 0.4) % n;
      if (!clearOfStart(s, n)) s = (s + HAZARD_START_CLEAR_SAMPLES) % n;
      const side = nextRandom(this.rng) < 0.5 ? -1 : 1;
      this.ghosts.push({
        id: GHOST_ID_BASE + i, active: false, sample: s, side,
        cx: t.px[s] + t.rx[s] * side * HAZARD_GHOST_SIDE, cz: t.pz[s] + t.rz[s] * side * HAZARD_GHOST_SIDE,
        angle: nextRandom(this.rng) * Math.PI * 2, x: 0, y: HAZARD_GHOST_HEIGHT, z: 0,
        throwTimer: HAZARD_START_DELAY + HAZARD_GHOST_THROW_MIN + nextRandom(this.rng) * (HAZARD_GHOST_THROW_MAX - HAZARD_GHOST_THROW_MIN),
      });
      this.placeGhost(this.ghosts[i]);
    }
    for (let i = 0; i < HAZARD_PROJECTILE_MAX; i++) {
      this.projectiles.push({ id: 0, active: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, age: 0, sample: 0, owner: -1 });
    }
    for (let i = 0; i < HAZARD_PUMPKIN_MAX; i++) {
      this.pumpkins.push({
        id: PUMPKIN_ID_BASE + i, active: false, sx: 0, sz: 0, lx: 0, lz: 0, x: 0, y: 0, z: 0, age: 0,
        sample: 0, sign: 1, offset: 0, landed: false,
      });
    }
    for (let i = 0; i < HAZARD_PUMPKIN_SITES; i++) {
      let s = Math.floor(nextRandom(this.rng) * n);
      if (!clearOfStart(s, n)) s = (s + HAZARD_START_CLEAR_SAMPLES * 2) % n;
      this.sites.push({ sample: s, sign: nextRandom(this.rng) < 0.5 ? -1 : 1, u: nextRandom(this.rng) });
    }
    this.pumpkinTimer = HAZARD_START_DELAY + HAZARD_PUMPKIN_PERIOD_MIN;
  }

  private placeGhost(g: Ghost): void {
    g.x = g.cx + Math.cos(g.angle) * HAZARD_GHOST_ORBIT_RADIUS;
    g.z = g.cz + Math.sin(g.angle) * HAZARD_GHOST_ORBIT_RADIUS;
    g.y = HAZARD_GHOST_HEIGHT + Math.sin(g.angle * 2) * 0.6;
  }

  /** Back to the pre-race state. */
  reset(): void {
    this.time = 0;
    this.hits = 0;
    this.pumpkinTimer = HAZARD_START_DELAY + HAZARD_PUMPKIN_PERIOD_MIN;
    for (const g of this.ghosts) {
      g.active = false;
      g.throwTimer = HAZARD_START_DELAY + HAZARD_GHOST_THROW_MIN + nextRandom(this.rng) * (HAZARD_GHOST_THROW_MAX - HAZARD_GHOST_THROW_MIN);
    }
    for (const p of this.projectiles) p.active = false;
    for (const p of this.pumpkins) p.active = false;
    this.lastHitBy.fill(-1);
    this.lastHitAt.fill(0);
  }

  /** Is a projectile or pumpkin already active near this sample? Used for the local density limit. */
  private busyNear(sample: number, pumpkin: boolean, projectile: boolean): boolean {
    const n = this.t.n;
    if (pumpkin) {
      for (const p of this.pumpkins) if (p.active && loopDistance(p.sample, sample, n) < HAZARD_NEAR_SAMPLES) return true;
    }
    if (projectile) {
      for (const p of this.projectiles) if (p.active && loopDistance(p.sample, sample, n) < HAZARD_NEAR_SAMPLES) return true;
    }
    return false;
  }

  private hitKart(i: number, hazardId: number, x: number, z: number): boolean {
    const k = this.karts[i].state;
    if (!canHit(k, this.lastHitBy[i], this.lastHitAt[i], hazardId, this.time)) return false;
    if (!spinOut(k, HAZARD_SPIN)) return false;
    this.lastHitBy[i] = hazardId;
    this.lastHitAt[i] = this.time;
    this.hits++;
    if (this.onEvent) this.onEvent('hit', x, z, i);
    return true;
  }

  /** Index of the nearest unprotected kart ahead of the ghost within range, or -1. */
  private pickTarget(g: Ghost): number {
    const n = this.t.n;
    const fx = this.t.fx[g.sample];
    const fz = this.t.fz[g.sample];
    let best = -1;
    let bestD = HAZARD_GHOST_RANGE;
    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      if (isProtected(k.state)) continue;
      const dx = k.state.x - g.x;
      const dz = k.state.z - g.z;
      if (dx * fx + dz * fz <= 0) continue;
      if (loopDistance(k.loc.index, g.sample, n) > HAZARD_GHOST_RANGE / this.t.spacing + 5) continue;
      const d = Math.hypot(dx, dz);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private throwAt(g: Ghost, target: number): boolean {
    let slot: Projectile | null = null;
    for (const p of this.projectiles) {
      if (!p.active) {
        slot = p;
        break;
      }
    }
    if (!slot) return false;
    const k = this.karts[target].state;
    // Lead the target by the flight time to the current distance.
    const d0 = Math.hypot(k.x - g.x, k.z - g.z);
    const lead = d0 / HAZARD_PROJECTILE_SPEED;
    const tx = k.x + k.vx * lead;
    const tz = k.z + k.vz * lead;
    const dx = tx - g.x;
    const dz = tz - g.z;
    const d = Math.hypot(dx, dz) || 1;
    slot.active = true;
    slot.id = 50 + g.id;
    slot.owner = g.id;
    slot.x = g.x;
    slot.y = g.y;
    slot.z = g.z;
    slot.vx = (dx / d) * HAZARD_PROJECTILE_SPEED;
    slot.vz = (dz / d) * HAZARD_PROJECTILE_SPEED;
    slot.age = 0;
    slot.sample = g.sample;
    if (this.onEvent) this.onEvent('throw', g.x, g.z, target);
    return true;
  }

  private launchPumpkin(): void {
    let slot: Pumpkin | null = null;
    for (const p of this.pumpkins) {
      if (!p.active) {
        slot = p;
        break;
      }
    }
    if (!slot) return;
    const n = this.t.n;
    const ki = Math.floor(nextRandom(this.rng) * this.karts.length) % this.karts.length;
    const from = this.karts[ki].loc.index;
    // First planned site that lies ahead of the chosen kart, in range, clear of the start and not crowded.
    for (let j = 0; j < this.sites.length; j++) {
      const site = this.sites[j];
      const ahead = (site.sample - from + n) % n;
      if (ahead < HAZARD_PUMPKIN_AHEAD_MIN || ahead > HAZARD_PUMPKIN_AHEAD_MAX) continue;
      if (!clearOfStart(site.sample, n)) continue;
      if (this.busyNear(site.sample, true, true)) continue;
      const s = site.sample;
      const t = this.t;
      const off = pumpkinLandingOffset(site.sign, site.u);
      slot.active = true;
      slot.landed = false;
      slot.age = 0;
      slot.sample = s;
      slot.sign = site.sign;
      slot.sx = t.px[s] + t.rx[s] * site.sign * HAZARD_PUMPKIN_LAUNCH_SIDE;
      slot.sz = t.pz[s] + t.rz[s] * site.sign * HAZARD_PUMPKIN_LAUNCH_SIDE;
      slot.lx = t.px[s] + t.rx[s] * off;
      slot.lz = t.pz[s] + t.rz[s] * off;
      slot.x = slot.sx;
      slot.y = 0;
      slot.z = slot.sz;
      slot.offset = site.sign * HAZARD_PUMPKIN_LAUNCH_SIDE;
      if (this.onEvent) this.onEvent('pumpkin', slot.sx, slot.sz, -1);
      return;
    }
  }

  /** Advance by dt seconds. Call with a fixed step for identical results. */
  update(dt: number): void {
    if (!this.enabled) return;
    this.time += dt;
    const live = this.time >= HAZARD_START_DELAY;

    for (let i = 0; i < this.ghosts.length; i++) {
      const g = this.ghosts[i];
      g.active = live;
      g.angle += HAZARD_GHOST_ORBIT_SPEED * dt;
      this.placeGhost(g);
      if (!live) continue;
      g.throwTimer -= dt;
      if (g.throwTimer > 0) continue;
      const target = this.pickTarget(g);
      if (target < 0 || this.busyNear(g.sample, false, true)) {
        g.throwTimer = 0.5;
        continue;
      }
      if (this.throwAt(g, target)) {
        g.throwTimer = HAZARD_GHOST_THROW_MIN + nextRandom(this.rng) * (HAZARD_GHOST_THROW_MAX - HAZARD_GHOST_THROW_MIN);
      } else {
        g.throwTimer = 0.5;
      }
    }

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) continue;
      p.age += dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y = Math.max(0.8, p.y - 2 * dt);
      if (p.age >= HAZARD_PROJECTILE_LIFE) {
        p.active = false;
        continue;
      }
      for (let k = 0; k < this.karts.length; k++) {
        const s = this.karts[k].state;
        const dx = s.x - p.x;
        const dz = s.z - p.z;
        if (dx * dx + dz * dz > HAZARD_PROJECTILE_RADIUS * HAZARD_PROJECTILE_RADIUS) continue;
        if (this.hitKart(k, p.id, p.x, p.z)) {
          p.active = false;
          break;
        }
      }
    }

    if (live) {
      this.pumpkinTimer -= dt;
      if (this.pumpkinTimer <= 0) {
        this.launchPumpkin();
        this.pumpkinTimer = HAZARD_PUMPKIN_PERIOD_MIN + nextRandom(this.rng) * (HAZARD_PUMPKIN_PERIOD_MAX - HAZARD_PUMPKIN_PERIOD_MIN);
      }
    }

    for (let i = 0; i < this.pumpkins.length; i++) {
      const p = this.pumpkins[i];
      if (!p.active) continue;
      p.age += dt;
      if (!p.landed) {
        const u = Math.min(1, p.age / HAZARD_PUMPKIN_FLIGHT);
        p.x = p.sx + (p.lx - p.sx) * u;
        p.z = p.sz + (p.lz - p.sz) * u;
        p.y = 4 * HAZARD_PUMPKIN_ARC * u * (1 - u);
        if (u >= 1) {
          p.landed = true;
          p.y = 0;
          p.age = 0;
        }
      } else {
        // Roll outward along the side it landed on, so it never crosses the centreline.
        const t = this.t;
        const s = p.sample;
        const roll = HAZARD_PUMPKIN_ROLL * dt * p.sign;
        p.x += t.rx[s] * roll;
        p.z += t.rz[s] * roll;
        p.offset = (p.x - t.px[s]) * t.rx[s] + (p.z - t.pz[s]) * t.rz[s];
        if (p.age >= HAZARD_PUMPKIN_LIFE) {
          p.active = false;
          if (this.onEvent) this.onEvent('smash', p.x, p.z, -1);
          continue;
        }
        for (let k = 0; k < this.karts.length; k++) {
          const s2 = this.karts[k].state;
          const dx = s2.x - p.x;
          const dz = s2.z - p.z;
          const r = HAZARD_PUMPKIN_RADIUS + 1;
          if (dx * dx + dz * dz > r * r) continue;
          if (this.hitKart(k, p.id, p.x, p.z)) {
            p.active = false;
            if (this.onEvent) this.onEvent('smash', p.x, p.z, -1);
            break;
          }
        }
      }
      if (!p.landed) p.offset = p.sign * Math.abs((p.x - this.t.px[p.sample]) * this.t.rx[p.sample] + (p.z - this.t.pz[p.sample]) * this.t.rz[p.sample]);
    }
  }
}
