// Pocket Soccer's world: the whole match in one fixed-step simulation — players,
// ball, goals, the clock and the AI for both teams. Everything random comes from the
// seeded generator, so the same seed always plays the same match.
import { AI, BALL, GOAL, MATCH_SECONDS, PHASE, PITCH, PLAYER, STEP } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_KICK = 2;
export const EVENT_BOUNCE = 4;
export const EVENT_WHISTLE = 8;
export const EVENT_CHEER = 16;
export const EVENT_FULLTIME = 32;
export const EVENT_TACKLE = 64;
export const EVENT_OVER = 128;

/** Formation spots as fractions of the pitch (blue attacks right; red mirrors x). */
const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.27, y: 0.26 },
  { role: 'DF', x: 0.27, y: 0.74 },
  { role: 'FW', x: 0.46, y: 0.3 },
  { role: 'FW', x: 0.46, y: 0.7 },
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

function makePlayer(team, index, random) {
  const spot = FORMATION[index];
  return {
    team,
    index,
    role: spot.role,
    num: index + 1,
    homeX: spot.x,
    homeY: spot.y,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team === 'blue' ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    tackleCd: 0,
    kickCd: 0,
    lungeCd: 0,
    thinkT: random() * AI.thinkEvery,
    ai: { tx: 0, ty: 0, mode: 'spot' },
    seedJitter: random() * Math.PI * 2,
  };
}

export function createWorld(random) {
  const state = {
    phase: 'title',
    phaseT: 0,
    timeLeft: MATCH_SECONDS,
    score: { blue: 0, red: 0 },
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, intended: null, spin: 0 },
    controlled: 3,
    scorer: null,
    charge: 0,
    kickoffTeam: 'blue',
    kickoffPass: false,
    overText: '',
  };
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('blue', i, random));
  for (let i = 0; i < 5; i += 1) state.players.push(makePlayer('red', i, random));

  const goalX = (team) => (team === 'blue' ? PITCH.x + PITCH.w : PITCH.x);
  const goalY = () => PITCH.y + PITCH.h / 2;
  const attackDir = (team) => (team === 'blue' ? 1 : -1);

  function spotOf(p) {
    const fx = p.team === 'blue' ? p.homeX : 1 - p.homeX;
    return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + p.homeY * PITCH.h };
  }

  function placeKickoff(kickoffTeam) {
    state.kickoffTeam = kickoffTeam;
    for (const p of state.players) {
      const s = spotOf(p);
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = attackDir(p.team);
      p.faceY = 0;
      p.tackleCd = 0;
      p.kickCd = 0;
    }
    // The kickoff team's forward stands over the ball; the other forward drops back.
    const fw = state.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    fw.x = PITCH.x + PITCH.w / 2 - attackDir(kickoffTeam) * 26;
    fw.y = goalY() - 8;
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = goalY();
    state.ball.vx = 0;
    state.ball.vy = 0;
    // Kickoff possession: the kicking team starts with the ball at its feet,
    // and its first move is a pass back — attacks build from the back.
    state.ball.owner = fw;
    state.ball.intended = null;
    state.kickoffPass = true;
    state.charge = 0;
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.scorer = null;
  }

  function reset() {
    state.score.blue = 0;
    state.score.red = 0;
    state.timeLeft = MATCH_SECONDS;
    state.overText = '';
    placeKickoff('blue');
  }

  function startMatch() {
    reset();
  }

  function nearestTeammate(p, includeGk) {
    let best = null;
    let bestD = Infinity;
    for (const q of state.players) {
      if (q.team !== p.team || q === p) continue;
      if (!includeGk && q.role === 'GK') continue;
      const d = dist(p.x, p.y, q.x, q.y);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    return best;
  }

  function nearestOpponent(p) {
    let best = null;
    let bestD = Infinity;
    for (const q of state.players) {
      if (q.team === p.team) continue;
      const d = dist(p.x, p.y, q.x, q.y);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    return { player: best, dist: bestD };
  }

  function bestPassTarget(p, aimX, aimY) {
    let best = null;
    let bestScore = -Infinity;
    const aimLen = Math.hypot(aimX, aimY) || 1;
    const ax = aimX / aimLen;
    const ay = aimY / aimLen;
    for (const q of state.players) {
      if (q.team !== p.team || q === p || q.role === 'GK') continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const align = (dx * ax + dy * ay) / d;
      const forward = (q.x - p.x) * attackDir(p.team);
      const opp = nearestOpponent(q).dist;
      const score = align * 2.2 + forward / 500 - d / 900 + Math.min(opp, 120) / 400;
      if (score > bestScore) {
        bestScore = score;
        best = q;
      }
    }
    return best;
  }

  function kickBall(p, dirX, dirY, speed) {
    const len = Math.hypot(dirX, dirY) || 1;
    state.ball.owner = null;
    state.ball.intended = null;
    state.ball.vx = (dirX / len) * speed;
    state.ball.vy = (dirY / len) * speed;
    state.ball.x = p.x + (dirX / len) * (PLAYER.radius + BALL.radius + 2);
    state.ball.y = p.y + (dirY / len) * (PLAYER.radius + BALL.radius + 2);
    p.faceX = dirX / len;
    p.faceY = dirY / len;
    p.kickCd = PLAYER.kickCooldown;
  }

  function shoot(p, power, aimX, aimY, err) {
    const gx = goalX(p.team === 'blue' ? 'red' : 'blue');
    const gy = goalY();
    let dx = aimX;
    let dy = aimY;
    if (dx === 0 && dy === 0) {
      dx = gx - p.x;
      // Aim inside the posts: pick a spot near a post, never dead centre.
      dy = gy - p.y + (p.y < gy ? -34 : 34);
      // The AI's finishing is fallible: the further out, the wilder the shot.
      dy += err || 0;
    }
    const speed = BALL.minKick + (BALL.maxKick - BALL.minKick) * clamp(power, 0.15, 1);
    kickBall(p, dx, dy, speed);
    return EVENT_KICK;
  }

  function pass(p, aimX, aimY) {
    const target = bestPassTarget(p, aimX, aimY) || nearestTeammate(p, false);
    if (!target) return 0;
    const lead = 0.28;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    kickBall(p, tx - p.x, ty - p.y, BALL.passSpeed);
    state.ball.intended = target;
    return EVENT_KICK;
  }

  /** Where the AI wants this player to run, and what it wants to do with the ball. */
  function think(p) {
    const ball = state.ball;
    const ownGoalX = goalX(p.team);
    const oppGoalX = goalX(p.team === 'blue' ? 'red' : 'blue');
    const gy = goalY();
    const home = spotOf(p);
    const ai = p.ai;
    ai.mode = 'spot';
    ai.tx = home.x;
    ai.ty = home.y;

    if (p.role === 'GK') {
      // A keeper with the ball plays it out to a teammate, never dribbles.
      if (ball.owner === p) {
        ai.mode = 'pass';
        return;
      }
      const rush = ball.owner === null && dist(p.x, p.y, ball.x, ball.y) < AI.gkRushRadius && Math.hypot(ball.vx, ball.vy) < 300;
      if (rush) {
        ai.tx = ball.x;
        ai.ty = ball.y;
        ai.mode = 'chase';
      } else {
        ai.tx = ownGoalX + attackDir(p.team) * 22;
        ai.ty = clamp(ball.y, gy - GOAL.mouth / 2 + 10, gy + GOAL.mouth / 2 - 10);
        ai.mode = 'gk';
      }
      return;
    }

    const owner = ball.owner;
    if (owner === p) {
      // With the ball: shoot in range and roughly in front of goal, pass when
      // pressed, otherwise dribble at goal. The kickoff taker passes first —
      // attacks build from the back, they do not sprint straight at goal.
      const dGoal = dist(p.x, p.y, oppGoalX, gy);
      const central = Math.abs(p.y - gy) < 170;
      const press = nearestOpponent(p).dist;
      if (state.kickoffPass) {
        state.kickoffPass = false;
        ai.mode = 'pass';
      } else if (dGoal < AI.shootRange && (central || dGoal < 180)) {
        ai.mode = 'shoot';
        ai.power = clamp(0.35 + dGoal / 700, 0.35, 0.85);
        ai.err = (random() - 0.5) * (60 + dGoal * 0.35);
      } else if (press < AI.pressRadius) {
        ai.mode = 'pass';
      } else {
        const opp = nearestOpponent(p).player;
        const dodge = opp && dist(p.x, p.y, opp.x, opp.y) < 90 ? (p.y < opp.y ? -1 : 1) : 0;
        ai.tx = oppGoalX;
        ai.ty = clamp(gy + dodge * 70 + Math.sin(p.seedJitter) * 20, PITCH.y + 30, PITCH.y + PITCH.h - 30);
        ai.mode = 'dribble';
      }
      return;
    }

    if (owner && owner.team === p.team) {
      // Teammate has it: spread out ahead of the ball, one runner beyond it.
      const push = p.role === 'FW' ? 90 : 30;
      ai.tx = clamp(home.x + (ball.x - home.x) * 0.35 + attackDir(p.team) * push, PITCH.x + 20, PITCH.x + PITCH.w - 20);
      ai.ty = clamp(home.y + (ball.y - home.y) * 0.4, PITCH.y + 20, PITCH.y + PITCH.h - 20);
      ai.mode = 'support';
      return;
    }

    if (owner === null) {
      // Loose ball: the nearest outfielder chases, the rest hold shape.
      let nearest = null;
      let nearestD = Infinity;
      for (const q of state.players) {
        if (q.team !== p.team || q.role === 'GK') continue;
        const d = dist(q.x, q.y, ball.x, ball.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = q;
        }
      }
      if (nearest === p) {
        ai.tx = ball.x;
        ai.ty = ball.y;
        ai.mode = 'chase';
      } else {
        ai.tx = clamp(home.x + (ball.x - home.x) * 0.3, PITCH.x + 20, PITCH.x + PITCH.w - 20);
        ai.ty = clamp(home.y + (ball.y - home.y) * 0.3, PITCH.y + 20, PITCH.y + PITCH.h - 20);
        ai.mode = 'spot';
      }
      return;
    }

    // Defending: nearest presses the carrier, the next covers goal-side, rest hold shape.
    // In our own third the second defender presses too — no free runs at goal.
    const carrier = owner;
    const ranked = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .map((q) => ({ q, d: dist(q.x, q.y, carrier.x, carrier.y) }))
      .sort((a, b) => a.d - b.d);
    const nearest = ranked[0] ? ranked[0].q : null;
    const second = ranked[1] ? ranked[1].q : null;
    const ownThird = Math.abs(carrier.x - ownGoalX) < 380;
    if (nearest === p || (ownThird && second === p)) {
      ai.tx = carrier.x + carrier.vx * 0.12;
      ai.ty = carrier.y + carrier.vy * 0.12;
      ai.mode = 'chase';
    } else {
      const gx = ownGoalX;
      ai.tx = clamp(carrier.x + (gx - carrier.x) * 0.35, PITCH.x + 20, PITCH.x + PITCH.w - 20);
      ai.ty = clamp(carrier.y + (gy - carrier.y) * 0.35, PITCH.y + 20, PITCH.y + PITCH.h - 20);
      ai.mode = 'cover';
    }
  }

  function movePlayer(p, dt, wantX, wantY, sprint) {
    let top = p.role === 'GK' ? PLAYER.gkSpeed : sprint && p.stamina > 0 ? PLAYER.sprintSpeed : PLAYER.speed;
    // A carrier dribbles a touch quicker than a chasing defender can run.
    if (state.ball.owner === p) top *= 1.05;
    const dx = wantX - p.x;
    const dy = wantY - p.y;
    const d = Math.hypot(dx, dy);
    let tvx = 0;
    let tvy = 0;
    if (d > 4) {
      tvx = (dx / d) * top;
      tvy = (dy / d) * top;
      p.faceX = dx / d;
      p.faceY = dy / d;
    }
    p.vx += clamp(tvx - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vy += clamp(tvy - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.w - PLAYER.radius);
    p.y = clamp(p.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
    if (sprint && d > 4 && p.stamina > 0) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.kickCd > 0) p.kickCd -= dt;
    if (p.lungeCd > 0) p.lungeCd -= dt;
  }

  function separatePlayers() {
    const list = state.players;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function updateControlled() {
    const ball = state.ball;
    if (ball.owner && ball.owner.team === 'blue' && ball.owner.role !== 'GK') {
      state.controlled = ball.owner.index;
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 'blue' || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) state.controlled = best.index;
  }

  function stepBall(dt) {
    const ball = state.ball;
    let events = 0;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * (PLAYER.radius + BALL.radius + 3);
      ball.y = o.y + o.faceY * (PLAYER.radius + BALL.radius + 3);
      ball.vx = o.vx;
      ball.vy = o.vy;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const speed = Math.hypot(ball.vx, ball.vy);
    const drag = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    ball.spin += speed * dt * 0.02;
    const cy = goalY();
    const inMouth = Math.abs(ball.y - cy) < GOAL.mouth / 2;
    // Top and bottom walls always bounce.
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.55;
      if (speed > 160) events |= EVENT_BOUNCE;
    } else if (ball.y > PITCH.y + PITCH.h - BALL.radius) {
      ball.y = PITCH.y + PITCH.h - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.55;
      if (speed > 160) events |= EVENT_BOUNCE;
    }
    // Goal lines: inside the mouth the ball rolls over the line freely and a goal
    // is called the moment its centre crosses it; outside the mouth the line is
    // a wall that bounces the ball back into play.
    if (ball.x < PITCH.x + BALL.radius) {
      if (inMouth && ball.x <= PITCH.x) {
        state.score.red += 1;
        state.scorer = 'red';
        state.phase = 'goal';
        state.phaseT = 0;
        return EVENT_GOAL | EVENT_CHEER | EVENT_WHISTLE;
      }
      if (!inMouth) {
        if (speed > 250) {
          // Out behind the goal off a hard ball: a goal kick for the defence.
          // No rebound spam — the keeper takes it and plays out from the back.
          const gk = state.players.find((p) => p.team === 'blue' && p.role === 'GK');
          ball.owner = gk;
          ball.intended = null;
          ball.vx = 0;
          ball.vy = 0;
          return EVENT_BOUNCE;
        }
        ball.x = PITCH.x + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.55;
        if (speed > 160) events |= EVENT_BOUNCE;
      }
    } else if (ball.x > PITCH.x + PITCH.w - BALL.radius) {
      if (inMouth && ball.x >= PITCH.x + PITCH.w) {
        state.score.blue += 1;
        state.scorer = 'blue';
        state.phase = 'goal';
        state.phaseT = 0;
        return EVENT_GOAL | EVENT_CHEER | EVENT_WHISTLE;
      }
      if (!inMouth) {
        if (speed > 250) {
          const gk = state.players.find((p) => p.team === 'red' && p.role === 'GK');
          ball.owner = gk;
          ball.intended = null;
          ball.vx = 0;
          ball.vy = 0;
          return EVENT_BOUNCE;
        }
        ball.x = PITCH.x + PITCH.w - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.55;
        if (speed > 160) events |= EVENT_BOUNCE;
      }
    }
    // The back of the net stops a ball that has gone in.
    if (ball.x < PITCH.x - GOAL.depth + BALL.radius) {
      ball.x = PITCH.x - GOAL.depth + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.3;
    } else if (ball.x > PITCH.x + PITCH.w + GOAL.depth - BALL.radius) {
      ball.x = PITCH.x + PITCH.w + GOAL.depth - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.3;
    }
    // Trapping: a nearby player takes a slow enough ball; the intended receiver
    // traps a pass even while it is still moving. A goalkeeper can also parry a
    // hard shot: the ball deflects back into play instead of going in.
    const curSpeed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      if (p.kickCd > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (p.role === 'GK' && d < PLAYER.radius + BALL.radius + 4 && curSpeed >= BALL.trapSpeed && random() < 0.6) {
        ball.vx = (ball.x < PITCH.x + PITCH.w / 2 ? 1 : -1) * (180 + random() * 160);
        ball.vy = (random() - 0.5) * 340;
        ball.intended = null;
        events |= EVENT_BOUNCE;
        continue;
      }
      const reach = PLAYER.trapRadius + (p.role === 'GK' ? 8 : 0);
      const limit = ball.intended === p ? BALL.passSpeed * 1.05 : p.role === 'GK' ? 520 : BALL.trapSpeed;
      if (d < reach && curSpeed < limit) {
        ball.owner = p;
        ball.intended = null;
        ball.vx = 0;
        ball.vy = 0;
        break;
      }
    }
    return events;
  }

  function stepTackles() {
    const ball = state.ball;
    if (!ball.owner) return 0;
    const carrier = ball.owner;
    for (const p of state.players) {
      if (p.team === carrier.team || p.tackleCd > 0 || p.kickCd > 0) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRadius) {
        p.tackleCd = PLAYER.tackleCooldown;
        if (random() < 0.32) {
          // Poke it loose, hard: the ball squirts away from the tackler and the
          // carrier cannot trap it again straight away, so it is a real 50/50.
          const dx = ball.x - p.x;
          const dy = ball.y - p.y;
          const len = Math.hypot(dx, dy) || 1;
          ball.owner = null;
          ball.intended = null;
          ball.vx = (dx / len) * 380 + (random() - 0.5) * 220;
          ball.vy = (dy / len) * 380 + (random() - 0.5) * 220;
          carrier.kickCd = 0.6;
          return EVENT_TACKLE;
        }
      }
    }
    return 0;
  }

  /** One fixed step. `input` is {x, y, sprint, shoot{held,power,released}, pass} for the
   *  human side; when `autoplay` is set, the human side is driven by the AI instead. */
  function step(dt, input, autoplay) {
    let events = 0;
    state.phaseT += dt;

    if (state.phase === 'title') {
      // Attract mode: players drift around their spots, the ball sits at centre.
      for (const p of state.players) {
        const s = spotOf(p);
        p.x = s.x + Math.sin(state.phaseT * 0.5 + p.seedJitter) * 14;
        p.y = s.y + Math.cos(state.phaseT * 0.4 + p.seedJitter) * 10;
        p.faceX = attackDir(p.team);
      }
      state.ball.x = PITCH.x + PITCH.w / 2;
      state.ball.y = goalY();
      return 0;
    }

    if (state.phase === 'kickoff') {
      for (const p of state.players) {
        const s = spotOf(p);
        movePlayer(p, dt, s.x, s.y, false);
      }
      // The ball stays at the kickoff taker's feet while everyone takes shape.
      if (state.ball.owner) {
        const o = state.ball.owner;
        state.ball.x = o.x + o.faceX * (PLAYER.radius + BALL.radius + 3);
        state.ball.y = o.y + o.faceY * (PLAYER.radius + BALL.radius + 3);
      }
      if (state.phaseT >= PHASE.kickoff) {
        state.phase = 'play';
        state.phaseT = 0;
        events |= EVENT_WHISTLE;
      }
      return events;
    }

    if (state.phase === 'goal') {
      // Celebration: the scoring team jogs toward the goal it just scored in,
      // the other team walks back to its half. The render adds the confetti.
      const gx = state.scorer === 'blue' ? PITCH.x + PITCH.w : PITCH.x;
      for (const p of state.players) {
        const s = spotOf(p);
        const tx = p.team === state.scorer ? gx + attackDir(p.team) * -40 : s.x;
        const ty = p.team === state.scorer ? goalY() + (p.index - 2) * 34 : s.y;
        movePlayer(p, dt, tx, ty, false);
      }
      if (state.phaseT >= PHASE.goal) {
        if (state.timeLeft <= 0) {
          state.phase = 'over';
          state.phaseT = 0;
          state.overText =
            state.score.blue > state.score.red ? 'YOU WIN!' : state.score.blue < state.score.red ? 'CPU WINS' : 'DRAW';
          events |= EVENT_FULLTIME | EVENT_OVER;
        } else {
          placeKickoff(state.scorer === 'blue' ? 'red' : 'blue');
        }
      }
      return events;
    }

    if (state.phase === 'over') return 0;

    // Play: the clock runs, everyone moves, the ball moves.
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    const controlled = state.players[state.controlled];

    for (const p of state.players) {
      p.thinkT -= dt;
      if (p.thinkT <= 0) {
        think(p);
        p.thinkT = AI.thinkEvery;
      }
    }

    // The human-controlled player follows the input; everyone else follows its AI.
    for (const p of state.players) {
      const isControlled = p === controlled && !autoplay;
      if (isControlled) {
        const mx = input.x || 0;
        const my = input.y || 0;
        if (mx !== 0 || my !== 0) {
          movePlayer(p, dt, p.x + mx * 100, p.y + my * 100, input.sprint);
        } else {
          movePlayer(p, dt, p.x, p.y, false);
        }
        // Lunge: a burst of speed to chase a loose ball when you have none.
        if (input.shoot && input.shoot.released && state.ball.owner !== p && p.lungeCd <= 0) {
          p.vx += (mx || p.faceX) * 260;
          p.vy += (my || p.faceY) * 260;
          p.lungeCd = 1.1;
        }
      } else {
        const ai = p.ai;
        let tx = ai.tx;
        let ty = ai.ty;
        let sprint = false;
        if (ai.mode === 'chase') {
          sprint = dist(p.x, p.y, ai.tx, ai.ty) > 60;
        }
        if (state.ball.owner === p) {
          if (ai.mode === 'shoot') {
            events |= shoot(p, ai.power || 0.8, 0, 0, ai.err || 0);
          } else if (ai.mode === 'pass') {
            events |= pass(p, attackDir(p.team), (goalY() - p.y) * 0.004);
          } else {
            movePlayer(p, dt, tx, ty, sprint);
          }
        } else {
          movePlayer(p, dt, tx, ty, sprint);
        }
      }
    }

    // Human shooting and passing, on the controlled player.
    if (!autoplay && state.ball.owner === controlled && controlled.kickCd <= 0) {
      const sh = input.shoot || { held: false, power: 0, released: false };
      state.charge = sh.held ? sh.power : 0;
      if (sh.released) {
        events |= shoot(controlled, Math.max(0.2, sh.power), input.x || 0, input.y || 0);
        state.charge = 0;
      } else if (input.pass) {
        events |= pass(controlled, input.x || attackDir('blue'), input.y || 0);
      }
    } else {
      state.charge = 0;
    }

    separatePlayers();
    events |= stepTackles();
    events |= stepBall(dt);
    updateControlled();

    if (state.timeLeft <= 0 && state.phase === 'play') {
      state.phase = 'over';
      state.phaseT = 0;
      state.overText =
        state.score.blue > state.score.red ? 'YOU WIN!' : state.score.blue < state.score.red ? 'CPU WINS' : 'DRAW';
      events |= EVENT_FULLTIME | EVENT_WHISTLE | EVENT_OVER;
    }
    return events;
  }

  // Start in the title attract mode.
  reset();
  state.phase = 'title';
  state.phaseT = 0;

  return {
    state,
    reset,
    startMatch,
    placeKickoff,
    step,
    /** Drive the human side with the AI too (screenshot staging). */
    stepAuto(dt) {
      return step(dt, { x: 0, y: 0, sprint: false, shoot: { held: false, power: 0, released: false }, pass: false }, true);
    },
  };
}
