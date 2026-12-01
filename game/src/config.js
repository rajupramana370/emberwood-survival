// Emberwood — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (dawn to dawn) in seconds of play. */
export const DAY_SECONDS = 75;

/** Survive this many days: dawn of this day is the win. */
export const DAYS_TO_WIN = 3;

export const PLAYER = {
  width: 34,
  height: 58,
  speed: 300,
  jumpSpeed: 640,
  gravity: 1700,
  /** Reach, in pixels, for chopping, mining, picking and swinging the axe. */
  reach: 96,
  swingSeconds: 0.35,
  axeDamage: 34,
  invulnerable: 1.2,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  /** Seconds for hunger to fall from full to empty while walking around. */
  hungerSeconds: 170,
  /** Health lost per second while starving. */
  starvePerSecond: 2.5,
  /** Health regained per second while well fed. */
  regenPerSecond: 1.2,
  /** Hunger above this counts as well fed. */
  fedAbove: 60,
  /** Hunger and health an eaten berry restores. */
  berryHunger: 28,
  berryHealth: 4,
};

/** What a campfire costs, and how far its light keeps the wolves off. */
export const CAMPFIRE = { wood: 5, stone: 3, lightRadius: 180, max: 3 };

/** What one finished resource gives, and how many swings it takes. */
export const TREE = { count: 5, hits: 3, wood: 4 };
export const ROCK = { count: 4, hits: 3, stone: 3 };
export const BUSH = { count: 4, hits: 1, berries: 3, regrowSeconds: 25 };

export const WOLF = {
  width: 56,
  height: 30,
  speed: 165,
  speedPerDay: 12,
  health: 100,
  biteDamage: 12,
  biteCooldown: 1.2,
  /** Wolves gather at this many, plus one per day survived. */
  basePack: 1,
};

/** Points: a day survived, a resource gathered, a wolf driven off, a fire built. */
export const SCORE = { day: 100, gather: 2, wolf: 25, campfire: 10 };

export const PALETTE = {
  backdrop: '#0b0e14',
  skyDay: '#7ec8e3',
  skyDusk: '#e8906b',
  skyNight: '#0d1526',
  sun: '#ffd76a',
  moon: '#e8ecf4',
  hillFar: '#5d7a52',
  hillNear: '#47603f',
  ground: '#4a3823',
  grass: '#5f8a44',
  grassDry: '#8a7a44',
  trunk: '#5a3d24',
  leaf: '#3f7a34',
  leafDark: '#2f5c28',
  rock: '#8d9299',
  rockDark: '#6e737a',
  berry: '#c94f6d',
  fireCore: '#ffd76a',
  fireMid: '#ff8c42',
  fireEdge: '#e5533d',
  player: '#e8b04b',
  playerDark: '#7a5a2e',
  wolf: '#3a3f4a',
  wolfEye: '#ff5a4e',
  panel: '#1d2432',
  text: '#f2f0e6',
  muted: '#aab3c0',
  health: '#e5534b',
  hunger: '#f2a541',
  barBack: '#232a38',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';
