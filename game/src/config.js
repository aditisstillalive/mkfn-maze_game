// Every tunable number of Lanternwick in one place: the screen layout, the lantern's oil and light,
// the three tools, and FLOORS, the six-floor descent that makes each maze harder for a stated reason.

/** Logical canvas size; the page letterboxes this onto any window. */
export const SCREEN = { width: 1280, height: 800 };
/** The maze view on the left and the ledger panel on the right. */
export const VIEW = { x: 0, y: 0, width: 936, height: 800 };
export const PANEL = { x: 936, y: 0, width: 344, height: 800 };
/** Pixels per maze tile in the maze view. */
export const TILE = 40;
/** Height of a wall's front face, drawn below its top so the walls read as raised blocks. */
export const WALL_LIP = 12.5;

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;
/** Seconds to slide one tile: short, so a key press answers at once. */
export const MOVE_TIME = 0.095;
/** Seconds a bump into a wall shakes the lantern. */
export const BUMP_TIME = 0.16;

/** Tile kinds in a level grid. */
export const FLOOR = 0;
export const WALL = 1;
export const BEDROCK = 2;

export const LANTERN = {
  /** Light radius in tiles at an empty and at a full reservoir. */
  minRadius: 2.2,
  maxRadius: 8,
  /** Oil a step burns. */
  stepCost: 1,
  /** Oil a flask pours back. */
  flaskOil: 30,
  /** Seconds lost, and the share of oil you wake with, when the lantern gutters out. */
  snuffPenalty: 12,
  snuffRefill: 0.6,
  /** Seconds the guttering animation holds before you wake at the floor's start. */
  snuffHold: 1.4,
};

export const TOOLS = {
  ember: { key: 'Q', label: 'Ember', blurb: 'burn a wall' },
  flare: { key: 'F', label: 'Flare', blurb: 'map the area', radius: 9, seconds: 2.6 },
  wisp: { key: 'E', label: 'Wisp', blurb: 'trace the way', length: 14, speed: 16 },
};

export const GLOAM = {
  /** Seconds between a gloam's moves; the hunters on deep floors move faster. */
  stepTime: 0.42,
  /** Tiles within which a hunting gloam turns toward the lantern. */
  senseRange: 7,
  /** Seconds a gloam keeps away after it drinks or is scattered by a flare. */
  restTime: 4,
};

/**
 * The descent. cols x rows are maze cells (each floor is 2*cols+1 by 2*rows+1 tiles). braid is the
 * share of dead ends knocked through into loops; draft is how hard the flame leans toward the exit
 * (0: still air); oil is the reservoir as a multiple of the shortest route; flasks, tools and
 * gloams are counts; hunt makes gloams steer toward the light; twist is what is new on the floor.
 */
export const FLOORS = [
  { name: 'The Wick Cellar', cols: 9, rows: 7, braid: 0.05, draft: 1, oil: 2.6, flasks: 3, ember: 1, flare: 1, wisp: 1, gloams: 0, drain: 0, hunt: false, twist: 'Follow the draft' },
  { name: 'Tallow Stacks', cols: 12, rows: 9, braid: 0.1, draft: 0.8, oil: 2.1, flasks: 4, ember: 2, flare: 1, wisp: 1, gloams: 0, drain: 0, hunt: false, twist: 'Oil runs thin' },
  { name: 'Sooty Galleries', cols: 15, rows: 10, braid: 0.14, draft: 0.6, oil: 1.9, flasks: 5, ember: 2, flare: 1, wisp: 2, gloams: 2, drain: 18, hunt: false, twist: 'Gloams drink oil' },
  { name: 'Cistern of Hush', cols: 18, rows: 12, braid: 0.18, draft: 0.4, oil: 1.75, flasks: 6, ember: 2, flare: 2, wisp: 2, gloams: 3, drain: 20, hunt: false, twist: 'Loops mislead' },
  { name: 'Ashen Orrery', cols: 21, rows: 14, braid: 0.22, draft: 0.2, oil: 1.7, flasks: 6, ember: 3, flare: 2, wisp: 2, gloams: 4, drain: 22, hunt: true, twist: 'Gloams hunt' },
  { name: 'The Last Wick', cols: 24, rows: 16, braid: 0.25, draft: 0, oil: 1.65, flasks: 7, ember: 3, flare: 2, wisp: 3, gloams: 6, drain: 24, hunt: true, twist: 'Still air' },
];

/** Stars: the floor cleared, steps within par, time within par. Par time is par steps at this pace plus slack. */
/** A cleared floor's stars pop in one at a time, each with its note: first at STAR_POP s, then every STAR_GAP s. */
export const STAR_POP = 0.35;
export const STAR_GAP = 0.2;

export const PAR = { stepFactor: 1.3, secondsPerStep: 0.24, slack: 6 };

export const PALETTE = {
  void: '#05040a',
  floor: '#3a3340',
  wallTop: '#6d6070',
  wallFace: '#2c2430',
  flame: '#ffb347',
  flameCore: '#fff2c4',
  exit: '#5ff2d0',
  gloam: '#b58cff',
  ember: '#ff6a2a',
  wisp: '#9fe8ff',
  ink: '#3b2414',
  parchment: '#e8d6b0',
  text: '#f4ead8',
  dim: '#9a8f9e',
  gold: '#ffd166',
};

export const BEST_KEY = 'lanternwick.best.v1';
