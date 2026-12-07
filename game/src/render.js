// Derby Senja — everything the eye sees, drawn on one canvas.
// One job: turn a world state into a frame. It never changes the world,
// so the same state always draws the same picture.

import {
  BALL_RADIUS, GOAL, PITCH, PITCH_CENTER, PLAYER_RADIUS, TEAMS, VIEW,
} from './config.js';
import { clockText, matchMinute } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawWorld(ctx, world) {
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawScoreboard(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'goal' && world.banner) drawGoalBanner(ctx, world);
  if (world.phase === 'paused') drawPaused(ctx);
  if (world.phase === 'end') drawFullTime(ctx, world);
  if (world.phase === 'play') drawHints(ctx);
}

function drawStands(ctx, world) {
  ctx.fillStyle = '#141a26';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Floodlight glow at dusk: warm at the top, cool at the bottom.
  const glow = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  glow.addColorStop(0, 'rgba(255, 122, 26, 0.10)');
  glow.addColorStop(0.5, 'rgba(255, 122, 26, 0)');
  glow.addColorStop(1, 'rgba(30, 144, 232, 0.08)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // The crowd: coloured dots that bounce gently, and roar after goals.
  for (const dot of world.crowd) {
    const bounce = Math.sin(world.time * 2.2 + dot.phase) * (1.6 + world.crowdExcite * 7);
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + bounce, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mown stripes, lighter where the dusk sun catches them.
  const stripes = 10;
  const sw = PITCH.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.x + i * sw, PITCH.y, sw + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CENTER.x, PITCH.y);
  ctx.lineTo(PITCH_CENTER.x, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and corner arcs on both ends.
  for (const dir of [1, -1]) {
    const edge = dir === 1 ? PITCH.x : PITCH.x + PITCH.width;
    const bx = dir === 1 ? edge : edge - 128;
    ctx.strokeRect(bx, PITCH_CENTER.y - 140, 128, 280);
    const gx = dir === 1 ? edge : edge - 56;
    ctx.strokeRect(gx, PITCH_CENTER.y - 92, 56, 184);
    ctx.beginPath();
    ctx.arc(edge, PITCH_CENTER.y - 92, 4, 0, Math.PI * 2);
    ctx.arc(edge, PITCH_CENTER.y + 92, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(dir === 1 ? edge + 88 : edge - 88, PITCH_CENTER.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
    [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2], [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const dir of [1, -1]) {
    const x0 = dir === 1 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
    const y0 = PITCH_CENTER.y - GOAL.mouth / 2;
    // Net: dark mesh with a pale frame.
    ctx.fillStyle = 'rgba(10, 20, 30, 0.55)';
    ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + (GOAL.depth / 5) * i, y0);
      ctx.lineTo(x0 + (GOAL.depth / 5) * i, y0 + GOAL.mouth);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(x0, y0 + (GOAL.mouth / 8) * i);
      ctx.lineTo(x0 + GOAL.depth, y0 + (GOAL.mouth / 8) * i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(x0, y0, GOAL.depth, GOAL.mouth);
  }
}

function drawPlayers(ctx, world) {
  const controlled = world.players[world.controlled];
  for (const p of world.players) {
    const team = TEAMS[p.team];
    const shirt = p.role === 'GK' ? team.keeperShirt : team.shirt;
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // The controlled shirt wears a white ring, a stamina arc and a marker.
    if (p === controlled && world.phase === 'play') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
      ctx.stroke();
      const frac = p.stamina / 100;
      ctx.strokeStyle = frac > 0.5 ? '#7CFC98' : frac > 0.25 ? '#ffd23f' : '#ff5a2a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 10, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 20);
      ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 30);
      ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 30);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick: where the shirt is running.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.fx * (PLAYER_RADIUS + 5), p.y + p.fy * (PLAYER_RADIUS + 5));
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.role === 'GK' && p.team === 0 ? '#3a2b00' : '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // Name tag under the controlled shirt only, so the pitch stays readable.
    if (p === controlled && world.phase === 'play') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      const label = p.name;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 10;
      roundRect(ctx, p.x - w / 2, p.y + PLAYER_RADIUS + 6, w, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, p.x, p.y + PLAYER_RADIUS + 14.5);
    }
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // The shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = Math.max(0.35, 1 - b.z / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 2, BALL_RADIUS * shadowScale + 2, 3.5 * shadowScale + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - b.z * 0.85;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x, by, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const w = 420;
  const h = 64;
  const x = VIEW.width / 2 - w / 2;
  ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
  roundRect(ctx, x, 10, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText('SEN', x + 52, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${world.score[0]} – ${world.score[1]}`, x + w / 2, 30);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillText('OMB', x + w - 52, 30);
  // Clock row: countdown and match minute together, team names at the sides.
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${clockText(world)}  ·  ${matchMinute(world)}'`, x + w / 2, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('Senja FC', x + 52, 56);
  ctx.fillText('Ombak FC', x + w - 52, 56);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.82)';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 130, 600, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('DERBY SENJA', 640, 200);
  ctx.fillStyle = '#ff8fb3';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Senja FC  vs  Ombak FC  ·  a two-minute street derby', 640, 238);
  ctx.fillStyle = '#ffffff';
  ctx.font = '17px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — move your ringed shirt    Shift — sprint (drains stamina)',
    'Space — shoot at goal (click to aim)    X — pass to a team-mate',
    'Tab — switch shirt    Click a team-mate — pick them    P — pause    M — mute',
    '',
    'Pressing defenders steal the ball. Keepers dive at fast shots.',
    'First to the final whistle wins. No kick-off goals — take your time.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 292 + i * 28));
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press Enter or click to kick off', 640, 520);
}

function drawGoalBanner(ctx, world) {
  const b = world.banner;
  const team = TEAMS[b.team];
  ctx.fillStyle = 'rgba(8, 12, 20, 0.35)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 390, 240, 500, 200);
  ctx.textAlign = 'center';
  ctx.fillStyle = team.shirt;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('GOAL!', 640, 312);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${b.scorer}  ·  ${team.name}  ·  ${b.minute}'`, 640, 356);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`Senja ${b.score[0]} – ${b.score[1]} Ombak`, 640, 398);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px system-ui, sans-serif';
  ctx.fillText('PAUSED', 640, 350);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press P to resume', 640, 392);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 330, 110, 620, 500);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('FULL TIME', 640, 172);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  const winner = world.score[0] > world.score[1] ? 'Senja FC win the derby!'
    : world.score[1] > world.score[0] ? 'Ombak FC win the derby!'
    : 'Honours even at dusk.';
  ctx.fillText(`Senja ${world.score[0]} – ${world.score[1]} Ombak`, 640, 224);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(winner, 640, 258);
  // Stats table.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Shots', 640, 300);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Senja  ${world.stats[0].shots}  ·  ${world.stats[1].shots}  Ombak`, 640, 326);
  ctx.fillText(`Passes   ${world.stats[0].passes}  ·  ${world.stats[1].passes}`, 640, 352);
  ctx.fillText(`Saves   ${world.stats[0].saves}  ·  ${world.stats[1].saves}`, 640, 378);
  // Goal log.
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Goals', 640, 414);
  ctx.font = '16px system-ui, sans-serif';
  if (world.goalLog.length === 0) {
    ctx.fillText('No goals — a goalless dusk derby.', 640, 440);
  } else {
    world.goalLog.slice(0, 5).forEach((g, i) => {
      ctx.fillText(`${g.minute}'  ${g.scorer} (${TEAMS[g.team].name})`, 640, 440 + i * 24);
    });
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press Enter to play again', 640, 578);
}

function drawHints(ctx) {
  const text = 'WASD move · Shift sprint · Space shoot · X pass · Tab switch · P pause · M mute';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.font = '13px system-ui, sans-serif';
  // Dark pill behind the line so it stays readable over the crowd dots.
  const w = ctx.measureText(text).width + 28;
  ctx.fillStyle = 'rgba(10, 14, 24, 0.6)';
  roundRect(ctx, 640 - w / 2, 691, w, 22, 11);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  // Bottom-anchored at y=708: the whole line ends 12 px above the canvas edge.
  ctx.fillText(text, 640, 708);
}
