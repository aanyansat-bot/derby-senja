// Derby Senja — pitch, teams and timing constants.
// One job: every number the rest of the game agrees on lives here.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands; the crowd lives in the margin around it.
export const PITCH = { x: 150, y: 100, width: 980, height: 520 };
export const PITCH_CENTER = {
  x: PITCH.x + PITCH.width / 2,
  y: PITCH.y + PITCH.height / 2,
};

// Goals sit on the left and right lines; the ball may cross the line only
// inside the mouth and below the bar, otherwise the street-derby walls bounce it.
export const GOAL = { mouth: 150, depth: 36, bar: 30 };

export const MATCH_SECONDS = 120; // a two-minute match reads as a 90-minute derby
export const MATCH_MINUTES = 90;
export const STEP = 1 / 60;

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 7;

export const WALK_SPEED = 168;
export const SPRINT_SPEED = 238;
export const KEEPER_DIVE_SPEED = 200;

export const STAMINA_MAX = 100;
export const STAMINA_DRAIN = 34; // per second while sprinting
export const STAMINA_REGEN = 20; // per second while not sprinting
export const STAMINA_MIN_SPRINT = 15; // no sprint below this

export const SHOT_SPEED = 700;
export const PASS_SPEED = 390;
export const SHOOT_RANGE = 340; // carriers shoot only inside this distance to goal
export const SHOOT_LOCKOUT = 2.5; // seconds after a kick-off: nobody may shoot
export const STEAL_TIME = 0.45; // seconds glued to the carrier to win the ball
export const TRAP_SPEED = 300; // a ball slower than this can be trapped
export const TRAP_RADIUS = 22;
export const BALL_FRICTION = 0.7; // exponential damping per second on the grass
export const BALL_GRAVITY = 900; // ball height falls back to the grass

// Senja FC defends the left goal and attacks right; Ombak FC the opposite.
export const TEAMS = [
  {
    key: 'SEN',
    name: 'Senja FC',
    short: 'SEN',
    shirt: '#ff5a2a',
    trim: '#ffd23f',
    shorts: '#7a1f0d',
    keeperShirt: '#ffd23f',
    attack: 1,
  },
  {
    key: 'OMB',
    name: 'Ombak FC',
    short: 'OMB',
    shirt: '#1e90e8',
    trim: '#8fe3ff',
    shorts: '#0b3d66',
    keeperShirt: '#e84393',
    attack: -1,
  },
];

// Original Derby Senja squads. Numbers 1-5 on each side.
export const SQUADS = [
  [
    { role: 'GK', name: 'Raka', number: 1 },
    { role: 'DF', name: 'Bimo', number: 2 },
    { role: 'DF', name: 'Seno', number: 3 },
    { role: 'MF', name: 'Dimas', number: 4 },
    { role: 'FW', name: 'Arka', number: 5 },
  ],
  [
    { role: 'GK', name: 'Nara', number: 1 },
    { role: 'DF', name: 'Bayu', number: 6 },
    { role: 'DF', name: 'Tegar', number: 7 },
    { role: 'MF', name: 'Rian', number: 8 },
    { role: 'FW', name: 'Fajar', number: 9 },
  ],
];

// Formation spots as fractions of the pitch, from the team's own goal.
// The away side mirrors these (x -> 1 - x).
export const FORMATION = [
  { x: 0.05, y: 0.5 }, // GK
  { x: 0.3, y: 0.28 }, // DF
  { x: 0.3, y: 0.72 }, // DF
  { x: 0.52, y: 0.5 }, // MF
  { x: 0.7, y: 0.5 }, // FW
];

export const CROWD_COLORS = [
  '#ffd23f', '#ff5a2a', '#ffffff', '#8fe3ff', '#1e90e8',
  '#ff8fb3', '#7CFC98', '#ffb020', '#e8e8e8', '#c9a7ff',
];
