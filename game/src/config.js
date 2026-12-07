// Derby Senja — the numbers every other file agrees on: the pitch, the teams, the
// clock and the feel of a kick. Change a number here and the whole game follows.
export const VIEW = { width: 1280, height: 720 };

// The pitch, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = {
  left: 150,
  top: 96,
  right: 1130,
  bottom: 624,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
};

export const GOAL = {
  mouth: 150, // height of the goal mouth, centred on the pitch's middle line
  depth: 30, // how far the net reaches past the goal line
};

export const MATCH_SECONDS = 120; // a full match lasts two minutes of play
export const STEP = 1 / 60; // fixed simulation step

export const BALL = {
  radius: 8,
  friction: 0.55, // velocity lost per second while rolling
  maxSpeed: 780,
  // A shot leaves the ground: gravity pulls the ball's height back down.
  gravity: 900,
};

export const PLAYER = {
  radius: 13,
  speed: 168, // jogging speed, pixels per second
  sprintSpeed: 238,
  accel: 1400, // how fast a player reaches their speed
  staminaMax: 100,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  staminaSprintMin: 12, // below this, sprinting stops until some stamina returns
};

export const TEAMS = [
  {
    id: 0,
    name: 'Senja FC',
    short: 'SEN',
    kit: '#e8492f', // sunset red-orange
    trim: '#ffd166',
    attackDir: 1, // attacks the right-hand goal
    home: 'Kampung Senja',
  },
  {
    id: 1,
    name: 'Ombak FC',
    short: 'OMB',
    kit: '#2f7fe8', // ocean blue
    trim: '#bfe3ff',
    attackDir: -1, // attacks the left-hand goal
    home: 'Pantai Ombak',
  },
];

// Where each shirt lines up at kick-off, as fractions of the pitch from the team's
// own goal line (x) and from the top touchline (y). 0 = goalkeeper, 1-2 = defenders,
// 3 = midfielder, 4 = striker.
export const FORMATION = [
  { x: 0.06, y: 0.5, role: 'GK' },
  { x: 0.24, y: 0.28, role: 'DF' },
  { x: 0.24, y: 0.72, role: 'DF' },
  { x: 0.48, y: 0.5, role: 'MF' },
  { x: 0.68, y: 0.5, role: 'FW' },
];

export const SHIRT_NUMBERS = [1, 4, 5, 8, 9];
