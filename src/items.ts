// Item boxes, roulette, turbo, shell, oil and boost pads. Pure rules, no Three.js types.
// Shell and oil records are preallocated pools so nothing is allocated per frame.
import {
  ITEM_BOX_RADIUS,
  ITEM_BOX_RESPAWN,
  ITEM_ROULETTE_TIME,
  ODDS_FIRST,
  ODDS_OTHER,
  OIL_BEHIND,
  OIL_LIFE,
  OIL_MAX,
  OIL_OWNER_ARM,
  OIL_RADIUS,
  OIL_SPIN,
  PAD_BOOST,
  PAD_COOLDOWN,
  PAD_RADIUS,
  SHELL_HIT_RADIUS,
  SHELL_HOMING_RANGE,
  SHELL_LIFE,
  SHELL_MAX,
  SHELL_SELF_IMMUNITY,
  SHELL_SPEED,
  SHELL_SPIN,
  SHELL_TURN_RATE,
  TURBO_BOOST,
  WALL_DISTANCE,
} from './constants';
import { nextRandom, type HeldItem } from './ai';
import { createLocator, locate, type Locator } from './kart/locate';
import { addBoost, isProtected, spinOut, type KartState } from './kart/physics';
import { ITEM_OFFSETS, type TrackDef } from './track/data';
import type { TrackSamples } from './track/sampling';

export type { HeldItem };

export interface ItemSlot {
  held: HeldItem;
  /** Seconds of roulette left, 0 when not rolling. */
  roulette: number;
  /** Cooldown per pad. */
  padCd: number[];
}

export function createItemSlot(padCount: number): ItemSlot {
  return { held: 'none', roulette: 0, padCd: new Array<number>(padCount).fill(0) };
}

export interface ItemKart {
  state: KartState;
  loc: Locator;
  rank: number;
  isPlayer: boolean;
  item: ItemSlot;
}

export type ItemEvent = 'pickup' | 'use' | 'hit' | 'incoming' | 'pad';

export interface Shell {
  active: boolean;
  x: number;
  z: number;
  h: number;
  age: number;
  /** Index of the firing kart. */
  owner: number;
  /** Index of the kart being chased, or -1. */
  target: number;
  warned: boolean;
  loc: Locator;
}

export interface Oil {
  active: boolean;
  x: number;
  z: number;
  age: number;
  owner: number;
}

export interface Pt {
  x: number;
  z: number;
}

/** World positions of pads and item boxes for a track. Same maths as the track builder. */
export function trackLayout(def: TrackDef, t: TrackSamples): { pads: Pt[]; boxes: Pt[] } {
  const pads = def.pads.map((p) => ({ x: t.px[p.sample] + t.rx[p.sample] * p.offset, z: t.pz[p.sample] + t.rz[p.sample] * p.offset }));
  const boxes: Pt[] = [];
  for (const s of def.itemSets) for (const o of ITEM_OFFSETS) boxes.push({ x: t.px[s] + t.rx[s] * o, z: t.pz[s] + t.rz[s] * o });
  return { pads, boxes };
}

/** Roll an item. `r` is uniform in [0, 1). First place favours oil, everyone else favours shells. */
export function rollItem(rank: number, r: number): HeldItem {
  const o = rank <= 1 ? ODDS_FIRST : ODDS_OTHER;
  if (r < o.turbo) return 'turbo';
  if (r < o.turbo + o.shell) return 'shell';
  return 'oil';
}

export class ItemSystem {
  readonly pads: Pt[];
  readonly boxes: Pt[];
  /**
   * Seconds until each box is back for the player (or the first kart), 0 when it is available.
   * Every kart has its own timers, so karts ahead cannot empty a box set before another kart arrives.
   */
  readonly boxTimer: Float32Array;
  private readonly kartTimers: Float32Array[] = [];
  readonly shells: Shell[] = [];
  readonly oils: Oil[] = [];
  onEvent: ((e: ItemEvent, k: ItemKart) => void) | null = null;
  private readonly rng: { rng: number };

  constructor(private readonly t: TrackSamples, def: TrackDef | null, private readonly karts: ItemKart[], seed = 1) {
    const layout = def ? trackLayout(def, t) : { pads: [], boxes: [] };
    this.pads = layout.pads;
    this.boxes = layout.boxes;
    for (let i = 0; i < karts.length; i++) this.kartTimers.push(new Float32Array(this.boxes.length));
    const pi = Math.max(0, karts.findIndex((k) => k.isPlayer));
    this.boxTimer = this.kartTimers[pi] ?? new Float32Array(this.boxes.length);
    this.rng = { rng: (seed * 2246822519) >>> 0 || 1 };
    for (let i = 0; i < SHELL_MAX; i++) {
      this.shells.push({ active: false, x: 0, z: 0, h: 0, age: 0, owner: -1, target: -1, warned: false, loc: createLocator(0) });
    }
    for (let i = 0; i < OIL_MAX; i++) this.oils.push({ active: false, x: 0, z: 0, age: 0, owner: -1 });
  }

  /** Clear every box, shell, oil and kart item. */
  reset(): void {
    for (const t of this.kartTimers) t.fill(0);
    for (const s of this.shells) s.active = false;
    for (const o of this.oils) o.active = false;
    for (const k of this.karts) {
      k.item.held = 'none';
      k.item.roulette = 0;
      k.item.padCd.fill(0);
    }
  }

  private emit(e: ItemEvent, k: ItemKart): void {
    if (this.onEvent) this.onEvent(e, k);
  }

  /** Use the held item. Returns false when there is nothing to use or the roulette is still spinning. */
  use(k: ItemKart): boolean {
    const slot = k.item;
    if (slot.held === 'none' || slot.roulette > 0) return false;
    const kind = slot.held;
    slot.held = 'none';
    const s = k.state;
    if (kind === 'turbo') addBoost(s, TURBO_BOOST);
    else if (kind === 'shell') this.fire(k);
    else this.drop(k);
    this.emit('use', k);
    return true;
  }

  private fire(k: ItemKart): void {
    const sh = this.free(this.shells);
    if (!sh) return;
    const s = k.state;
    sh.active = true;
    sh.x = s.x + Math.sin(s.h) * 2.2;
    sh.z = s.z + Math.cos(s.h) * 2.2;
    sh.h = s.h;
    sh.age = 0;
    sh.owner = this.karts.indexOf(k);
    sh.target = -1;
    sh.warned = false;
    sh.loc.index = k.loc.index;
    sh.loc.laps = 0;
  }

  private drop(k: ItemKart): void {
    const o = this.free(this.oils);
    if (!o) return;
    const s = k.state;
    o.active = true;
    o.x = s.x - Math.sin(s.h) * OIL_BEHIND;
    o.z = s.z - Math.cos(s.h) * OIL_BEHIND;
    o.age = 0;
    o.owner = this.karts.indexOf(k);
  }

  private free<T extends { active: boolean }>(pool: T[]): T | null {
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) return pool[i];
    return null;
  }

  update(dt: number): void {
    const karts = this.karts;
    for (let i = 0; i < this.kartTimers.length; i++) {
      const bt = this.kartTimers[i];
      for (let b = 0; b < bt.length; b++) if (bt[b] > 0) bt[b] = Math.max(0, bt[b] - dt);
    }

    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const s = k.state;
      const slot = k.item;
      for (let p = 0; p < this.pads.length; p++) {
        if (slot.padCd[p] > 0) slot.padCd[p] = Math.max(0, slot.padCd[p] - dt);
        else {
          const dx = s.x - this.pads[p].x;
          const dz = s.z - this.pads[p].z;
          if (dx * dx + dz * dz <= PAD_RADIUS * PAD_RADIUS) {
            addBoost(s, PAD_BOOST);
            slot.padCd[p] = PAD_COOLDOWN;
            this.emit('pad', k);
          }
        }
      }
      if (slot.roulette > 0) {
        slot.roulette -= dt;
        if (slot.roulette <= 0) {
          slot.roulette = 0;
          slot.held = rollItem(k.rank, nextRandom(this.rng));
        }
      } else if (slot.held === 'none') {
        const bt = this.kartTimers[i];
        for (let b = 0; b < this.boxes.length; b++) {
          if (bt[b] > 0) continue;
          const dx = s.x - this.boxes[b].x;
          const dz = s.z - this.boxes[b].z;
          if (dx * dx + dz * dz <= ITEM_BOX_RADIUS * ITEM_BOX_RADIUS) {
            bt[b] = ITEM_BOX_RESPAWN;
            slot.roulette = ITEM_ROULETTE_TIME;
            this.emit('pickup', k);
            break;
          }
        }
      }
    }

    for (let i = 0; i < this.shells.length; i++) if (this.shells[i].active) this.updateShell(this.shells[i], dt);
    for (let i = 0; i < this.oils.length; i++) if (this.oils[i].active) this.updateOil(this.oils[i], dt);
  }

  private updateShell(sh: Shell, dt: number): void {
    const karts = this.karts;
    sh.age += dt;
    if (sh.age >= SHELL_LIFE) {
      sh.active = false;
      return;
    }
    const sinH = Math.sin(sh.h);
    const cosH = Math.cos(sh.h);

    // Home on the nearest unprotected kart ahead within range, otherwise follow the track.
    let best = -1;
    let bestD = SHELL_HOMING_RANGE * SHELL_HOMING_RANGE;
    for (let i = 0; i < karts.length; i++) {
      if (i === sh.owner) continue;
      const s = karts[i].state;
      if (isProtected(s)) continue;
      const dx = s.x - sh.x;
      const dz = s.z - sh.z;
      if (dx * sinH + dz * cosH <= 0) continue;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    sh.target = best;
    locate(this.t, sh.loc, sh.x, sh.z);
    let tx: number;
    let tz: number;
    if (best >= 0) {
      tx = karts[best].state.x;
      tz = karts[best].state.z;
      if (!sh.warned) {
        sh.warned = true;
        this.emit('incoming', karts[best]);
      }
    } else {
      const ti = (sh.loc.index + 8) % this.t.n;
      const off = Math.max(-6, Math.min(6, sh.loc.offset));
      tx = this.t.px[ti] + this.t.rx[ti] * off;
      tz = this.t.pz[ti] + this.t.rz[ti] * off;
    }
    let diff = Math.atan2(tx - sh.x, tz - sh.z) - sh.h;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const maxTurn = SHELL_TURN_RATE * dt;
    sh.h += Math.max(-maxTurn, Math.min(maxTurn, diff));
    sh.x += Math.sin(sh.h) * SHELL_SPEED * dt;
    sh.z += Math.cos(sh.h) * SHELL_SPEED * dt;

    if (Math.abs(sh.loc.offset) > WALL_DISTANCE + 1) {
      sh.active = false;
      return;
    }
    for (let i = 0; i < karts.length; i++) {
      if (i === sh.owner && sh.age < SHELL_SELF_IMMUNITY) continue;
      const s = karts[i].state;
      const dx = s.x - sh.x;
      const dz = s.z - sh.z;
      if (dx * dx + dz * dz > SHELL_HIT_RADIUS * SHELL_HIT_RADIUS) continue;
      if (spinOut(s, SHELL_SPIN)) {
        sh.active = false;
        this.emit('hit', karts[i]);
        return;
      }
    }
  }

  private updateOil(o: Oil, dt: number): void {
    o.age += dt;
    if (o.age >= OIL_LIFE) {
      o.active = false;
      return;
    }
    const karts = this.karts;
    for (let i = 0; i < karts.length; i++) {
      if (i === o.owner && o.age < OIL_OWNER_ARM) continue;
      const s = karts[i].state;
      const dx = s.x - o.x;
      const dz = s.z - o.z;
      if (dx * dx + dz * dz > OIL_RADIUS * OIL_RADIUS) continue;
      if (spinOut(s, OIL_SPIN)) {
        o.active = false;
        this.emit('hit', karts[i]);
        return;
      }
    }
  }
}
