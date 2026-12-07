// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, with the AI driving
// both teams, so the frame is what a real match really looks like and the same seed
// always gives the same frame.
import { PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 150;
const MATCH_LIMIT_SECONDS = 400;

/** Step the world in autoplay until `done(state)` is true or `limit` seconds pass. */
function runUntil(world, limit, done) {
  for (let t = 0; t < limit; t += STEP) {
    world.stepAuto(STEP);
    if (done(world.state)) return true;
  }
  return false;
}

export function stageShot(name, world) {
  if (name === 'play') {
    world.startMatch();
    runUntil(world, PLAY_SECONDS, (s) => s.phase === 'play' && s.phaseT > PLAY_SECONDS - 1);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    world.startMatch();
    let scored = runUntil(world, GOAL_LIMIT_SECONDS, (s) => s.phase === 'goal');
    if (!scored) {
      // No goal came in a whole match: start a fresh one and force one in,
      // so the celebration frame always shows a real goal.
      world.startMatch();
      runUntil(world, 5, (s) => s.phase === 'play');
      const ball = world.state.ball;
      ball.owner = null;
      ball.intended = null;
      ball.x = PITCH.x + PITCH.w - 6;
      ball.y = PITCH.y + PITCH.h / 2;
      ball.vx = 600;
      ball.vy = 0;
      runUntil(world, 2, (s) => s.phase === 'goal');
    }
    runUntil(world, 0.9, (s) => s.phase === 'goal' && s.phaseT > 0.7);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    world.startMatch();
    runUntil(world, MATCH_LIMIT_SECONDS, (s) => s.phase === 'over');
    return { screen: SCREEN_OVER, best: '' };
  }
  // Default: the title screen, with the attract mode drifting behind it.
  world.reset();
  world.state.phase = 'title';
  runUntil(world, START_SECONDS, () => false);
  return { screen: SCREEN_TITLE, best: '' };
}
