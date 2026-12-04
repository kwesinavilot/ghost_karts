// All handling and tuning numbers live here (spec section 3). Units: metres, seconds, radians.
export const TOP_SPEED = 30;
export const ACCEL = 26;
export const BRAKE = 40;
export const REVERSE_MAX = 8;
export const COAST_DRAG = 0.35;
export const TURN_RATE = 1.9;
export const TURN_SPEED_MIN = 1;
export const TURN_SPEED_FULL = 8;
export const TURN_TOP_SPEED_REDUCTION = 0.3;
export const STEER_SMOOTHING = 10;
export const GRIP_ROAD = 9;
export const GRIP_GRASS = 5;
export const GRIP_DRIFT = 1.6;
export const OFFROAD_TOP_SPEED_MULT = 0.5;
export const OFFROAD_EXTRA_DRAG = 1.2;
export const ROAD_HALF_WIDTH = 9;
export const CURB_WIDTH = 10.4;
export const WALL_DISTANCE = 16;
export const WALL_SPEED_LOSS = 0.25;
export const BOOST_SPEED_MULT = 1.38;
export const BOOST_ACCEL_MULT = 2.2;
export const KMH_PER_UNIT = 4;

export const DRIFT_MIN_SPEED = 14;
export const DRIFT_END_SPEED = 8;
export const DRIFT_STEER_THRESHOLD = 0.3;
export const DRIFT_DIR_TURN = 0.85;
export const DRIFT_STEER_TURN = 0.65;
export const DRIFT_CHARGE_RATE = 1;
export const DRIFT_CHARGE_RATE_INTO = 1.4;
export const DRIFT_LEVELS = [
  { charge: 0.8, boost: 0.7 },
  { charge: 1.7, boost: 1.2 },
  { charge: 2.6, boost: 1.8 },
] as const;

export const SPIN_MIN = 0.9;
export const SPIN_MAX = 1.1;
export const SPIN_SPEED_FACTOR = 0.35;
export const SPIN_PROTECTION = 1.4;
export const KART_COLLISION_SPEED_LOSS = 0.05;

export const TRACK_SAMPLES = 480;

// Loop and renderer
export const MAX_DELTA = 1 / 30;
export const PIXEL_RATIO_CAP_DESKTOP = 2;
export const PIXEL_RATIO_CAP_TOUCH = 1.5;
