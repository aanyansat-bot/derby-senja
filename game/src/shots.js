// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the
// same autopilot a scripted playthrough uses, so the frame is what a short
// match really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_GOAL, EVENT_OVER, autopilotInput } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 34;
const GOAL_LIMIT_SECONDS = 150;
const SAMPLE = STEP;

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it and the frozen clock time the
 * crowd animation uses, so the screenshot is identical every run.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let t = 0; t < START_SECONDS; t += SAMPLE) world.step(SAMPLE, null, false);
    return { screen: SCREEN_TITLE, now: 5 };
  }
  world.startMatch();
  if (name === 'play') {
    // Mid-match open play: keep simulating past the 34 s mark until the game
    // is in open play, never frozen on a goal celebration.
    let elapsed = 0;
    for (; elapsed < 90; elapsed += SAMPLE) {
      world.step(SAMPLE, autopilotInput(world, 0), false);
      if (elapsed >= PLAY_SECONDS && world.state.phase === 'play') break;
    }
    return { screen: SCREEN_PLAY, now: 34 };
  }
  if (name === 'goal') {
    // Play until somebody scores, then freeze on the celebration banner.
    for (let t = 0; t < GOAL_LIMIT_SECONDS; t += SAMPLE) {
      const events = world.step(SAMPLE, autopilotInput(world, 0), false);
      if (events & EVENT_GOAL) break;
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, now: 12 };
  }
  // end: play the whole match through to the final whistle.
  for (let t = 0; t < 400; t += SAMPLE) {
    const events = world.step(SAMPLE, autopilotInput(world, 0), false);
    if (events & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, now: 130 };
}
