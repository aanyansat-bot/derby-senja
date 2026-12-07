// Derby Senja — the match itself: players, the ball, the clock and the rules. No
// drawing here and no input devices: step() takes a plain input object for the
// human-controlled player, and every other shirt is driven by the AI below.
// All randomness comes from the seeded source createWorld was given, so a match
// replayed from the same seed plays out the same way.
import { BALL, FORMATION, GOAL, MATCH_SECONDS, PITCH, PLAYER, SHIRT_NUMBERS, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;
export const EVENT_WHISTLE = 16;

const GOAL_CELEBRATION = 2.6; // seconds the GOAL! banner stays up
const TRAP_RADIUS = 22; // how close a player must be to trap a rolling ball
const DRIBBLE_GAP = 17; // ball sits this far ahead of its carrier
const SHOOT_COOLDOWN = 0.45;
const PASS_LEAD = 0.28; // seconds of the receiver's run a pass leads by

function clamp(value, min, max) { return value < min ? min : value > max ? max : value; }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }

function makePlayer(team, index, random) {
  const slot = FORMATION[index];
  const attack = TEAMS[team].attackDir;
  // Formation x is measured from the team's own goal line toward the attack.
  const homeX = attack === 1
    ? PITCH.left + slot.x * PITCH.width
    : PITCH.right - slot.x * PITCH.width;
  const homeY = PITCH.top + slot.y * PITCH.height;
  return {
    team, index, role: slot.role, number: SHIRT_NUMBERS[index],
    x: homeX, y: homeY, homeX, homeY,
    vx: 0, vy: 0, face: attack > 0 ? 0 : Math.PI,
    stamina: PLAYER.staminaMax, sprinting: false,
    kickCooldown: 0, pressTime: 0,
    wobble: random.range(0, Math.PI * 2), // so the crowd-facing idle sway differs per shirt
  };
}

export function createWorld(random) {
  const state = {
    timeLeft: MATCH_SECONDS,
    score: [0, 0],
    phase: 'title', // title | play | goal | over
    goalTimer: 0,
    goalTeam: -1,
    goalScorer: '',
    kickoffTeam: 0,
    ball: { x: PITCH.cx, y: PITCH.cy, z: 0, vx: 0, vy: 0, vz: 0 },
    players: [],
    carrier: null, // the player dribbling the ball, or null while it rolls free
    lastTouch: null, // the player who last kicked the ball (the goal scorer)
    kickoffGuard: 0, // seconds after a kick-off during which nobody may shoot
    controlled: 4, // index (within team 0) of the human-controlled shirt
    crowdExcite: 0, // 0 calm .. 1 roaring; the crowd feeds off goals and near misses
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
    log: [], // short match log lines for the end screen ("12' GOAL — Senja 9")
  };
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) state.players.push(makePlayer(team, index, random));
  }

  function ownGoalX(team) { return TEAMS[team].attackDir === 1 ? PITCH.left : PITCH.right; }
  function attackGoalX(team) { return TEAMS[team].attackDir === 1 ? PITCH.right : PITCH.left; }
  function minute() { return Math.min(90, Math.floor((MATCH_SECONDS - state.timeLeft) / MATCH_SECONDS * 90) + 1); }

  function resetPositions(kickoffTeam) {
    for (const p of state.players) {
      p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
      p.stamina = PLAYER.staminaMax; p.sprinting = false; p.kickCooldown = 0;
    }
    const striker = state.players[kickoffTeam * 5 + 4];
    state.ball.x = PITCH.cx; state.ball.y = PITCH.cy; state.ball.z = 0;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
    state.carrier = striker;
    state.kickoffTeam = kickoffTeam;
    // A kick-off must be built from, not blasted at the goal: the defence gets
    // two seconds to close down before anyone may shoot.
    state.kickoffGuard = 2.5;
  }

  function kickoffName(team) { return `${TEAMS[team].name} ${SHIRT_NUMBERS[4]}`; }

  function switchControl() {
    // Hand the human the outfield shirt nearest the ball; the nearest shirt is
    // the one that can do something about it right now. The keeper is never
    // auto-selected: dragging them out of goal leaves an empty net.
    let best = -1; let bestDist = Infinity;
    for (let index = 1; index < 5; index += 1) {
      const p = state.players[index];
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestDist) { bestDist = d; best = index; }
    }
    state.controlled = best;
  }

  function passBall(from, target) {
    const leadX = target.x + target.vx * PASS_LEAD;
    const leadY = target.y + target.vy * PASS_LEAD;
    const angle = angleTo(from.x, from.y, leadX, leadY);
    const d = dist(from.x, from.y, leadX, leadY);
    const speed = clamp(300 + d * 0.9, 340, 560);
    state.ball.vx = Math.cos(angle) * speed;
    state.ball.vy = Math.sin(angle) * speed;
    state.ball.vz = 60;
    state.ball.x = from.x + Math.cos(angle) * (PLAYER.radius + BALL.radius + 2);
    state.ball.y = from.y + Math.sin(angle) * (PLAYER.radius + BALL.radius + 2);
    state.carrier = null;
    state.lastTouch = from;
    state.stats.passes[from.team] += 1;
    from.kickCooldown = 0.3;
    return EVENT_KICK;
  }

  function bestPassTarget(from) {
    // The teammate furthest up the pitch who is open: no opponent within 46 px
    // of the passing lane's middle, and roughly ahead of the passer.
    let best = null; let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== from.team || mate === from) continue;
      const ahead = (mate.x - from.x) * TEAMS[from.team].attackDir;
      const midX = (from.x + mate.x) / 2; const midY = (from.y + mate.y) / 2;
      let nearestOpp = Infinity;
      for (const opp of state.players) {
        if (opp.team === from.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, midX, midY));
      }
      const score = ahead * 1.6 + nearestOpp - Math.abs(mate.y - PITCH.cy) * 0.2;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  function shootBall(from, aimY) {
    const goalX = attackGoalX(from.team);
    let targetY = aimY === undefined
      ? PITCH.cy + random.range(-GOAL.mouth / 2 + 12, GOAL.mouth / 2 - 12)
      : clamp(aimY, PITCH.cy - GOAL.mouth / 2 + 8, PITCH.cy + GOAL.mouth / 2 - 8);
    if (aimY === undefined) {
      // AI shots are not laser-guided, and the further out the shot, the
      // wilder it flies: some rattle the wall instead of the net.
      const dGoal = dist(from.x, from.y, goalX, PITCH.cy);
      targetY = clamp(targetY + random.range(-1, 1) * (18 + dGoal * 0.28), PITCH.cy - GOAL.mouth / 2 - 30, PITCH.cy + GOAL.mouth / 2 + 30);
    }
    const d = dist(from.x, from.y, goalX, targetY);
    const power = clamp(520 + d * 0.5, 560, 720);
    const angle = angleTo(from.x, from.y, goalX, targetY);
    state.ball.vx = Math.cos(angle) * power;
    state.ball.vy = Math.sin(angle) * power;
    state.ball.vz = 240 + random.range(0, 90); // a shot rises off the grass
    state.ball.x = from.x + Math.cos(angle) * (PLAYER.radius + BALL.radius + 2);
    state.ball.y = from.y + Math.sin(angle) * (PLAYER.radius + BALL.radius + 2);
    state.carrier = null;
    state.lastTouch = from;
    state.stats.shots[from.team] += 1;
    from.kickCooldown = SHOOT_COOLDOWN;
    state.crowdExcite = Math.max(state.crowdExcite, 0.45);
    return EVENT_KICK;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.goalScorer = `${TEAMS[team].name} ${state.lastTouch ? state.lastTouch.number : SHIRT_NUMBERS[4]}`;
    state.phase = 'goal';
    state.goalTimer = GOAL_CELEBRATION;
    state.crowdExcite = 1;
    state.log.push(`${minute()}' GOAL — ${TEAMS[team].short} ${state.score[0]}-${state.score[1]}`);
    return EVENT_GOAL | EVENT_WHISTLE;
  }

  function movePlayer(p, tx, ty, dt, sprint) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const wantSprint = sprint && p.stamina > PLAYER.staminaSprintMin;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    p.sprinting = wantSprint && d > 12;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    const ax = (dx / d) * PLAYER.accel; const ay = (dy / d) * PLAYER.accel;
    p.vx += ax * dt; p.vy += ay * dt;
    const v = Math.hypot(p.vx, p.vy);
    if (v > speed) { p.vx = (p.vx / v) * speed; p.vy = (p.vy / v) * speed; }
    if (v > 12) p.face = Math.atan2(p.vy, p.vx);
  }

  function stepPlayer(p, dt) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    // Players stay on the pitch; only the ball may enter the net.
    p.x = clamp(p.x, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
    p.y = clamp(p.y, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
    // Shirts never stack: push overlapping players apart.
    for (const other of state.players) {
      if (other === p) continue;
      const d = dist(p.x, p.y, other.x, other.y);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = (p.x - other.x) / d; const ny = (p.y - other.y) / d;
        p.x += nx * push; p.y += ny * push;
        other.x -= nx * push; other.y -= ny * push;
      }
    }
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  }

  // Where an AI shirt wants to be, given the ball. Returns [x, y, sprint].
  function aiTarget(p) {
    const ball = state.ball;
    const myGoalX = ownGoalX(p.team);
    const attackX = attackGoalX(p.team);
    const weHaveIt = state.carrier !== null && state.carrier.team === p.team;
    const theyHaveIt = state.carrier !== null && state.carrier.team !== p.team;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);

    if (p.role === 'GK') {
      // On the goal line, tracking the ball's height; rush out only for a ball
      // rolling slowly toward the keeper, and dive at a fast shot.
      const guardX = myGoalX + (TEAMS[p.team].attackDir === 1 ? 26 : -26);
      const guardY = clamp(ball.y, PITCH.cy - GOAL.mouth / 2 + 8, PITCH.cy + GOAL.mouth / 2 - 8);
      const ballComing = ballSpeed > 200 && Math.sign(ball.vx) === -TEAMS[p.team].attackDir
        && Math.abs(ball.x - myGoalX) < 360;
      if (ballComing) {
        // Dive at where the ball will cross the goal line, not where it is now.
        const tCross = Math.abs(ball.x - myGoalX) / Math.max(60, Math.abs(ball.vx));
        const crossY = clamp(ball.y + ball.vy * tCross, PITCH.top + 20, PITCH.bottom - 20);
        return [myGoalX + (TEAMS[p.team].attackDir === 1 ? 24 : -24), crossY, true];
      }
      if (ball.z < 10 && ballSpeed < 260 && dist(p.x, p.y, ball.x, ball.y) < 130) {
        return [ball.x, ball.y, false];
      }
      return [guardX, guardY, false];
    }

    if (state.carrier === p) {
      if (p.role === 'GK') {
        // A keeper who has the ball distributes it: they never dribble upfield.
        return [p.x, p.y, false];
      }
      // Dribble up the pitch: push toward the goal the team attacks, drifting
      // toward the middle, sprinting when there is open grass ahead.
      const ahead = p.x + TEAMS[p.team].attackDir * 140;
      let nearestOpp = Infinity;
      for (const opp of state.players) {
        if (opp.team !== p.team) nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, p.x, p.y));
      }
      return [clamp(ahead, PITCH.left + 30, PITCH.right - 30),
        clamp(p.y + (PITCH.cy - p.y) * 0.25, PITCH.top + 30, PITCH.bottom - 30),
        nearestOpp > 70];
    }

    if (state.carrier === null) {
      // Loose ball: the nearest shirt of each team chases it.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team === p.team && mate !== p && mate.role !== 'GK'
          && dist(mate.x, mate.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) nearest = false;
      }
      if (nearest) return [ball.x, ball.y, ballSpeed < 200];
      // The rest fall back toward their shape, goal-side of the ball.
      const backX = clamp(ball.x - TEAMS[p.team].attackDir * 90, PITCH.left + 40, PITCH.right - 40);
      return [clamp(p.homeX * 0.6 + backX * 0.4, PITCH.left + 30, PITCH.right - 30), p.homeY, false];
    }

    if (weHaveIt) {
      if (p.role === 'FW') {
        // Make a run: push up the pitch into the space behind the defence.
        return [clamp(attackX - TEAMS[p.team].attackDir * randomFixed(p, 60, 150), PITCH.left + 40, PITCH.right - 40),
          clamp(p.homeY + (ball.y - PITCH.cy) * 0.35, PITCH.top + 30, PITCH.bottom - 30), true];
      }
      if (p.role === 'MF') {
        return [clamp(ball.x + TEAMS[p.team].attackDir * 120, PITCH.left + 50, PITCH.right - 50),
          clamp(PITCH.cy + (ball.y - PITCH.cy) * 0.55, PITCH.top + 40, PITCH.bottom - 40), false];
      }
      // Defenders hold their shape, goal-side of the ball.
      return [clamp(Math.min(p.homeX + 70, ball.x - TEAMS[p.team].attackDir * 60), PITCH.left + 30, PITCH.right - 30), p.homeY, false];
    }

    if (theyHaveIt) {
      // Press: the two nearest outfield shirts close the carrier down; the rest
      // drop goal-side and mark the nearest opponent.
      const carrier = state.carrier;
      const dCarrier = dist(p.x, p.y, carrier.x, carrier.y);
      let pressRank = 0;
      for (const mate of state.players) {
        if (mate.team === p.team && mate.role !== 'GK' && mate !== p
          && dist(mate.x, mate.y, carrier.x, carrier.y) < dCarrier) pressRank += 1;
      }
      if (pressRank < 2) {
        const t = 0.22;
        return [carrier.x + carrier.vx * t, carrier.y + carrier.vy * t, true];
      }
      let mark = null; let markD = Infinity;
      for (const opp of state.players) {
        if (opp.team === p.team || opp === carrier) continue;
        const d = dist(p.x, p.y, opp.x, opp.y);
        if (d < markD) { markD = d; mark = opp; }
      }
      if (mark) {
        const gx = (mark.x + myGoalX) / 2; const gy = (mark.y + PITCH.cy) / 2;
        return [clamp(gx, PITCH.left + 30, PITCH.right - 30), clamp(gy, PITCH.top + 30, PITCH.bottom - 30), false];
      }
      return [p.homeX, p.homeY, false];
    }
    return [p.homeX, p.homeY, false];
  }

  // A stable per-player offset so runs do not all pick the same spot each frame.
  function randomFixed(p, min, max) {
    const seed = (p.team * 5 + p.index) * 2654435761 % 1000 / 1000;
    return min + seed * (max - min);
  }

  function aiAct(p, dt) {
    // The AI carrier shoots when it is in range and the lane is clear, and
    // passes when a defender is breathing down its neck. Never shoots during
    // the kick-off guard: a kick-off is built from, not blasted at the goal.
    if (state.carrier !== p || p.kickCooldown > 0) return 0;
    const goalX = attackGoalX(p.team);
    const dGoal = dist(p.x, p.y, goalX, PITCH.cy);
    let nearestOpp = Infinity;
    for (const opp of state.players) {
      if (opp.team !== p.team) nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, p.x, p.y));
    }
    if (p.role === 'GK') {
      const target = bestPassTarget(p);
      if (target) { passBall(p, target); return EVENT_KICK; }
      return 0;
    }
    if (nearestOpp < 34 && random.next() < 0.75) {
      const target = bestPassTarget(p);
      if (target) { passBall(p, target); return EVENT_KICK; }
    }
    if (state.kickoffGuard > 0) return 0;
    if (dGoal < 180) { shootBall(p); return EVENT_KICK; }
    if (dGoal < 230 && nearestOpp > 45) { shootBall(p); return EVENT_KICK; }
    if (dGoal < 400 && nearestOpp > 60 && random.next() < 0.04) { shootBall(p); return EVENT_KICK; }
    return 0;
  }

  function trapBall() {
    // A slow, low ball is trapped by the nearest shirt inside the trap radius.
    if (state.carrier !== null || state.ball.z > 14) return 0;
    const speed = Math.hypot(state.ball.vx, state.ball.vy);
    // A keeper gets a glove on a fast ball: deflect it away from the goal
    // instead of letting every hard shot through. Only a ball actually flying
    // at the keeper's goal counts as a save — a pass across the face is not one.
    if (speed > 200 && state.ball.z < 55) {
      for (const p of state.players) {
        if (p.role !== 'GK') continue;
        if (Math.sign(state.ball.vx) !== -TEAMS[p.team].attackDir) continue;
        if (Math.abs(state.ball.y - PITCH.cy) > GOAL.mouth / 2 + 70) continue;
        if (dist(p.x, p.y, state.ball.x, state.ball.y) < 46) {
          const away = TEAMS[p.team].attackDir;
          const angle = (away > 0 ? 0 : Math.PI) + random.range(-0.7, 0.7);
          state.ball.vx = Math.cos(angle) * 340;
          state.ball.vy = Math.sin(angle) * 340;
          state.ball.vz = 170;
          state.stats.saves[p.team] += 1;
          state.crowdExcite = Math.max(state.crowdExcite, 0.55);
          return EVENT_SAVE;
        }
      }
      // An outfield shirt throws a body in the way of a shot: the ball is
      // blocked, not trapped, and play goes on.
      if (speed > 380) {
        for (const p of state.players) {
          if (p.role === 'GK') continue;
          if (state.lastTouch && p.team === state.lastTouch.team) continue;
          if (Math.sign(state.ball.vx) !== -TEAMS[p.team].attackDir) continue;
          if (dist(p.x, p.y, state.ball.x, state.ball.y) < 18) {
            const angle = Math.atan2(state.ball.vy, state.ball.vx) + random.range(-0.9, 0.9);
            state.ball.vx = Math.cos(angle) * speed * 0.35;
            state.ball.vy = Math.sin(angle) * speed * 0.35;
            state.ball.vz = 120;
            state.crowdExcite = Math.max(state.crowdExcite, 0.4);
            return 0;
          }
        }
      }
    }
    if (speed > 520) return 0;
    let best = null; let bestD = TRAP_RADIUS;
    for (const p of state.players) {
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best) return 0;
    state.carrier = best;
    if (speed > 380 && best.role === 'GK') {
      state.stats.saves[best.team] += 1;
      state.crowdExcite = Math.max(state.crowdExcite, 0.5);
      return EVENT_SAVE;
    }
    return 0;
  }

  function stealBall(dt) {
    // A defender glued to the carrier wins the ball: pressing pays.
    if (state.carrier === null) return;
    const carrier = state.carrier;
    for (const opp of state.players) {
      if (opp.team === carrier.team) continue;
      if (dist(opp.x, opp.y, carrier.x, carrier.y) < 16 && opp.kickCooldown <= 0) {
        opp.pressTime += dt;
        if (opp.pressTime > 0.55 || random.next() < dt * 1.0) {
          state.carrier = opp;
          opp.pressTime = 0;
          opp.kickCooldown = 0.25;
          if (opp.team === 0) switchControl();
          return;
        }
      } else {
        opp.pressTime = Math.max(0, opp.pressTime - dt * 2);
      }
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (state.carrier) {
      const c = state.carrier;
      ball.x = c.x + Math.cos(c.face) * DRIBBLE_GAP;
      ball.y = c.y + Math.sin(c.face) * DRIBBLE_GAP;
      ball.z = 0; ball.vx = c.vx; ball.vy = c.vy; ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;
    if (ball.z > 0) ball.vz -= BALL.gravity * dt;
    if (ball.z < 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) * 0.25; }
    const friction = Math.max(0, 1 - BALL.friction * dt * (ball.z > 2 ? 0.25 : 1));
    ball.vx *= friction; ball.vy *= friction;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) { ball.vx *= BALL.maxSpeed / speed; ball.vy *= BALL.maxSpeed / speed; }

    const inMouth = ball.y > PITCH.cy - GOAL.mouth / 2 && ball.y < PITCH.cy + GOAL.mouth / 2;
    // Goal: the ball crosses a goal line inside the mouth, low enough to count.
    if (ball.x < PITCH.left && inMouth && ball.z < 55) return scoreGoal(1);
    if (ball.x > PITCH.right && inMouth && ball.z < 55) return scoreGoal(0);
    // The net catches a goal-bound ball that missed the mouth's height, and the
    // walls bounce everything else back into play: a street-derby pitch.
    if (ball.x < PITCH.left - GOAL.depth) { ball.x = PITCH.left - GOAL.depth; ball.vx = Math.abs(ball.vx) * 0.4; }
    if (ball.x > PITCH.right + GOAL.depth) { ball.x = PITCH.right + GOAL.depth; ball.vx = -Math.abs(ball.vx) * 0.4; }
    if (ball.x < PITCH.left && !inMouth) { ball.x = PITCH.left; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH.right && !inMouth) { ball.x = PITCH.right; ball.vx = -Math.abs(ball.vx) * 0.55; }
    if (ball.y < PITCH.top) { ball.y = PITCH.top; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH.bottom) { ball.y = PITCH.bottom; ball.vy = -Math.abs(ball.vy) * 0.55; }
    return 0;
  }

  function step(dt, input, demo) {
    let events = 0;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      state.crowdExcite = Math.max(0.55, state.crowdExcite - dt * 0.25);
      if (state.goalTimer <= 0) {
        if (state.timeLeft <= 0) { state.phase = 'over'; return EVENT_OVER | EVENT_WHISTLE; }
        resetPositions(1 - state.goalTeam);
        state.phase = 'play';
        state.goalTeam = -1;
        if (!demo) switchControl();
      }
      return 0;
    }
    if (state.phase !== 'play') {
      // Title screen: the world idles, shirts drifting in formation.
      for (const p of state.players) {
        const sway = Math.sin(p.wobble + state.timeLeft) * 6;
        p.x = p.homeX + sway * 0.2; p.y = p.homeY + Math.cos(p.wobble) * 4;
      }
      return 0;
    }

    state.timeLeft -= dt;
    state.kickoffGuard = Math.max(0, state.kickoffGuard - dt);
    state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.12);

    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      if (p === controlled && !demo) {
        const mx = input?.moveX ?? 0; const my = input?.moveY ?? 0;
        const len = Math.hypot(mx, my);
        if (len > 0.01) {
          movePlayer(p, p.x + (mx / Math.max(1, len)) * 60, p.y + (my / Math.max(1, len)) * 60, dt, input?.sprint);
          p.face = Math.atan2(my, mx);
        } else {
          p.vx *= 0.86; p.vy *= 0.86;
          p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
        }
        if (state.carrier === p && p.kickCooldown <= 0) {
          if (input?.shoot && state.kickoffGuard <= 0) events |= shootBall(p, input.aimY);
          else if (input?.pass) {
            const target = bestPassTarget(p);
            if (target) events |= passBall(p, target);
          }
        }
      } else {
        const [tx, ty, sprint] = aiTarget(p);
        movePlayer(p, tx, ty, dt, sprint);
        events |= aiAct(p, dt);
      }
      stepPlayer(p, dt);
    }

    // The keeper gets a glove on the ball before the line is crossed.
    events |= trapBall();
    events |= stepBall(dt);
    stealBall(dt);

    if (state.carrier && state.carrier.team === 0 && state.players[state.controlled] !== state.carrier && !demo) {
      // Our team won the ball back with another shirt: hand the human that shirt.
      const dControlled = dist(state.players[state.controlled].x, state.players[state.controlled].y, state.ball.x, state.ball.y);
      const dCarrier = dist(state.carrier.x, state.carrier.y, state.ball.x, state.ball.y);
      if (dCarrier < dControlled - 30) switchControl();
    }

    if (state.timeLeft <= 0 && state.phase === 'play') {
      state.timeLeft = 0;
      state.phase = 'over';
      state.log.push(`FT — ${TEAMS[0].short} ${state.score[0]}-${state.score[1]} ${TEAMS[1].short}`);
      return events | EVENT_OVER | EVENT_WHISTLE;
    }
    return events;
  }

  function reset() {
    state.timeLeft = MATCH_SECONDS;
    state.score = [0, 0];
    state.phase = 'title';
    state.goalTimer = 0; state.goalTeam = -1; state.goalScorer = '';
    state.carrier = null; state.lastTouch = null;
    state.crowdExcite = 0;
    state.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    state.log = [];
    resetPositions(0);
    state.controlled = 4;
  }

  function startMatch() {
    reset();
    state.phase = 'play';
    state.log.push(`KO — ${TEAMS[0].name} vs ${TEAMS[1].name}`);
  }

  function selectAt(x, y) {
    // Clicking a teammate hands the human that shirt.
    let best = null; let bestD = 44;
    for (let index = 0; index < 5; index += 1) {
      const p = state.players[index];
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = index; }
    }
    if (best !== null) state.controlled = best;
    return best !== null;
  }

  function cycleControl() {
    // Tab: hand the human the next-nearest outfield shirt to the ball.
    const order = [1, 2, 3, 4]
      .map((i) => state.players[i])
      .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
    const current = order.findIndex((p) => p.index === state.controlled);
    state.controlled = order[(current + 1) % order.length].index;
  }

  reset();

  return { state, step, reset, startMatch, selectAt, cycleControl, switchControl, shootBall, passBall, bestPassTarget };
}

// A simple autopilot for the human's shirt: chase the ball, pass when pressed,
// shoot when in range. The screenshot scenes and the scripted playthroughs use
// it, so a match plays itself end to end with no human at the keyboard.
export function autopilotInput(world, teamId) {
  const s = world.state;
  const controlled = s.players[s.controlled];
  const ball = s.ball;
  const goalX = TEAMS[teamId].attackDir === 1 ? PITCH.right : PITCH.left;
  const input = { moveX: 0, moveY: 0, sprint: false, shoot: false, pass: false, aimY: undefined };
  if (s.phase !== 'play') return input;
  if (controlled.role === 'GK') {
    // A keeper who catches the ball distributes it at once; otherwise they
    // hold the goal line instead of chasing the play.
    if (s.carrier === controlled) { input.pass = true; return input; }
    const guardX = TEAMS[teamId].attackDir === 1 ? PITCH.left + 26 : PITCH.right - 26;
    const guardY = clamp(ball.y, PITCH.cy - GOAL.mouth / 2 + 8, PITCH.cy + GOAL.mouth / 2 - 8);
    const dx = guardX - controlled.x; const dy = guardY - controlled.y;
    const len = Math.hypot(dx, dy) || 1;
    input.moveX = dx / len; input.moveY = dy / len;
    return input;
  }
  if (s.carrier === controlled) {
    const dGoal = dist(controlled.x, controlled.y, goalX, PITCH.cy);
    let nearestOpp = Infinity;
    for (const opp of s.players) {
      if (opp.team !== teamId) nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, controlled.x, controlled.y));
    }
    // Shoot first when in range — even under pressure — and only lay the ball
    // off when a defender is right on top of the carrier.
    if (s.kickoffGuard <= 0 && dGoal < 220) { input.shoot = true; return input; }
    if (nearestOpp < 26) { input.pass = true; return input; }
    const dx = goalX - controlled.x; const dy = PITCH.cy - controlled.y;
    const len = Math.hypot(dx, dy) || 1;
    input.moveX = dx / len; input.moveY = dy / len; input.sprint = controlled.stamina > 30;
    return input;
  }
  // Chase the ball, or hold goal-side shape when a teammate has it.
  const target = s.carrier && s.carrier.team === teamId
    ? { x: clamp(controlled.homeX + (ball.x - PITCH.cx) * 0.3, PITCH.left + 30, PITCH.right - 30), y: controlled.homeY }
    : ball;
  const dx = target.x - controlled.x; const dy = target.y - controlled.y;
  const len = Math.hypot(dx, dy) || 1;
  input.moveX = dx / len; input.moveY = dy / len;
  input.sprint = len > 90 && controlled.stamina > 25;
  return input;
}

export { STEP };
