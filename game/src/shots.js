// Derby Senja — deterministic screenshot scenes for ?shot=.
// One job: fast-forward a seeded world to the exact moment a screenshot
// needs, then hand it back for one render. The autopilot plays both sides,
// so every scene shows real football from the game's own code.

import { STEP, PITCH_CENTER } from './config.js';
import { autopilot, createWorld, startMatch, stepWorld } from './world.js';

// Run the world headlessly at fixed steps. The autopilot drives the
// controlled shirt; the AI drives the rest.
function fastForward(world, seconds, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const controlled = world.players[world.controlled];
    const input = world.phase === 'play' ? autopilot(world, controlled) : null;
    stepWorld(world, input, STEP);
    if (stopWhen && stopWhen(world)) return true;
  }
  return false;
}

// Title after five seconds idle: the crowd has settled into its bounce.
export function sceneStart(seed) {
  const world = createWorld(seed);
  fastForward(world, 5);
  return world;
}

// Open mid-match play: never frozen on a goal banner, and never a kick-off
// scrum either — wait for a real open moment, the ball owned and carried
// away from the centre, so the teams read spread across the pitch.
export function scenePlay(seed) {
  const world = createWorld(seed);
  startMatch(world);
  const open = (w) => w.phase === 'play' && w.shootLockout <= 0 && w.ball.owner
    && Math.abs(w.ball.x - PITCH_CENTER.x) > 140 && w.clock < 95; // mid-match, not kick-off
  if (!fastForward(world, 110, open)) {
    fastForward(world, 5, (w) => w.phase === 'play' && w.shootLockout <= 0);
  }
  return world;
}

// Frozen on the GOAL! banner, mid-celebration: run matches until one team
// scores, then hold the banner halfway through its three seconds.
export function sceneGoal(seed) {
  let attempt = seed;
  for (;;) {
    const world = createWorld(attempt);
    startMatch(world);
    const scored = fastForward(world, 125, (w) => w.phase === 'goal');
    if (scored) {
      world.phaseT = 1.5;
      return world;
    }
    attempt += 1; // a goalless derby: try the next seed, still deterministic
  }
}

// The full-time screen: play the whole match out. The budget is generous
// on purpose: each goal's three-second celebration runs on top of the
// two-minute clock, so a high-scoring derby outlasts 130 seconds.
export function sceneEnd(seed) {
  const world = createWorld(seed);
  startMatch(world);
  fastForward(world, 220, (w) => w.phase === 'end');
  return world;
}

export function sceneFor(name, seed) {
  switch (name) {
    case 'start': return sceneStart(seed);
    case 'play': return scenePlay(seed);
    case 'goal': return sceneGoal(seed);
    case 'end': return sceneEnd(seed);
    default: return sceneStart(seed);
  }
}
