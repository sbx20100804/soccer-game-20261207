// Keyboard input: one poll per frame gives the movement direction, the edge-triggered
// actions (confirm, pause, mute, pass) and the shoot button's hold/release, so the
// world never has to listen to the DOM itself.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_PASS = 8;
export const ACTION_RESTART = 16;

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(target) {
  const down = new Set();
  let queued = 0;
  let shootDown = false;
  let shootPressedAt = 0;
  let shootReleased = false;
  let shootPower = 0;
  // The shot button only arms while a match is running: the same Space key starts
  // the game, and a tap that kicks off must not fire a shot at kickoff.
  let armed = false;

  function isMove(code) {
    return Object.prototype.hasOwnProperty.call(MOVE_KEYS, code);
  }

  // Keys listen on the window: the canvas is rarely focused on page load, and a
  // game that ignores Space until the player clicks first feels broken.
  window.addEventListener('keydown', (event) => {
    if (isMove(event.code) || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    down.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (event.code === 'KeyR') queued |= ACTION_RESTART;
    if (event.code === 'KeyZ' || event.code === 'KeyC' || event.code === 'KeyX') queued |= ACTION_PASS;
    if ((event.code === 'Space' || event.code === 'KeyX') && armed) {
      if (!shootDown) {
        shootDown = true;
        shootPressedAt = performance.now();
        shootReleased = false;
      }
    }
  });

  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
    if ((event.code === 'Space' || event.code === 'KeyX') && shootDown) {
      shootDown = false;
      shootReleased = true;
      shootPower = Math.min(1, (performance.now() - shootPressedAt) / 650);
    }
  });
  window.addEventListener('blur', () => {
    down.clear();
    shootDown = false;
  });

  // Touch: tapping the canvas starts the game; movement is keyboard-first, so touch
  // players get a simple on-screen note rather than a broken half-control.
  target.addEventListener('pointerdown', () => {
    queued |= ACTION_CONFIRM;
  });

  return {
    /** Whether the shot button arms (only while a match is running). */
    setArmed(value) {
      armed = value;
      if (!armed) {
        shootDown = false;
        shootReleased = false;
      }
    },
    direction() {
      let x = 0;
      let y = 0;
      for (const code of down) {
        const d = MOVE_KEYS[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    sprinting() {
      return down.has('ShiftLeft') || down.has('ShiftRight');
    },
    /** Shoot button state: held, how long, and whether it was just released. */
    shoot() {
      const held = shootDown;
      const power = held ? Math.min(1, (performance.now() - shootPressedAt) / 650) : shootPower;
      const released = shootReleased;
      shootReleased = false;
      return { held, power, released };
    },
    /** Edge-triggered actions since the last call; each is reported once. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
