// Pure kart handling model. No Three.js types so it runs in Node tests.
import {
  DEFAULT_KART_STATS,
  type KartStats,
  ACCEL,
  ACCEL_FADE_POWER,
  BOOST_ACCEL_MULT,
  BOOST_SPEED_MULT,
  BRAKE,
  COAST_DRAG,
  DRIFT_CHARGE_RATE,
  DRIFT_CHARGE_RATE_INTO,
  DRIFT_DIR_TURN,
  DRIFT_END_SPEED,
  DRIFT_HOP_TIME,
  DRIFT_INTO_STEER,
  DRIFT_LEVELS,
  DRIFT_MIN_SPEED,
  DRIFT_STEER_THRESHOLD,
  DRIFT_TURN_SCALE,
  DRIFT_STEER_TURN,
  GRIP_DRIFT,
  GRIP_GRASS,
  GRIP_ROAD,
  OFFROAD_EXTRA_DRAG,
  OFFROAD_TOP_SPEED_MULT,
  OVERSPEED_DECAY,
  REVERSE_MAX,
  SPIN_MAX,
  SPIN_MIN,
  SPIN_PROTECTION,
  SPIN_SPEED_FACTOR,
  SPIN_TURNS,
  STEER_SMOOTHING,
  TOP_SPEED,
  TURN_RATE,
  TURN_SPEED_FULL,
  TURN_SPEED_MIN,
  TURN_TOP_SPEED_REDUCTION,
} from '../constants';

export interface KartState {
  x: number;
  z: number;
  /** Heading. Forward is (sin h, cos h). */
  h: number;
  vx: number;
  vz: number;
  /** Smoothed steering, positive = left. */
  steer: number;
  /** Forward speed in u/s (read only output of step). */
  speed: number;
  boost: number;
  /** 0 none, 1 drifting. */
  drifting: number;
  driftDir: number;
  driftCharge: number;
  /** 0 to 3, level reached so far while drifting. */
  driftLevel: number;
  /** Set when a drift ended with a boost in the last step (1 to 3), else 0. */
  turboEvent: number;
  /** True after a drift ended with the button still held, until it is released. */
  driftLock: boolean;
  hop: number;
  spin: number;
  spinDuration: number;
  /** Visual spin angle added to heading. */
  spinAngle: number;
  protection: number;
  offRoad: boolean;
  /** Seconds the engine is stalled (early countdown press). */
  stall: number;
}

export interface KartInput {
  /** -1..1, positive = left. */
  steer: number;
  gas: boolean;
  brake: boolean;
  drift: boolean;
}

export function createKartState(): KartState {
  return {
    x: 0, z: 0, h: 0, vx: 0, vz: 0, steer: 0, speed: 0, boost: 0,
    drifting: 0, driftDir: 0, driftCharge: 0, driftLevel: 0, turboEvent: 0, driftLock: false, hop: 0,
    spin: 0, spinDuration: 1, spinAngle: 0, protection: 0, offRoad: false, stall: 0,
  };
}

export function createInput(): KartInput {
  return { steer: 0, gas: false, brake: false, drift: false };
}

export function topSpeed(s: KartState, stats: KartStats = DEFAULT_KART_STATS): number {
  return TOP_SPEED * stats.topSpeed * (s.offRoad ? OFFROAD_TOP_SPEED_MULT : 1) * (s.boost > 0 ? BOOST_SPEED_MULT : 1);
}

export function isProtected(s: KartState): boolean {
  return s.spin > 0 || s.protection > 0;
}

export function addBoost(s: KartState, seconds: number): void {
  if (seconds > s.boost) s.boost = seconds;
}

/** Start a spin-out. Ignored while protected unless force is set. */
export function spinOut(s: KartState, duration: number = SPIN_MIN + (SPIN_MAX - SPIN_MIN) * 0.5, force = false): boolean {
  if (!force && isProtected(s)) return false;
  s.spin = duration;
  s.spinDuration = duration;
  s.spinAngle = 0;
  s.vx *= SPIN_SPEED_FACTOR;
  s.vz *= SPIN_SPEED_FACTOR;
  s.drifting = 0;
  s.driftCharge = 0;
  s.driftLevel = 0;
  s.boost = 0;
  return true;
}

function levelFor(charge: number): number {
  let l = 0;
  for (let i = 0; i < DRIFT_LEVELS.length; i++) if (charge >= DRIFT_LEVELS[i].charge) l = i + 1;
  return l;
}

function endDrift(s: KartState, grant: boolean): void {
  if (grant && s.driftLevel > 0) {
    addBoost(s, DRIFT_LEVELS[s.driftLevel - 1].boost);
    s.turboEvent = s.driftLevel;
  }
  s.drifting = 0;
  s.driftCharge = 0;
  s.driftLevel = 0;
}

/** Advance one kart by dt seconds. `offRoad` is true when on grass (beyond the curb). */
export function step(s: KartState, input: KartInput, offRoad: boolean, dt: number, stats: KartStats = DEFAULT_KART_STATS): void {
  s.turboEvent = 0;
  s.offRoad = offRoad;
  const sinH = Math.sin(s.h);
  const cosH = Math.cos(s.h);
  // right = (-cos h, sin h)
  let vf = s.vx * sinH + s.vz * cosH;
  let vs = -s.vx * cosH + s.vz * sinH;

  const spinning = s.spin > 0;
  let steerIn = spinning ? 0 : input.steer;
  let gas = !spinning && input.gas;
  const brake = !spinning && input.brake;
  const driftHeld = !spinning && input.drift;
  if (s.stall > 0) {
    s.stall = Math.max(0, s.stall - dt);
    gas = false;
  }
  if (!driftHeld) s.driftLock = false;
  if (s.boost > 0) gas = s.stall > 0 ? false : true;

  s.steer += (steerIn - s.steer) * Math.min(1, STEER_SMOOTHING * dt);
  steerIn = s.steer;

  // Drift start and end
  if (s.drifting === 0) {
    if (driftHeld && !s.driftLock && vf > DRIFT_MIN_SPEED && Math.abs(input.steer) > DRIFT_STEER_THRESHOLD) {
      s.drifting = 1;
      s.driftDir = input.steer > 0 ? 1 : -1;
      s.driftCharge = 0;
      s.driftLevel = 0;
      s.hop = DRIFT_HOP_TIME;
    }
  } else if (!driftHeld || Math.hypot(s.vx, s.vz) < DRIFT_END_SPEED) {
    if (driftHeld) s.driftLock = true;
    endDrift(s, !spinning);
  }
  if (s.hop > 0) s.hop = Math.max(0, s.hop - dt);

  // Forward speed: gas, brake, drag
  const top = topSpeed(s, stats);
  if (brake) {
    vf -= BRAKE * dt;
    if (vf < -REVERSE_MAX) vf = -REVERSE_MAX;
  } else if (gas) {
    if (vf < top) {
      const f = Math.max(0, 1 - Math.pow(Math.max(0, vf) / top, ACCEL_FADE_POWER));
      vf = Math.min(top, vf + ACCEL * stats.accel * (s.boost > 0 ? BOOST_ACCEL_MULT : 1) * f * dt);
    }
  } else {
    vf -= vf * COAST_DRAG * dt;
  }
  if (vf > top) vf += (top - vf) * Math.min(1, OVERSPEED_DECAY * dt);
  if (offRoad) vf -= vf * OFFROAD_EXTRA_DRAG * dt;

  // Sideways grip
  const grip = s.drifting ? GRIP_DRIFT : (offRoad ? GRIP_GRASS : GRIP_ROAD) * stats.grip;
  vs *= Math.exp(-grip * dt);

  // Rebuild velocity with the old heading, then turn
  s.vx = sinH * vf - cosH * vs;
  s.vz = cosH * vf + sinH * vs;
  s.speed = vf;

  const speedScale = Math.min(1, Math.max(0, (Math.abs(vf) - TURN_SPEED_MIN) / (TURN_SPEED_FULL - TURN_SPEED_MIN)));
  const topReduce = 1 - TURN_TOP_SPEED_REDUCTION * Math.min(1, Math.abs(vf) / TOP_SPEED);
  let turnAmount = steerIn;
  if (s.drifting) {
    turnAmount = DRIFT_DIR_TURN * s.driftDir + DRIFT_STEER_TURN * steerIn;
    if (turnAmount * s.driftDir < 0) turnAmount = 0;
    turnAmount *= DRIFT_TURN_SCALE;
    const into = steerIn * s.driftDir > DRIFT_INTO_STEER;
    s.driftCharge += (into ? DRIFT_CHARGE_RATE_INTO : DRIFT_CHARGE_RATE) * dt;
    s.driftLevel = levelFor(s.driftCharge);
  } else if (vf < 0) {
    turnAmount = -turnAmount;
  }
  s.h += turnAmount * TURN_RATE * speedScale * topReduce * stats.turn * dt;

  s.x += s.vx * dt;
  s.z += s.vz * dt;

  if (s.boost > 0) s.boost = Math.max(0, s.boost - dt);
  if (spinning) {
    s.spin = Math.max(0, s.spin - dt);
    s.spinAngle = Math.PI * 2 * SPIN_TURNS * (1 - s.spin / s.spinDuration);
    if (s.spin === 0) {
      s.spinAngle = 0;
      s.protection = SPIN_PROTECTION;
    }
  } else if (s.protection > 0) {
    s.protection = Math.max(0, s.protection - dt);
  }
}
