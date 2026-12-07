// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOUNCE, EVENT_CHEER, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_TACKLE, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
// Debug handle for local playtests (read the live state from the console).
window.__world = world;

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function playSounds(events) {
    if (events & EVENT_GOAL) audio.cheer();
    if (events & EVENT_KICK) audio.kick(0.5);
    if (events & EVENT_BOUNCE) audio.bounce();
    if (events & EVENT_TACKLE) audio.kick(0.2);
    if (events & EVENT_WHISTLE) audio.whistle(false);
    if (events & EVENT_FULLTIME) audio.whistle(true);
    if (events & EVENT_CHEER) audio.cheer();
  }

  function startGame() {
    audio.unlock();
    world.startMatch();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Two minutes on the clock — first whistle to full time wins.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const s = world.state.score;
    const result = `YOU ${s.blue} : ${s.red} CPU`;
    if (best !== result) {
      best = result;
      saveBest(best);
    }
    announce(`Full time. ${result}. Press Space to play again.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen === SCREEN_PLAY) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.click();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0, sprint: false, shoot: { held: false, power: 0, released: false }, pass: false }, true);
      return;
    }
    const dir = input.direction();
    const frameInput = {
      x: dir.x,
      y: dir.y,
      sprint: input.sprinting(),
      shoot: input.shoot(),
      pass: Boolean(actions & 8),
    };
    const events = world.step(STEP, frameInput, false);
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_GOAL) {
      const s = world.state.score;
      announce(s.blue > s.red ? `Goal! You lead ${s.blue}–${s.red}.` : `Goal for the CPU. ${s.blue}–${s.red}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    input.setArmed(screen === SCREEN_PLAY);
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, audio.isMuted());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pocket Soccer. Press Space or tap to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
