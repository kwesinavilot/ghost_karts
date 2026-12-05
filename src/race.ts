// Race flow state machine: grid, countdown, laps, ranking, finish, results, pause, reset.
// Pure logic (no Three.js, no DOM) so it runs in Node tests.
import {
  AI_FINISH_WAIT,
  DEFAULT_KART_STATS,
  type KartStats,
  COUNTDOWN_TIME,
  FINISH_SKILL,
  GRID_FIRST_ROW,
  GRID_LATERAL,
  GRID_ROW_GAP,
  GRID_TIME,
  KART_COUNT,
  PLAYER_SLOT,
  RESET_HOLD,
  RESET_PROTECTION,
  RESULTS_MIN_DELAY,
  ROCKET_BOOST,
  ROCKET_WINDOW,
  STALL_TIME,
  STUCK_SPEED,
  STUCK_TIME,
  WRONG_WAY_DELAY,
  WRONG_WAY_MIN_SPEED,
} from './constants';
import { AI_DRIVERS, aiControl, aiWantsItem, createMind, resetMind, rubberSkill, type AIMind } from './ai';
import { ItemSystem, createItemSlot, type ItemEvent, type ItemSlot } from './items';
import { HazardSystem, type HazardEvent } from './hazards';
import { collideAll } from './kart/collide';
import type { TrackDef, TrackId } from './track/data';
import { applyBarrier, createLocator, isOffRoad, locate, resetLocator, type Locator } from './kart/locate';
import { addBoost, createInput, createKartState, step as stepKart, type KartInput, type KartState } from './kart/physics';
import type { TrackSamples } from './track/sampling';

export type Phase = 'menu' | 'grid' | 'countdown' | 'race' | 'finish' | 'results';
export type RaceEvent = 'go' | 'rocket' | 'stall' | 'lap' | 'newbest' | 'finish' | 'results' | 'turbo' | 'reset' | 'hit' | 'incoming' | 'itemget' | 'itemuse' | 'pad' | 'bump';

/** Choices made in the menu. They persist for the browser session. */
export interface RaceSettings {
  track: TrackId;
  color: number;
  laps: number;
  /** Ghost and pumpkin hazards on spooky tracks (used by free play). */
  hazards: boolean;
}

export function defaultSettings(): RaceSettings {
  return { track: 'sunny', color: 0, laps: 3, hazards: true };
}

// ---- Pure rule helpers ----

/** Race clock that stops while paused. */
export class RaceClock {
  elapsed = 0;
  paused = false;
  tick(dt: number): void {
    if (!this.paused) this.elapsed += dt;
  }
  reset(): void {
    this.elapsed = 0;
    this.paused = false;
  }
}

export interface Countdown {
  t: number;
  /** Gas was pressed before the rocket window opened. */
  early: boolean;
  go: boolean;
}

export function createCountdown(): Countdown {
  return { t: 0, early: false, go: false };
}

/** Advance the countdown. Returns true on the step that reaches GO. */
export function countdownStep(c: Countdown, gas: boolean, dt: number): boolean {
  if (c.go) return false;
  if (gas && c.t < COUNTDOWN_TIME - ROCKET_WINDOW) c.early = true;
  c.t += dt;
  if (c.t >= COUNTDOWN_TIME) {
    c.go = true;
    return true;
  }
  return false;
}

export type StartOutcome = 'rocket' | 'stall' | 'none';

/** Early press stalls, gas held at GO (first pressed inside the window) gives a rocket start. */
export function startOutcome(c: Countdown, gasHeldAtGo: boolean): StartOutcome {
  if (c.early) return 'stall';
  return gasHeldAtGo ? 'rocket' : 'none';
}

/** Number shown during the countdown: 3, 2, 1, or 0 at GO. */
export function countdownNumber(c: Countdown): number {
  return c.go ? 0 : Math.max(1, Math.ceil(COUNTDOWN_TIME - c.t));
}

export interface Rankable {
  progress: number;
  finished: boolean;
  finishOrder: number;
  rank: number;
}

/** Finished karts first by finish order, then by progress. Writes rank (1 based) in place, no allocation. */
export function computeRanks(karts: Rankable[]): void {
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    let r = 1;
    for (let j = 0; j < karts.length; j++) {
      if (j === i) continue;
      const b = karts[j];
      let ahead: boolean;
      if (a.finished && b.finished) ahead = b.finishOrder < a.finishOrder;
      else if (a.finished) ahead = false;
      else if (b.finished) ahead = true;
      else ahead = b.progress > a.progress || (b.progress === a.progress && j < i);
      if (ahead) r++;
    }
    a.rank = r;
  }
}

/** Accumulates seconds spent moving against the track. Returns the new timer value. */
export function updateWrongWay(timer: number, speedAlongTrack: number, dt: number): number {
  return speedAlongTrack < -WRONG_WAY_MIN_SPEED ? timer + dt : 0;
}

// ---- Race ----

export interface RaceKart {
  name: string;
  color: number;
  isPlayer: boolean;
  /** Handling multipliers. Only the player kart ever differs from the default. */
  stats: KartStats;
  skill: number;
  lane: number;
  state: KartState;
  input: KartInput;
  loc: Locator;
  /** Highest lap count seen, so reversing and returning never counts twice. */
  lapsMax: number;
  lapStart: number;
  bestLap: number;
  /** Progress with a fractional part for ranking. */
  progress: number;
  rank: number;
  finished: boolean;
  finishOrder: number;
  finishTime: number;
  stuck: number;
  /** Times the stuck rule put this kart back on the centreline. */
  resets: number;
  item: ItemSlot;
  mind: AIMind;
}

function newKart(name: string, color: number, isPlayer: boolean, skill: number, lane: number, padCount: number, seed: number): RaceKart {
  return {
    name, color, isPlayer, stats: DEFAULT_KART_STATS, skill, lane,
    state: createKartState(), input: createInput(), loc: createLocator(0),
    lapsMax: -1, lapStart: 0, bestLap: Infinity, progress: 0, rank: 1,
    finished: false, finishOrder: 0, finishTime: 0, stuck: 0, resets: 0,
    item: createItemSlot(padCount), mind: createMind(seed),
  };
}

export class Race {
  readonly karts: RaceKart[] = [];
  readonly player: RaceKart;
  readonly clock = new RaceClock();
  phase: Phase = 'menu';
  totalLaps = 3;
  countdown: Countdown = createCountdown();
  /** Let the autopilot drive the player (tests, debugging). */
  playerAuto = false;
  /** Best lap stored from earlier sessions, or Infinity. */
  storedBest = Infinity;
  newRecord = false;
  wrongWayTimer = 0;
  resetHold = 0;
  onEvent: ((e: RaceEvent, k: RaceKart) => void) | null = null;
  /** Karts in final order, set when results begin. */
  results: RaceKart[] = [];

  private gridTimer = 0;
  private finishTimer = 0;
  private finishCount = 0;
  private time = 0;

  readonly items: ItemSystem;
  /** Ghost and pumpkin hazards, null when no track definition was given. */
  readonly hazards: HazardSystem | null;
  /** Hazard sounds and effects (throw, pumpkin launch, smash). Hits go through onEvent as 'hit'. */
  onHazard: ((e: HazardEvent, x: number, z: number) => void) | null = null;

  constructor(readonly samples: TrackSamples, playerColor: number, def: TrackDef | null = null, seed = 1) {
    const padCount = def ? def.pads.length : 0;
    for (let i = 0, a = 0; i < KART_COUNT; i++) {
      if (i === PLAYER_SLOT) this.karts.push(newKart('You', playerColor, true, 1, 0, padCount, seed + i));
      else {
        const d = AI_DRIVERS[a++];
        this.karts.push(newKart(d.name, d.color, false, d.skill, d.lane, padCount, seed + i));
      }
    }
    this.player = this.karts[PLAYER_SLOT];
    this.items = new ItemSystem(samples, def, this.karts, seed);
    this.items.onEvent = (e: ItemEvent, k) => {
      const rk = k as RaceKart;
      if (e === 'hit') this.emit('hit', rk);
      else if (e === 'incoming') this.emit('incoming', rk);
      else if (e === 'pickup') this.emit('itemget', rk);
      else if (e === 'use') this.emit('itemuse', rk);
      else this.emit('pad', rk);
    };
    this.hazards = def ? new HazardSystem(samples, def, this.karts, seed + 17, false) : null;
    if (this.hazards) {
      this.hazards.onEvent = (e, x, z, ki) => {
        if (e === 'hit') {
          if (ki >= 0) this.emit('hit', this.karts[ki]);
        } else if (this.onHazard) this.onHazard(e, x, z);
      };
    }
    this.placeGrid();
  }

  /** Apply the player's profile choices. Does not touch AI karts. */
  setPlayer(name: string, color: number, stats: KartStats): void {
    this.player.name = name;
    this.player.color = color;
    this.player.stats = stats;
  }

  get paused(): boolean {
    return this.clock.paused;
  }

  get wrongWay(): boolean {
    return this.wrongWayTimer >= WRONG_WAY_DELAY;
  }

  /** Lap the player is on, 1 based. */
  get playerLap(): number {
    return Math.min(this.totalLaps, Math.max(0, this.player.loc.laps) + 1);
  }

  get playerLapTime(): number {
    return this.player.finished ? 0 : this.clock.elapsed - this.player.lapStart;
  }

  /** Position every kart on the grid behind the line, three rows of two, player 4th. */
  placeGrid(): void {
    const t = this.samples;
    for (let slot = 0; slot < this.karts.length; slot++) {
      const k = this.karts[slot];
      const row = slot >> 1;
      const back = GRID_FIRST_ROW + row * GRID_ROW_GAP;
      const idx = (t.n - Math.round(back / t.spacing)) % t.n;
      const off = slot % 2 === 0 ? -GRID_LATERAL : GRID_LATERAL;
      const s = k.state;
      Object.assign(s, createKartState());
      s.x = t.px[idx] + t.rx[idx] * off;
      s.z = t.pz[idx] + t.rz[idx] * off;
      s.h = Math.atan2(t.fx[idx], t.fz[idx]);
      resetLocator(k.loc, idx);
      k.loc.laps = -1;
      locate(t, k.loc, s.x, s.z);
      k.progress = k.loc.progress;
      k.lapsMax = -1;
      k.lapStart = 0;
      k.bestLap = Infinity;
      k.finished = false;
      k.finishOrder = 0;
      k.finishTime = 0;
      k.stuck = 0;
      k.resets = 0;
      resetMind(k.mind);
      k.input.steer = 0;
      k.input.gas = k.input.brake = k.input.drift = false;
    }
    computeRanks(this.karts);
  }

  /** Move the kart to the middle of the road at its current sample, facing forward. */
  resetKart(k: RaceKart, protection: number): void {
    const t = this.samples;
    const i = k.loc.index;
    const s = k.state;
    s.x = t.px[i];
    s.z = t.pz[i];
    s.h = Math.atan2(t.fx[i], t.fz[i]);
    s.vx = s.vz = s.speed = s.steer = 0;
    s.boost = 0;
    s.drifting = 0;
    s.driftCharge = 0;
    s.driftLevel = 0;
    s.driftLock = false;
    s.spin = 0;
    s.spinAngle = 0;
    s.hop = 0;
    s.stall = 0;
    s.protection = protection;
    k.loc.offset = 0;
    k.stuck = 0;
  }

  /** Start a race from the menu or the results screen. */
  begin(laps: number, hazardsOn = false): void {
    this.totalLaps = laps;
    this.clock.reset();
    this.countdown = createCountdown();
    this.gridTimer = 0;
    this.finishTimer = 0;
    this.finishCount = 0;
    this.newRecord = false;
    this.wrongWayTimer = 0;
    this.resetHold = 0;
    this.results = [];
    this.items.reset();
    if (this.hazards) {
      this.hazards.enabled = hazardsOn;
      this.hazards.reset();
    }
    this.placeGrid();
    this.phase = 'grid';
  }

  toMenu(): void {
    this.clock.reset();
    this.placeGrid();
    this.phase = 'menu';
  }

  canPause(): boolean {
    return this.phase === 'grid' || this.phase === 'countdown' || this.phase === 'race' || this.phase === 'finish';
  }

  setPaused(p: boolean): void {
    if (p && !this.canPause()) return;
    this.clock.paused = p;
  }

  togglePause(): void {
    this.setPaused(!this.clock.paused);
  }

  private emit(e: RaceEvent, k: RaceKart): void {
    if (this.onEvent) this.onEvent(e, k);
  }

  /** Advance the race. `resetHeld` is true while the player holds the reset key. */
  update(dt: number, playerIn: KartInput, resetHeld: boolean, itemPressed = false): void {
    if (this.clock.paused) return;
    this.time += dt;
    switch (this.phase) {
      case 'grid':
        this.gridTimer += dt;
        if (this.gridTimer >= GRID_TIME) this.phase = 'countdown';
        break;
      case 'countdown':
        if (countdownStep(this.countdown, playerIn.gas, dt)) this.go(playerIn.gas);
        break;
      case 'race':
      case 'finish':
        this.simulate(dt, playerIn, resetHeld, itemPressed);
        break;
      default:
        break;
    }
  }

  private go(gasHeld: boolean): void {
    this.phase = 'race';
    this.clock.elapsed = 0;
    const outcome = startOutcome(this.countdown, gasHeld);
    if (outcome === 'rocket') {
      addBoost(this.player.state, ROCKET_BOOST);
      this.emit('rocket', this.player);
    } else if (outcome === 'stall') {
      this.player.state.stall = STALL_TIME;
      this.emit('stall', this.player);
    }
    this.emit('go', this.player);
  }

  private simulate(dt: number, playerIn: KartInput, resetHeld: boolean, itemPressed: boolean): void {
    this.clock.tick(dt);
    const t = this.samples;
    const p = this.player;

    // Player reset by holding the key
    if (this.phase === 'race' && resetHeld) {
      this.resetHold += dt;
      if (this.resetHold >= RESET_HOLD) {
        this.resetHold = 0;
        this.resetKart(p, RESET_PROTECTION);
        this.emit('reset', p);
      }
    } else this.resetHold = 0;

    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      const s = k.state;
      if (k.isPlayer && !k.finished && !this.playerAuto) {
        k.input.steer = playerIn.steer;
        k.input.gas = playerIn.gas;
        k.input.brake = playerIn.brake;
        k.input.drift = playerIn.drift;
      } else {
        const skill = k.finished ? FINISH_SKILL : k.isPlayer ? 0.95 : rubberSkill(k.skill, p.progress, k.progress);
        aiControl(t, s, k.loc, skill, k.finished ? 0 : k.lane, this.time, k.input, k.mind, this.karts, dt);
      }
      stepKart(s, k.input, isOffRoad(k.loc.offset), dt, k.stats);
      locate(t, k.loc, s.x, s.z);
      applyBarrier(t, k.loc, s);
      const f = k.loc.index;
      const along = ((s.x - t.px[f]) * t.fx[f] + (s.z - t.pz[f]) * t.fz[f]) / t.spacing;
      k.progress = k.loc.progress + Math.max(-0.5, Math.min(0.5, along));
      if (s.turboEvent > 0 && k.isPlayer) this.emit('turbo', k);

      if (k.loc.laps > k.lapsMax) this.onLap(k);

      if (!k.isPlayer || this.playerAuto) {
        k.stuck = Math.abs(s.speed) < STUCK_SPEED && !k.finished ? k.stuck + dt : 0;
        if (k.stuck >= STUCK_TIME) {
          this.resetKart(k, 0);
          k.resets++;
        }
      }
    }

    collideAll(this.karts);
    this.items.update(dt);
    if (this.hazards) this.hazards.update(dt);
    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      if (k.isPlayer && !k.finished && !this.playerAuto) {
        if (itemPressed) this.items.use(k);
      } else if (aiWantsItem(k.item.held, k.mind, k.state, this.karts, dt) && k.item.roulette <= 0) {
        this.items.use(k);
      }
    }

    // Wrong way for the player
    const pf = p.loc.index;
    const along = p.state.vx * t.fx[pf] + p.state.vz * t.fz[pf];
    this.wrongWayTimer = updateWrongWay(this.wrongWayTimer, along, dt);

    computeRanks(this.karts);

    if (this.phase === 'finish') {
      this.finishTimer += dt;
      let all = true;
      for (let i = 0; i < this.karts.length; i++) if (!this.karts[i].finished) all = false;
      if ((all && this.finishTimer >= RESULTS_MIN_DELAY) || this.finishTimer >= AI_FINISH_WAIT) this.finishRace();
    }
  }

  private onLap(k: RaceKart): void {
    k.lapsMax = k.loc.laps;
    const now = this.clock.elapsed;
    if (k.loc.laps >= 1) {
      const lapTime = now - k.lapStart;
      if (lapTime < k.bestLap) {
        k.bestLap = lapTime;
        if (k.isPlayer && lapTime < this.storedBest) {
          const hadPrevious = Number.isFinite(this.storedBest);
          this.storedBest = lapTime;
          this.newRecord = true;
          if (hadPrevious) this.emit('newbest', k);
        }
      }
      if (k.isPlayer) this.emit('lap', k);
    }
    k.lapStart = now;
    if (k.loc.laps >= this.totalLaps && !k.finished) {
      k.finished = true;
      k.finishOrder = ++this.finishCount;
      k.finishTime = now;
      if (k.isPlayer) {
        this.phase = 'finish';
        this.finishTimer = 0;
        this.emit('finish', k);
      }
    }
  }

  private finishRace(): void {
    computeRanks(this.karts);
    this.results = this.karts.slice().sort((a, b) => a.rank - b.rank);
    this.phase = 'results';
    this.emit('results', this.player);
  }
}
