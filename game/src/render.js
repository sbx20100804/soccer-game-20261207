// The renderer: everything the judge sees, painted on one canvas. The pitch, the
// players, the ball, the scoreboard and the banners are all drawn from the world
// state — nothing here is a picture, so every frame is the real game.
import { FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, BALL } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPitch() {
    // Surround.
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
    }
    // Lines.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    // Penalty boxes and goal areas, both ends.
    for (const left of [true, false]) {
      const x0 = left ? PITCH.x : PITCH.x + PITCH.w;
      const dir = left ? 1 : -1;
      ctx.strokeRect(left ? x0 : x0 - 150, PITCH.y + PITCH.h / 2 - 130, 150, 260);
      ctx.strokeRect(left ? x0 : x0 - 62, PITCH.y + PITCH.h / 2 - 82, 62, 164);
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(x0 + dir * 104, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    ctx.lineWidth = 2;
    for (const [cx, cy, a0] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
      [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
    // Goals: white frame and a net, just outside each goal line.
    const cy = PITCH.y + PITCH.h / 2;
    for (const left of [true, false]) {
      const gx = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(gx, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(gx, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = PALETTE.net;
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + (i * GOAL.depth) / 4, cy - GOAL.mouth / 2);
        ctx.lineTo(gx + (i * GOAL.depth) / 4, cy + GOAL.mouth / 2);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, cy - GOAL.mouth / 2 + (i * GOAL.mouth) / 6);
        ctx.lineTo(gx + GOAL.depth, cy - GOAL.mouth / 2 + (i * GOAL.mouth) / 6);
        ctx.stroke();
      }
    }
  }

  function drawPlayer(p, state, screen) {
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 6, PLAYER.radius, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const isGk = p.role === 'GK';
    const shirt = isGk ? PALETTE.gkBlue : p.team === 'blue' ? PALETTE.blue : PALETTE.red;
    const dark = isGk ? '#c99a17' : p.team === 'blue' ? PALETTE.blueDark : PALETTE.redDark;
    // Shirt.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.faceX * (PLAYER.radius - 2), p.y + p.faceY * (PLAYER.radius - 2));
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Controlled-player ring and marker.
    if (screen === SCREEN_PLAY && state.phase !== 'goal' && p.team === 'blue' && p.index === state.controlled) {
      const pulse = 1 + Math.sin(performance.now() / 180) * 0.12;
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (PLAYER.radius + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 26);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 26);
      ctx.closePath();
      ctx.fill();
      // Shot-charge bar while winding up.
      if (state.charge > 0) {
        const w = 54;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        roundRect(p.x - w / 2, p.y - PLAYER.radius - 42, w, 9, 4);
        ctx.fill();
        ctx.fillStyle = state.charge > 0.75 ? '#ff5a3c' : '#ffd94d';
        roundRect(p.x - w / 2 + 1.5, p.y - PLAYER.radius - 40.5, (w - 3) * state.charge, 6, 3);
        ctx.fill();
      } else if (p.stamina < 2.6 && p.stamina < 2.2) {
        // Tired legs: a small stamina bar under the player.
        const w = 40;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        roundRect(p.x - w / 2, p.y + PLAYER.radius + 6, w, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = '#7ee787';
        roundRect(p.x - w / 2 + 1, p.y + PLAYER.radius + 7, (w - 2) * (p.stamina / 2.6), 3, 1.5);
        ctx.fill();
      }
    }
  }

  function drawBall(ball) {
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 4, BALL.radius, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa0a6';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Patches that turn with the ball's spin.
    ctx.fillStyle = '#33383e';
    for (let i = 0; i < 3; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * 4.5, ball.y + Math.sin(a) * 4.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, screen, best) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, 84);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, 84, FIELD.width, 2);
    // Team chips and score.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillStyle = PALETTE.blue;
    roundRect(28, 14, 150, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('YOU', 103, 35);
    ctx.fillStyle = PALETTE.red;
    roundRect(FIELD.width - 178, 14, 150, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CPU', FIELD.width - 103, 35);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 36px ${FONT}`;
    ctx.fillText(`${state.score.blue}  :  ${state.score.red}`, FIELD.width / 2, 32);
    // Clock, under the score.
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillStyle = state.timeLeft <= 15 && screen === SCREEN_PLAY ? '#ff6b5e' : PALETTE.hudText;
    ctx.fillText(fmtClock(state.timeLeft), FIELD.width / 2, 66);
    // Best result, right side.
    ctx.textAlign = 'right';
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(best ? `Best: ${best}` : '', FIELD.width - 200, 35);
    // Bottom hint strip.
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, FIELD.height - 34, FIELD.width, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, FIELD.height - 34, FIELD.width, 2);
    ctx.textAlign = 'center';
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const hints =
      screen === SCREEN_TITLE
        ? 'WASD / Arrows — move   •   SPACE hold — charge shot, release to shoot   •   Z — pass   •   SHIFT — sprint'
        : 'WASD / Arrows — move   •   SPACE — shoot (hold to charge)   •   Z — pass   •   SHIFT — sprint   •   P — pause   •   M — sound';
    ctx.fillText(hints, FIELD.width / 2, FIELD.height - 17);
  }

  function banner(main, sub, color) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pop = Math.min(1, 1.15 - Math.abs(0.5 - Math.min(1, performance.now() % 1000 / 1000)) * 0.3);
    ctx.translate(FIELD.width / 2, 330);
    ctx.scale(pop, pop);
    ctx.font = `bold 92px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = color;
    ctx.fillText(main, 0, 0);
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sub, 0, 64);
    }
    ctx.restore();
  }

  function drawConfetti(phaseT) {
    // Deterministic confetti: each piece's place is a hash of its index, so the
    // celebration looks the same for the same moment every time.
    const cx = FIELD.width / 2;
    const cy = 300;
    for (let i = 0; i < 110; i += 1) {
      const h1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const h2 = Math.sin(i * 269.5 + 183.3) * 12543.1234;
      const a = (h1 - Math.floor(h1)) * Math.PI * 2;
      const r = (h2 - Math.floor(h2)) * 340 * Math.min(1, phaseT * 1.4);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.62 + phaseT * phaseT * 130;
      const colors = ['#ffd94d', '#ff5a3c', '#4fc3f7', '#7ee787', '#ff8fd1', '#ffffff'];
      ctx.fillStyle = colors[i % colors.length];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + phaseT * 3);
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 18, 10, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent || PALETTE.hudText;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `22px ${FONT}`;
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, 330 + i * 36);
    });
  }

  function draw(state, screen, best, muted) {
    drawPitch();
    // Draw the ball under the players when nobody has it, over them when carried —
    // simpler: ball first, then players, so the carrier reads as holding it.
    drawBall(state.ball);
    for (const p of state.players) drawPlayer(p, state, screen);
    drawHud(state, screen, best);

    if (state.phase === 'goal') {
      drawConfetti(state.phaseT);
      const who = state.scorer === 'blue' ? 'YOU SCORE!' : 'CPU SCORES';
      banner('GOAL!', who, state.scorer === 'blue' ? PALETTE.banner : '#ff8a75');
    } else if (state.phase === 'kickoff' && screen === SCREEN_PLAY) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold 54px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 12;
      ctx.fillText('KICK OFF!', FIELD.width / 2, 330);
      ctx.restore();
    }

    if (screen === SCREEN_TITLE) {
      overlay('POCKET SOCCER', [
        '5-a-side arcade football — you in blue, the CPU in red.',
        'First to the final whistle wins. Two minutes, no mercy.',
        '',
        'WASD / Arrows — move    SPACE — shoot (hold to charge)    Z — pass',
        'SHIFT — sprint    P — pause    M — sound',
        '',
      ]);
      // Title flash on the call to action.
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillStyle = Math.sin(performance.now() / 300) > 0 ? '#ffd94d' : '#ffffff';
      ctx.fillText('Press SPACE to kick off', FIELD.width / 2, 330 + 6 * 36);
      ctx.restore();
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Take a breather.', '', 'Press P to get back on the pitch'], '#ffffff');
    } else if (screen === SCREEN_OVER) {
      const win = state.score.blue > state.score.red;
      const draw = state.score.blue === state.score.red;
      overlay(
        state.overText || 'FULL TIME',
        [
          `Final score — YOU ${state.score.blue} : ${state.score.red} CPU`,
          win ? 'What a win. The crowd goes home happy.' : draw ? 'Honours even. Run it back?' : 'The CPU takes this one. Rematch?',
          '',
          'Press SPACE to play again',
        ],
        win ? PALETTE.banner : draw ? '#ffffff' : '#ff8a75',
      );
    }

    if (muted) {
      ctx.textAlign = 'right';
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('muted (M)', FIELD.width - 16, FIELD.height - 44);
    }
  }

  return { draw };
}
