// Derby Senja — the match itself: state, physics, AI, goals and the clock.
// One job: everything that happens on the pitch. No drawing, no keyboard,
// no mouse, no sound here, so a plain Node script can run whole matches.

import {
  BALL_FRICTION, BALL_GRAVITY, BALL_RADIUS, CROWD_COLORS, FORMATION,
  GOAL, MATCH_MINUTES, MATCH_SECONDS, PITCH, PITCH_CENTER, PLAYER_RADIUS,
  SHOOT_LOCKOUT, SHOOT_RANGE, SHOT_SPEED, PASS_SPEED, SPRINT_SPEED,
  SQUADS, STAMINA_DRAIN, STAMINA_MAX, STAMINA_MIN_SPRINT, STAMINA_REGEN,
  STEAL_TIME, STEP, TEAMS, TRAP_RADIUS, TRAP_SPEED, VIEW, WALK_SPEED,
  KEEPER_DIVE_SPEED,
} from './config.js';
import { bell, mulberry32, range } from './random.js';

export const PHASES = ['title', 'play', 'goal', 'paused', 'end'];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function formationSpot(team, roleIndex) {
  const f = FORMATION[roleIndex];
  const fx = TEAMS[team].attack === 1 ? f.x : 1 - f.x;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + f.y * PITCH.height,
  };
}

function makePlayer(team, roleIndex, rng) {
  const def = SQUADS[team][roleIndex];
  const spot = formationSpot(team, roleIndex);
  return {
    team, roleIndex, role: def.role, name: def.name, number: def.number,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    fx: TEAMS[team].attack, fy: 0, // facing
    stamina: STAMINA_MAX,
    pressTime: 0, // how long this shirt has stayed glued to the carrier
    dive: null, // { x, y } target while the keeper dives
    diveErr: 0, // the keeper's read error on this dive, set when it starts
    diveTime: 0,
    shootCooldown: 0,
    homeX: spot.x, homeY: spot.y,
  };
}

function makeCrowd(rng) {
  const dots = [];
  const margin = 26;
  const put = (x0, x1, y0, y1, count) => {
    for (let i = 0; i < count; i++) {
      dots.push({
        x: range(rng, x0, x1), y: range(rng, y0, y1),
        color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
        phase: rng() * Math.PI * 2,
        size: range(rng, 2.5, 4.5),
      });
    }
  };
  // Stands wrap the pitch on all four sides; the scoreboard sits top-centre.
  put(margin, VIEW.width - margin, 6, PITCH.y - 14, 110);
  put(margin, VIEW.width - margin, PITCH.y + PITCH.height + 14, VIEW.height - 6, 110);
  put(6, PITCH.x - 14, PITCH.y, PITCH.y + PITCH.height, 60);
  put(PITCH.x + PITCH.width + 14, VIEW.width - 6, PITCH.y, PITCH.y + PITCH.height, 60);
  return dots;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng,
    time: 0,
    phase: 'title',
    phaseT: 0,
    clock: MATCH_SECONDS, // counts down from 02:00
    score: [0, 0],
    stats: [
      { shots: 0, passes: 0, saves: 0 },
      { shots: 0, passes: 0, saves: 0 },
    ],
    goalLog: [], // { minute, team, scorer }
    players: [],
    ball: { x: PITCH_CENTER.x, y: PITCH_CENTER.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null },
    controlled: 4, // Arka, the Senja striker, starts on the ball
    shootLockout: 0,
    passCooldown: 0, // seconds until an outfield shirt may pass again
    ballHeldTime: 0, // seconds the current carrier has held the ball
    banner: null, // { team, scorer, minute, score }
    crowdExcite: 0,
    crowd: makeCrowd(rng),
    events: [], // drained by the shell each frame: 'kick' | 'goal' | 'save' | 'whistle' | 'steal'
    lastTouch: 0,
    lastTouchPlayer: null, // the shirt that last kicked, passed or trapped the ball
  };
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 5; i++) world.players.push(makePlayer(team, i, rng));
  }
  resetPositions(world, 0);
  world.ball.owner = world.players[4]; // Senja kick off
  return world;
}

export function matchMinute(world) {
  const played = MATCH_SECONDS - Math.max(0, world.clock);
  return Math.min(MATCH_MINUTES, 1 + Math.floor((played / MATCH_SECONDS) * MATCH_MINUTES));
}

export function clockText(world) {
  const t = Math.max(0, Math.ceil(world.clock));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function goalTarget(team) {
  // The goal the team attacks: its centre on the goal line.
  return {
    x: TEAMS[team].attack === 1 ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH_CENTER.y,
  };
}

export function ownGoal(team) {
  return {
    x: TEAMS[team].attack === 1 ? PITCH.x : PITCH.x + PITCH.width,
    y: PITCH_CENTER.y,
  };
}

function resetPositions(world, kickingTeam) {
  for (const p of world.players) {
    const spot = formationSpot(p.team, p.roleIndex);
    // The kick-off striker stands on the ball; everyone else takes their spot.
    if (p.team === kickingTeam && p.role === 'FW') {
      p.x = PITCH_CENTER.x - TEAMS[p.team].attack * 26;
      p.y = PITCH_CENTER.y;
    } else {
      p.x = spot.x;
      p.y = spot.y;
    }
    p.vx = 0; p.vy = 0;
    p.fx = TEAMS[p.team].attack; p.fy = 0;
    p.pressTime = 0; p.dive = null; p.diveTime = 0; p.shootCooldown = 0;
    p.stamina = STAMINA_MAX;
  }
  const b = world.ball;
  b.x = PITCH_CENTER.x; b.y = PITCH_CENTER.y; b.z = 0;
  b.vx = 0; b.vy = 0; b.vz = 0;
}

export function kickoff(world, kickingTeam) {
  resetPositions(world, kickingTeam);
  world.ball.owner = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  world.lastTouch = kickingTeam;
  world.shootLockout = SHOOT_LOCKOUT;
  world.phase = 'play';
  world.phaseT = 0;
  world.banner = null;
  autoSwitch(world);
}

// The controlled shirt is the Senja outfield shirt nearest the ball.
// The goalkeeper is never auto-selected.
export function autoSwitch(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) world.controlled = world.players.indexOf(best);
}

export function switchControlled(world) {
  const outfield = world.players.filter((p) => p.team === 0 && p.role !== 'GK');
  outfield.sort((a, b) =>
    dist(a.x, a.y, world.ball.x, world.ball.y) - dist(b.x, b.y, world.ball.x, world.ball.y));
  const current = world.players[world.controlled];
  const idx = outfield.indexOf(current);
  const next = outfield[(idx + 1) % outfield.length];
  world.controlled = world.players.indexOf(next);
}

function ballOwnerTeam(world) {
  return world.ball.owner ? world.ball.owner.team : null;
}

// ---- shooting and passing ----

function shoot(world, player, aimY) {
  const b = world.ball;
  if (world.shootLockout > 0 || b.owner !== player || b.z > 0.5) return false;
  const target = goalTarget(player.team);
  const ty = aimY === undefined
    ? target.y + bell(world.rng) * 34
    : clamp(aimY, target.y - GOAL.mouth / 2 + 8, target.y + GOAL.mouth / 2 - 8);
  const dx = target.x - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  // Spread grows with distance: long shots miss more.
  const spread = (0.008 + (d / 3000)) * bell(world.rng);
  const angle = Math.atan2(dy, dx) + spread;
  b.vx = Math.cos(angle) * SHOT_SPEED;
  b.vy = Math.sin(angle) * SHOT_SPEED;
  // Rise off the grass, but arrive low: the lift scales with the distance
  // so the ball is under the bar when it reaches the goal line.
  b.vz = 140 + d * 0.28 + world.rng() * 30;
  b.owner = null;
  player.shootCooldown = 0.8;
  world.stats[player.team].shots += 1;
  world.lastTouch = player.team;
  world.lastTouchPlayer = player;
  world.events.push('kick');
  return true;
}

function bestPassTarget(world, player) {
  const goal = goalTarget(player.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player) continue;
    const forward = (mate.x - player.x) * TEAMS[player.team].attack;
    const d = dist(player.x, player.y, mate.x, mate.y);
    if (d < 40 || d > 520) continue;
    // Openness: distance to the nearest opponent.
    let nearestOpp = Infinity;
    for (const opp of world.players) {
      if (opp.team === player.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, opp.x, opp.y));
    }
    const score = forward * 1.1 + Math.min(nearestOpp, 160) * 0.9 - d * 0.35;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function passBall(world, player) {
  const b = world.ball;
  if (b.owner !== player || b.z > 0.5) return false;
  const target = bestPassTarget(world, player);
  if (!target) return false;
  // Lead the receiver so the pass travels to where they will be.
  const tx = target.x + target.vx * 0.28;
  const ty = target.y + target.vy * 0.28;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = Math.min(PASS_SPEED, 240 + d * 0.55);
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = 55 + world.rng() * 40;
  b.owner = null;
  world.stats[player.team].passes += 1;
  world.lastTouch = player.team;
  world.lastTouchPlayer = player;
  if (player.role !== 'GK') world.passCooldown = 0.9;
  world.events.push('kick');
  return true;
}

// ---- movement decisions: one function drives AI shirts and the autopilot ----
// Returns { mx, my, sprint, shoot, pass, aimY } for a player this step.

function decideMove(world, p) {
  const b = world.ball;
  const goal = goalTarget(p.team);
  const own = ownGoal(p.team);
  const ownerTeam = ballOwnerTeam(world);
  const out = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, aimY: undefined };

  const moveToward = (x, y, sprint) => {
    const d = dist(p.x, p.y, x, y);
    if (d < 6) return;
    out.mx = (x - p.x) / d;
    out.my = (y - p.y) / d;
    out.sprint = !!sprint && d > 60;
  };

  if (p.role === 'GK') {
    // The keeper guards the line between the ball and the goal, and dives
    // at fast shots: predict where the ball crosses the goal line.
    const gx = own.x + (TEAMS[p.team].attack === 1 ? 14 : -14);
    // A carrier dribbling at the goal gets rushed: meet them before the
    // line, or they will simply walk the ball in.
    const carrier = b.owner && b.owner.team !== p.team ? b.owner : null;
    if (carrier && dist(carrier.x, carrier.y, own.x, PITCH_CENTER.y) < 165) {
      moveToward(carrier.x, carrier.y, true);
      p.dive = null;
      return out;
    }
    if (b.owner === null && Math.abs(b.vx) > 300) {
      const towardGoal = (p.team === 0 && b.vx < 0) || (p.team === 1 && b.vx > 0);
      if (towardGoal) {
        const t = (own.x - b.x) / b.vx;
        if (t > 0 && t < 0.9) {
          const crossY = b.y + b.vy * t;
          if (Math.abs(crossY - PITCH_CENTER.y) < GOAL.mouth / 2 + 55 && b.z < 46) {
            // The dive reads the shot, not perfectly: a placed far-post
            // shot can still beat the keeper.
            if (!p.dive) p.diveErr = (world.rng() - 0.5) * 80;
            const diveY = clamp(crossY + (p.diveErr || 0), PITCH_CENTER.y - 95, PITCH_CENTER.y + 95);
            moveToward(gx + (TEAMS[p.team].attack === 1 ? -6 : 6), diveY, true);
            p.dive = { x: gx, y: diveY };
            p.diveTime = 0.55;
            return out;
          }
        }
      }
    }
    p.dive = null;
    // Step out when the ball is close, hold the line when it is far.
    const ballDist = dist(p.x, p.y, b.x, b.y);
    const hold = clamp((b.x - own.x) * TEAMS[p.team].attack, 0, 130);
    const gx2 = own.x + TEAMS[p.team].attack * (10 + hold * 0.45);
    const gy = clamp(PITCH_CENTER.y + (b.y - PITCH_CENTER.y) * 0.45, PITCH_CENTER.y - 85, PITCH_CENTER.y + 85);
    moveToward(gx2, gy, ballDist < 130);
    return out;
  }

  if (b.owner === p) {
    // The carrier dribbles at goal, shoots in range, passes when pressed.
    const dGoal = dist(p.x, p.y, goal.x, goal.y);
    const nearestOpp = nearestOpponent(world, p);
    if (nearestOpp && nearestOpp.d < 42 && world.ballHeldTime > 0.4 && world.passCooldown <= 0) {
      out.pass = true;
    }
    if (dGoal < SHOOT_RANGE && world.shootLockout <= 0 && p.shootCooldown <= 0) {
      // Aim at the far post from the keeper.
      const keeper = world.players.find((q) => q.team !== p.team && q.role === 'GK');
      const farSide = keeper.y > PITCH_CENTER.y ? -1 : 1;
      out.aimY = PITCH_CENTER.y + farSide * (GOAL.mouth / 2 - 34);
      out.shoot = true;
      return out;
    }
    // Curve around the nearest defender instead of running straight into them.
    let tx = goal.x;
    let ty = goal.y;
    if (nearestOpp && nearestOpp.d < 70) {
      const side = (p.y - nearestOpp.player.y) >= 0 ? 1 : -1;
      ty = clamp(p.y + side * 55, PITCH.y + 24, PITCH.y + PITCH.height - 24);
      tx = p.x + TEAMS[p.team].attack * 120;
    }
    moveToward(tx, ty, dGoal > 120);
    return out;
  }

  if (ownerTeam === p.team) {
    // Off the ball, support: hold a spot ahead of the play, shifted by the ball.
    const spot = formationSpot(p.team, p.roleIndex);
    const shift = (b.x - PITCH_CENTER.x) * 0.35;
    const sx = clamp(spot.x + shift * TEAMS[p.team].attack, PITCH.x + 30, PITCH.x + PITCH.width - 30);
    const sy = clamp(spot.y + (b.y - PITCH_CENTER.y) * 0.4, PITCH.y + 30, PITCH.y + PITCH.height - 30);
    moveToward(sx, sy, false);
    return out;
  }

  // Defending: the two nearest outfield shirts press the carrier; the rest
  // drop goal-side between the ball and their own goal.
  const carrier = b.owner;
  const pressers = world.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y))
    .slice(0, 2);
  if (pressers.includes(p)) {
    const tx = carrier ? carrier.x + carrier.vx * 0.12 : b.x;
    const ty = carrier ? carrier.y + carrier.vy * 0.12 : b.y;
    moveToward(tx, ty, true);
  } else if (b.owner === null) {
    moveToward(b.x, b.y, true); // loose ball: everyone converges
  } else {
    const spot = formationSpot(p.team, p.roleIndex);
    const gx = own.x + TEAMS[p.team].attack * 150;
    moveToward((spot.x + gx) / 2 + (b.x - PITCH_CENTER.x) * 0.15, clamp((spot.y + b.y) / 2, PITCH.y + 30, PITCH.y + PITCH.height - 30), false);
  }
  return out;
}

function nearestOpponent(world, p) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) { bestD = d; best = q; }
  }
  return best ? { player: best, d: bestD } : null;
}

// The autopilot plays the controlled shirt the way the AI would, so the
// screenshots and the Node playthrough both show real football.
export function autopilot(world, player) {
  return decideMove(world, player);
}

// ---- the fixed step ----

export function stepWorld(world, input, dt) {
  world.time += dt;
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.35);
  if (world.phase === 'title' || world.phase === 'paused' || world.phase === 'end') return;
  if (world.phase === 'goal') {
    world.phaseT -= dt;
    if (world.phaseT <= 0) kickoff(world, 1 - world.banner.team);
    return;
  }
  if (world.phase !== 'play') return;

  world.clock -= dt;
  if (world.shootLockout > 0) world.shootLockout -= dt;
  if (world.passCooldown > 0) world.passCooldown -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'end';
    world.events.push('whistle');
    return;
  }

  const controlled = world.players[world.controlled];

  // Two phases, so no shirt moves on fresher information than another:
  // every decision is taken from the same snapshot, then all move at once.
  const moves = world.players.map((p) => {
    if (p === controlled && input) {
      return {
        mx: input.mx, my: input.my, sprint: input.sprint,
        shoot: input.shoot, pass: input.pass, aimY: input.aimY,
      };
    }
    return decideMove(world, p);
  });

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const move = moves[i];
    if (p.shootCooldown > 0) p.shootCooldown -= dt;
    if (move.shoot && world.ball.owner === p) shoot(world, p, move.aimY);
    if (move.pass && world.ball.owner === p) passBall(world, p);

    // Stamina: sprint drains it, anything else regrows it.
    const wantSprint = move.sprint && p.stamina > STAMINA_MIN_SPRINT && (move.mx !== 0 || move.my !== 0);
    if (wantSprint) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
    else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);

    const speed = wantSprint ? SPRINT_SPEED : WALK_SPEED;
    // Dribbling slows a shirt down: that is what lets a presser catch them.
    const carrying = world.ball.owner === p;
    const runSpeed = carrying ? speed * 0.9 : speed;
    const mag = Math.hypot(move.mx, move.my);
    if (mag > 0.01) {
      p.vx = (move.mx / mag) * runSpeed;
      p.vy = (move.my / mag) * runSpeed;
      p.fx = move.mx / mag;
      p.fy = move.my / mag;
    } else {
      p.vx = 0;
      p.vy = 0;
    }
    // Keepers dive faster than they run.
    if (p.dive && p.diveTime > 0) {
      const d = dist(p.x, p.y, p.dive.x, p.dive.y);
      if (d > 4) {
        p.vx = ((p.dive.x - p.x) / d) * KEEPER_DIVE_SPEED;
        p.vy = ((p.dive.y - p.y) / d) * KEEPER_DIVE_SPEED;
      }
      p.diveTime -= dt;
      if (p.diveTime <= 0) p.dive = null;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.width - PLAYER_RADIUS);
    p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.height - PLAYER_RADIUS);
  }

  // Shirts never overlap: push them apart.
  for (let i = 0; i < world.players.length; i++) {
    for (let j = i + 1; j < world.players.length; j++) {
      const a = world.players[i];
      const b = world.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  stepBall(world, dt, input);
  world.ballHeldTime = world.ball.owner ? world.ballHeldTime + dt : 0;

  // The goalkeeper distributes at once when they catch it: never dribble upfield.
  const owner = world.ball.owner;
  if (owner && owner.role === 'GK') passBall(world, owner);
}

function stepBall(world, dt, input) {
  const b = world.ball;
  const prevOwnerTeam = ballOwnerTeam(world);

  if (b.owner) {
    // The carrier dribbles the ball a step ahead of their boots.
    b.x = b.owner.x + b.owner.fx * 18;
    b.y = b.owner.y + b.owner.fy * 18;
    b.z = 0;
    b.vx = b.owner.vx;
    b.vy = b.owner.vy;
    b.vz = 0;
  } else {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    b.vz -= BALL_GRAVITY * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (Math.abs(b.vz) > 90) b.vz = -b.vz * 0.42;
      else b.vz = 0;
      const damp = Math.exp(-BALL_FRICTION * dt);
      b.vx *= damp;
      b.vy *= damp;
    }
    if (Math.hypot(b.vx, b.vy) < 4 && b.z === 0) { b.vx = 0; b.vy = 0; }
  }

  // Walls on all four sides, except the goal mouths, where a low ball scores.
  const cy = PITCH_CENTER.y;
  const inMouth = Math.abs(b.y - cy) < GOAL.mouth / 2;
  if (b.x < PITCH.x) {
    if (inMouth && b.z < GOAL.bar) return onGoal(world, 1); // Ombak score at the left
    b.x = PITCH.x;
    b.vx = Math.abs(b.vx) * 0.72;
    if (inMouth) b.vz = Math.abs(b.vz) * 0.5; // off the crossbar
  } else if (b.x > PITCH.x + PITCH.width) {
    if (inMouth && b.z < GOAL.bar) return onGoal(world, 0); // Senja score at the right
    b.x = PITCH.x + PITCH.width;
    b.vx = -Math.abs(b.vx) * 0.72;
    if (inMouth) b.vz = Math.abs(b.vz) * 0.5;
  }
  if (b.y < PITCH.y) { b.y = PITCH.y; b.vy = Math.abs(b.vy) * 0.72; }
  if (b.y > PITCH.y + PITCH.height) { b.y = PITCH.y + PITCH.height; b.vy = -Math.abs(b.vy) * 0.72; }

  // A slow low ball is trapped by the nearest shirt.
  if (!b.owner && b.z < 14 && Math.hypot(b.vx, b.vy) < TRAP_SPEED) {
    let best = null;
    let bestD = Infinity;
    for (const p of world.players) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best && bestD < TRAP_RADIUS) {
      b.owner = best;
      b.vx = 0; b.vy = 0; b.vz = 0;
      world.lastTouch = best.team;
      world.lastTouchPlayer = best;
      if (best.team === 0) autoSwitch(world);
    }
  }

  // Keepers block fast balls heading at their goal: a save, punched clear.
  if (!b.owner) {
    for (const keeper of world.players) {
      if (keeper.role !== 'GK') continue;
      const headingAtGoal = (keeper.team === 0 && b.vx < -160) || (keeper.team === 1 && b.vx > 160);
      if (!headingAtGoal) continue;
      const d = dist(keeper.x, keeper.y, b.x, b.y);
      if (d < PLAYER_RADIUS + BALL_RADIUS + 5 && b.z < 34) {
        const dir = TEAMS[keeper.team].attack;
        b.vx = dir * (300 + world.rng() * 140);
        b.vy = (world.rng() - 0.5) * 420;
        b.vz = 230 + world.rng() * 120;
        world.stats[keeper.team].saves += 1;
        world.crowdExcite = Math.min(1, world.crowdExcite + 0.7);
        world.events.push('save');
        break;
      }
    }
  }

  // Pressing pays: a defender glued to the carrier wins the ball.
  const carrier = b.owner;
  if (carrier && b.z === 0) {
    for (const opp of world.players) {
      if (opp.team === carrier.team) continue;
      const d = dist(opp.x, opp.y, carrier.x, carrier.y);
      if (d < PLAYER_RADIUS + BALL_RADIUS + 6) {
        opp.pressTime += dt;
        if (opp.pressTime >= STEAL_TIME) {
          b.owner = opp;
          opp.pressTime = 0;
          world.lastTouch = opp.team;
          world.lastTouchPlayer = opp;
          world.events.push('steal');
          if (opp.team === 0) autoSwitch(world);
          break;
        }
      } else {
        opp.pressTime = Math.max(0, opp.pressTime - dt * 2);
      }
    }
  }

  // Possession changed hands: control follows the ball for the home side.
  const nowTeam = ballOwnerTeam(world);
  if (prevOwnerTeam !== nowTeam && nowTeam === 0) autoSwitch(world);
  void input;
}

function onGoal(world, scoringTeam) {
  // The scorer is the shirt that last touched the ball for that team;
  // a deflection still credits the shooter, never the keeper.
  const scorerName = world.lastTouchPlayer && world.lastTouchPlayer.team === scoringTeam
    ? world.lastTouchPlayer.name
    : (world.players.find((p) => p.team === scoringTeam && p.role === 'FW') || {}).name || '—';
  world.score[scoringTeam] += 1;
  const minute = matchMinute(world);
  world.goalLog.push({ minute, team: scoringTeam, scorer: scorerName || '—' });
  world.banner = { team: scoringTeam, scorer: scorerName || '—', minute, score: [...world.score] };
  world.phase = 'goal';
  world.phaseT = 3;
  world.crowdExcite = 1;
  world.events.push('goal');
}

// ---- starting and restarting from the shell ----

export function startMatch(world) {
  world.phase = 'play';
  world.clock = MATCH_SECONDS;
  world.score = [0, 0];
  world.stats = [
    { shots: 0, passes: 0, saves: 0 },
    { shots: 0, passes: 0, saves: 0 },
  ];
  world.goalLog = [];
  world.banner = null;
  world.crowdExcite = 0;
  kickoff(world, 0);
}
