// Pocket Soccer — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Match length in seconds of play. */
export const MATCH_SECONDS = 120;

/** The pitch rectangle and the goals at each end. */
export const PITCH = { x: 64, y: 92, w: 1152, h: 528 };
export const GOAL = { mouth: 150, depth: 26 };

export const BALL = {
  radius: 8,
  /** Speed loss per second while rolling free. */
  friction: 0.55,
  /** How fast a kicked ball leaves the foot at full power. */
  maxKick: 980,
  minKick: 320,
  /** How fast a pass travels. */
  passSpeed: 620,
  /** Below this speed a nearby player can trap the ball. */
  trapSpeed: 420,
};

export const PLAYER = {
  radius: 14,
  /** Top speed of an outfield player, px/s. */
  speed: 235,
  sprintSpeed: 330,
  gkSpeed: 205,
  accel: 2100,
  /** Seconds of sprint before the legs give out; refills while not sprinting. */
  staminaMax: 2.6,
  staminaDrain: 1,
  staminaRegen: 0.55,
  /** Distance at which a player traps a loose ball. */
  trapRadius: 26,
  /** Distance at which a defender can poke the ball loose (must beat the 26px
   *  separation the players keep from each other, or it can never trigger). */
  tackleRadius: 30,
  tackleCooldown: 1.2,
  kickCooldown: 0.25,
};

export const AI = {
  /** How often each player rethinks its plan, in seconds. */
  thinkEvery: 0.12,
  /** Shoot when this close to the goal (px), scaled by angle. */
  shootRange: 270,
  /** Pass when a marker is this close to the carrier. */
  pressRadius: 60,
  /** Goalkeeper rushes out when the ball is this close and slow. */
  gkRushRadius: 110,
};

export const PHASE = {
  kickoff: 1.4,
  goal: 3.0,
};

export const PALETTE = {
  surround: '#0d2b16',
  stripeA: '#2f9e4f',
  stripeB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  hud: '#0b1f11',
  hudText: '#f4f7f2',
  muted: '#9fb3a4',
  blue: '#2f7fe0',
  blueDark: '#1d5cb0',
  red: '#e04a3a',
  redDark: '#b03024',
  gkBlue: '#f2c230',
  gkRed: '#f2c230',
  ball: '#f8f8f8',
  banner: '#ffd94d',
  text: '#f4f7f2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'pocket-soccer.best';
