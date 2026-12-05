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

// Physics details not in the handling table
export const ACCEL_FADE_POWER = 3;
export const OVERSPEED_DECAY = 2.5;
export const DRIFT_HOP_TIME = 0.25;
export const DRIFT_INTO_STEER = 0.3;
export const WALL_LOSS_MIN_OUTWARD = 2;
export const SPIN_TURNS = 2;
export const KART_RADIUS = 1.4;

// Track layout
export const LOCATE_BEHIND = 10;
export const LOCATE_AHEAD = 30;
export const CURB_OUTER = 10.4;
export const WALL_POST_OFFSET = 16.5;
/** Scales the turn rate while drifting so the slide stays controllable. */
export const DRIFT_TURN_SCALE = 0.55;

// Camera (spec section 7)
export const CAM_DIST = 8.5;
export const CAM_DIST_SPEED = 1.5;
export const CAM_DIST_BOOST = 1.5;
export const CAM_UP = 3.6;
export const CAM_RATE = 6;
export const CAM_LOOK_AHEAD = 5;
export const CAM_DRIFT_VEL_BLEND = 0.6;
export const CAM_VEL_BLEND = 0.15;
export const CAM_FOV_BASE = 62;
export const CAM_FOV_SPEED = 10;
export const CAM_FOV_BOOST = 10;
export const CAM_FOV_RATE = 5;
export const CAM_SHAKE = 0.07;
export const CAM_MIN_Y = 0.9;
export const CAM_MIN_DIST = 5;
export const CAM_PULLBACK = 5;
export const CAM_MENU_DIST = 10;
export const CAM_MENU_SPEED = 0.45;

// Race flow (spec section 2)
export const KART_COUNT = 6;
export const PLAYER_SLOT = 3;
export const LAP_OPTIONS = [2, 3, 5] as const;
export const GRID_TIME = 0.8;
export const COUNTDOWN_TIME = 3;
export const ROCKET_WINDOW = 0.65;
export const ROCKET_BOOST = 1.1;
export const STALL_TIME = 0.6;
export const WRONG_WAY_DELAY = 1;
export const WRONG_WAY_MIN_SPEED = 2;
export const AI_FINISH_WAIT = 12;
export const RESULTS_MIN_DELAY = 2.5;
export const RESET_HOLD = 0.7;
export const RESET_PROTECTION = 1.5;
export const STUCK_SPEED = 3;
export const STUCK_TIME = 2;
export const GRID_FIRST_ROW = 6;
export const GRID_ROW_GAP = 8;
export const GRID_LATERAL = 3.2;
export const FINISH_SKILL = 0.85;

// AI drivers (spec section 5)
export const AI_LOOK_BASE = 6;
export const AI_LOOK_SPEED = 0.35;
export const AI_CORNER_WINDOW = 18;
export const AI_MIN_TARGET_SPEED = 17;
export const AI_CORNER_GAIN = 8;
export const AI_CORNER_FREE_TURN = 0.04;
export const AI_BRAKE_OVER = 6;
export const AI_LANE_LIMIT = 6;
export const AI_WEAVE = 2;
export const AI_OVERTAKE_AHEAD = 14;
export const AI_OVERTAKE_SIDE = 3;
export const AI_OVERTAKE_SHIFT = 4;
export const AI_SHIFT_RATE = 3;
export const AI_STEER_GAIN = 2.2;
export const RUBBER_RANGE = 0.07;
export const RUBBER_WINDOW = 120;
export const RUBBER_SKILL_CAP = 1.04;
export const AI_ITEM_DELAY_MIN = 1.5;
export const AI_ITEM_DELAY_MAX = 4;
export const AI_ITEM_FORCE_AFTER = 10;
export const AI_SHELL_RANGE = 80;
export const AI_SHELL_SIDE = 14;
export const AI_OIL_RANGE = 30;
export const AI_OIL_SIDE = 8;

// Items, boxes and pads (spec section 6)
export const ITEM_ROULETTE_TIME = 1.2;
export const ITEM_BOX_RESPAWN = 4;
export const ITEM_BOX_RADIUS = 2.6;
export const TURBO_BOOST = 1.6;
export const SHELL_SPEED = 58;
export const SHELL_HOMING_RANGE = 60;
export const SHELL_HIT_RADIUS = 2;
export const SHELL_LIFE = 7;
export const SHELL_SELF_IMMUNITY = 0.15;
export const SHELL_SPIN = 1.1;
export const SHELL_TURN_RATE = 5;
export const SHELL_MAX = 8;
export const OIL_BEHIND = 3;
export const OIL_RADIUS = 2.4;
export const OIL_LIFE = 20;
export const OIL_SPIN = 0.9;
export const OIL_OWNER_ARM = 0.5;
export const OIL_MAX = 12;
export const ODDS_FIRST = { turbo: 0.4, shell: 0.1, oil: 0.5 } as const;
export const ODDS_OTHER = { turbo: 0.4, shell: 0.5, oil: 0.1 } as const;
export const PAD_RADIUS = 4.4;
export const PAD_BOOST = 1.2;
export const PAD_COOLDOWN = 0.5;

// Kart to kart contact
export const KART_CLOSING_MIN = 0.5;
export const KART_RESTITUTION = 0.2;

// Player kart stats (profile and story). Multipliers on the handling numbers above.
// The starter kart is all 1, so its handling equals the base numbers. AI karts always use the starter stats.
export interface KartStats {
  topSpeed: number;
  accel: number;
  turn: number;
  grip: number;
}
export const DEFAULT_KART_STATS: KartStats = Object.freeze({ topSpeed: 1, accel: 1, turn: 1, grip: 1 });
export const KART_STATS = {
  wisp: DEFAULT_KART_STATS,
  gloam: Object.freeze({ topSpeed: 1, accel: 1.08, turn: 1.04, grip: 1 }),
  lantern: Object.freeze({ topSpeed: 1.02, accel: 1, turn: 1.06, grip: 1.05 }),
  banshee: Object.freeze({ topSpeed: 1.04, accel: 1.06, turn: 1.04, grip: 1 }),
  phantom: Object.freeze({ topSpeed: 1.06, accel: 1.08, turn: 1.06, grip: 1.05 }),
} as const satisfies Record<string, KartStats>;

// Profile
export const NAME_MAX = 12;
export const NAME_DEFAULT = 'Racer';
/** Points for finishing 1st to 6th. */
export const RACE_POINTS = [10, 7, 5, 3, 2, 1] as const;

// Hazards (ghosts that throw, pumpkins that fly into the road). Spooky tracks only.
/** No hazard acts before this many race seconds. */
export const HAZARD_START_DELAY = 15;
/** No hazard spawns or lands within this many samples of the start line. */
export const HAZARD_START_CLEAR_SAMPLES = 30;
/** At most one pumpkin and one projectile active within this many samples of each other. */
export const HAZARD_NEAR_SAMPLES = 40;
export const HAZARD_GHOST_COUNT = 4;
export const HAZARD_GHOST_ORBIT_RADIUS = 6;
/** Radians per second. */
export const HAZARD_GHOST_ORBIT_SPEED = 1.3;
/** Orbit centre distance from the road centreline (just outside the curb, inside the wall line). */
export const HAZARD_GHOST_SIDE = 14;
export const HAZARD_GHOST_HEIGHT = 3.5;
export const HAZARD_GHOST_THROW_MIN = 6;
export const HAZARD_GHOST_THROW_MAX = 10;
/** A ghost only throws at karts within this distance ahead of it. */
export const HAZARD_GHOST_RANGE = 70;
export const HAZARD_PROJECTILE_MAX = 4;
export const HAZARD_PROJECTILE_SPEED = 34;
export const HAZARD_PROJECTILE_LIFE = 2.6;
export const HAZARD_PROJECTILE_RADIUS = 2.2;
export const HAZARD_PUMPKIN_MAX = 3;
export const HAZARD_PUMPKIN_SITES = 10;
export const HAZARD_PUMPKIN_RADIUS = 2.4;
/** Distance beside the centreline where a pumpkin launches. */
export const HAZARD_PUMPKIN_LAUNCH_SIDE = 15;
/** Furthest lateral landing offset from the centreline. */
export const HAZARD_PUMPKIN_LAND_MAX = 6;
export const HAZARD_PUMPKIN_FLIGHT = 1.4;
export const HAZARD_PUMPKIN_ARC = 7;
/** Seconds a pumpkin lies on the road before it rolls away and vanishes. */
export const HAZARD_PUMPKIN_LIFE = 3.5;
/** Outward roll speed after landing. */
export const HAZARD_PUMPKIN_ROLL = 2.5;
export const HAZARD_PUMPKIN_PERIOD_MIN = 5;
export const HAZARD_PUMPKIN_PERIOD_MAX = 9;
/** A pumpkin is aimed this many samples ahead of a chosen kart (min, max). */
export const HAZARD_PUMPKIN_AHEAD_MIN = 12;
export const HAZARD_PUMPKIN_AHEAD_MAX = 40;
/** Spin-out length for a hazard hit. */
export const HAZARD_SPIN = 1.0;
/** The same hazard cannot hit the same kart again within this many seconds. */
export const HAZARD_REPEAT_LOCK = 8;
