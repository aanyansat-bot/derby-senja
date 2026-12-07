// Derby Senja — everything the eye sees, painted on one canvas: the striped
// pitch and its markings, the two goals with their nets, the crowd around the
// stands, the shirts with their numbers, the ball with its shadow, and the
// scoreboard, clock and banners. No drawing decision lives anywhere else.
import { BALL, GOAL, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CROWD_SEED = 20261207;

// The crowd: fixed seats around the stands, each with its own colour, size and
// bounce phase, so the same moment always draws the same crowd.
function buildCrowd(random) {
  const seats = [];
  const rows = 3;
  const colours = ['#ffd166', '#f4f1de', '#e07a5f', '#81b29a', '#f2cc8f', '#e8e8e8', '#c084fc', '#7dd3fc'];
  function ring(x0, y0, x1, y1) {
    for (let row = 0; row < rows; row += 1) {
      const t = row / rows;
      const top = y0 + (y1 - y0) * t;
      const left = x0 + (x1 - x0) * t;
      const right = x1 - (x1 - x0) * t;
      const gap = 15;
      for (let x = left; x <= right; x += gap) {
        seats.push({ x: x + random.range(-3, 3), y: top + random.range(-2, 2), r: random.range(3.2, 5), colour: random.pick(colours), phase: random.range(0, Math.PI * 2) });
      }
    }
  }
  // Stands above and below the pitch.
  ring(PITCH.left - 60, 26, PITCH.right + 60, 84);
  ring(PITCH.left - 60, PITCH.bottom + 14, PITCH.right + 60, PITCH.bottom + 66);
  // Stands behind each goal.
  for (let row = 0; row < rows; row += 1) {
    const y = PITCH.top + 30 + row * 16;
    for (let yy = PITCH.top + 20; yy < PITCH.bottom - 10; yy += 15) {
      seats.push({ x: PITCH.left - 96 + row * 15 + random.range(-3, 3), y: yy + random.range(-2, 2), r: random.range(3.2, 5), colour: random.pick(colours), phase: random.range(0, Math.PI * 2) });
      seats.push({ x: PITCH.right + 96 - row * 15 + random.range(-3, 3), y: yy + random.range(-2, 2), r: random.range(3.2, 5), colour: random.pick(colours), phase: random.range(0, Math.PI * 2) });
    }
    void y;
  }
  return seats;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = buildCrowd(createRandom(CROWD_SEED));

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCrowd(state, now) {
    const excite = state.crowdExcite;
    for (const seat of crowd) {
      const bounce = excite > 0.05
        ? Math.abs(Math.sin(now * 9 + seat.phase)) * (4 + excite * 10)
        : Math.sin(now * 1.4 + seat.phase) * 0.8;
      ctx.fillStyle = seat.colour;
      ctx.beginPath();
      ctx.arc(seat.x, seat.y - bounce, seat.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379245';
      ctx.fillRect(PITCH.left + (i * PITCH.width) / stripes, PITCH.top, PITCH.width / stripes + 1, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.cx, PITCH.top);
    ctx.lineTo(PITCH.cx, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2); ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const edge = side === -1 ? PITCH.left : PITCH.right;
      const dir = -side;
      ctx.strokeRect(Math.min(edge, edge + dir * 150), PITCH.cy - 165, 150, 330);
      ctx.strokeRect(Math.min(edge, edge + dir * 60), PITCH.cy - 95, 60, 190);
      ctx.beginPath();
      ctx.arc(edge + dir * 108, PITCH.cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(edge + dir * 150, PITCH.cy, 62, side === -1 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === -1 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0], [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI], [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoal(side) {
    // side -1: left goal, 1: right goal. Frame plus a net the ball can be seen in.
    const edge = side === -1 ? PITCH.left : PITCH.right;
    const x0 = side === -1 ? edge - GOAL.depth : edge;
    const y0 = PITCH.cy - GOAL.mouth / 2;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + (i * GOAL.depth) / 5, y0);
      ctx.lineTo(x0 + (i * GOAL.depth) / 5, y0 + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + (i * GOAL.mouth) / 6);
      ctx.lineTo(x0 + GOAL.depth, y0 + (i * GOAL.mouth) / 6);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(edge, y0); ctx.lineTo(edge + (side === -1 ? -GOAL.depth : GOAL.depth), y0);
    ctx.lineTo(edge + (side === -1 ? -GOAL.depth : GOAL.depth), y0 + GOAL.mouth);
    ctx.lineTo(edge, y0 + GOAL.mouth);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(edge, y0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(edge, y0 + GOAL.mouth, 5, 0, Math.PI * 2); ctx.fill();
  }

  function drawPlayer(p, state, now) {
    const team = TEAMS[p.team];
    const isControlled = state.players[state.controlled] === p && state.phase === 'play';
    const isCarrier = state.carrier === p;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.75, PLAYER.radius, PLAYER.radius * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    if (isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2); ctx.stroke();
      // Stamina arc above the controlled shirt.
      const a0 = -Math.PI / 2;
      const a1 = a0 + (p.stamina / PLAYER.staminaMax) * Math.PI * 2;
      ctx.strokeStyle = p.stamina < 25 ? '#ff5d5d' : '#7CFC98';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 11, a0, a1); ctx.stroke();
      // A small marker so the eye finds its own shirt at a glance.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 20);
      ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 30);
      ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 30);
      ctx.closePath(); ctx.fill();
    }
    // Shirt: a circle in the team kit with a trim ring and a number.
    ctx.fillStyle = team.kit;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius - 1, 0, Math.PI * 2); ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER.radius - 3), p.y + Math.sin(p.face) * (PLAYER.radius - 3));
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER.radius + 4), p.y + Math.sin(p.face) * (PLAYER.radius + 4));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    if (isCarrier) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText('●', p.x, p.y - PLAYER.radius - 12);
    }
    void now;
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z;
    const scale = 1 + lift / 260;
    // Shadow stays on the grass and shrinks as the ball rises.
    ctx.fillStyle = `rgba(0,0,0,${0.35 - Math.min(0.22, lift / 900)})`;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL.radius * 0.8, BALL.radius * (1.1 - Math.min(0.4, lift / 500)), BALL.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - lift * 0.55;
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius * scale, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ball.x, by, BALL.radius * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(ball.x, by, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x - 4.5 * scale, by - 3 * scale, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ball.x + 4.5 * scale, by + 3 * scale, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  function clockText(state) {
    const total = Math.max(0, Math.ceil(state.timeLeft));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function drawScoreboard(state) {
    const w = 460; const h = 54;
    const x = (VIEW.width - w) / 2; const y = 14;
    ctx.fillStyle = 'rgba(10,16,12,0.88)';
    roundRect(x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 10); ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(TEAMS[0].short, x + 118, y + h / 2 + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(TEAMS[1].short, x + w - 118, y + h / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, x + w / 2, y + h / 2 + 1);
    // The clock sits under the score, with the match minute beside it.
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    const minute = Math.min(90, Math.floor((120 - state.timeLeft) / 120 * 90) + 1);
    ctx.fillText(`${clockText(state)}   ·   ${minute}'`, x + w / 2, y + h + 16);
  }

  function drawFooter(state) {
    ctx.textAlign = 'center';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const controlled = state.players[state.controlled];
    const stamina = Math.round(controlled.stamina);
    ctx.fillText(
      `WASD / arrows move   ·   Space shoot   ·   X pass   ·   Click: aim a shot or pick a shirt   ·   Shift sprint (stamina ${stamina})   ·   Tab switch   ·   P pause   ·   M mute`,
      VIEW.width / 2, VIEW.height - 12,
    );
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, VIEW.height / 2 - 86, VIEW.width, 132);
    ctx.textAlign = 'center';
    ctx.fillStyle = team.kit;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GOAL!', VIEW.width / 2, VIEW.height / 2 - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`${state.goalScorer}  —  ${state.score[0]}-${state.score[1]}`, VIEW.width / 2, VIEW.height / 2 + 34);
  }

  function drawTitle(state, now) {
    ctx.fillStyle = 'rgba(8,14,10,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('DERBY SENJA', VIEW.width / 2, 218);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Senja FC  vs  Ombak FC  —  a two-minute street derby under the floodlights', VIEW.width / 2, 268);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const lines = [
      'You are Senja FC (red). Chase the ball, pass it around, shoot when you are in range.',
      'Sprint with Shift, but watch your stamina — a tired shirt cannot press.',
      'Steal the ball by pressing the carrier. The keeper dives at fast shots.',
      'Most goals when the whistle blows wins the derby.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 330 + i * 32));
    const pulse = 0.65 + Math.sin(now * 3) * 0.35;
    ctx.fillStyle = `rgba(255,209,102,${pulse})`;
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press Enter or click to kick off', VIEW.width / 2, 500);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('WASD / arrows move · Space shoot · X pass · Click aims a shot · Shift sprint · Tab switch shirt', VIEW.width / 2, 540);
    void state;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,14,10,0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P or Enter to play on', VIEW.width / 2, VIEW.height / 2 + 34);
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(8,14,10,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    const [a, b] = state.score;
    const result = a > b ? 'SENJA FC WIN THE DERBY!' : b > a ? 'OMBAK FC WIN THE DERBY!' : 'A DERBY DRAW — HONOURS SHARED';
    ctx.fillStyle = a === b ? '#ffd166' : TEAMS[a > b ? 0 : 1].kit;
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(result, VIEW.width / 2, 222);
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`Senja FC  ${a}  –  ${b}  Ombak FC`, VIEW.width / 2, 292);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(
      `Shots  ${state.stats.shots[0]} – ${state.stats.shots[1]}      Passes  ${state.stats.passes[0]} – ${state.stats.passes[1]}      Saves  ${state.stats.saves[0]} – ${state.stats.saves[1]}`,
      VIEW.width / 2, 344,
    );
    const log = state.log.slice(-5);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    log.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 392 + i * 26));
    const pulse = 0.65 + Math.sin(performance.now() / 300) * 0.35;
    ctx.fillStyle = `rgba(255,209,102,${pulse})`;
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press Enter to play again', VIEW.width / 2, 552);
  }

  function draw(state, screen, now) {
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    // The ground around the pitch: dark stands floor.
    ctx.fillStyle = '#1d3320';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawCrowd(state, now);
    drawPitch();
    drawGoal(-1);
    drawGoal(1);
    // Players furthest up the pitch draw last, so nearer shirts overlap.
    const sorted = [...state.players].sort((p, q) => p.y - q.y);
    for (const p of sorted) drawPlayer(p, state, now);
    drawBall(state);
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) drawTitle(state, now);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state);
    else if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_PLAY) drawFooter(state);
  }

  return { draw };
}
