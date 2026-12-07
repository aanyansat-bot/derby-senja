// Derby Senja — boot and the fixed-step loop.
// One job: own the canvas, the clock and the wiring between input, world,
// audio and render. ?shot=start|play|goal|end&seed=7 renders one frozen
// deterministic frame and sets window.__shotReady for the screenshot run.

import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { drawWorld } from './render.js';
import { sceneFor } from './shots.js';
import {
  createWorld, startMatch, stepWorld, switchControlled,
} from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const world = createWorld(seed);

function drainEvents() {
  for (const event of world.events) {
    if (event === 'kick') audio.kick();
    else if (event === 'goal') audio.goal();
    else if (event === 'save') { audio.save(); audio.roar(); }
    else if (event === 'steal') audio.steal();
    else if (event === 'whistle') audio.whistle(world.phase === 'end' ? 3 : 1);
  }
  world.events.length = 0;
}

if (shot) {
  // Screenshot mode: one deterministic frame, no loop, no sound.
  const scene = sceneFor(shot, seed);
  drawWorld(ctx, scene);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += elapsed;

    input.poll();
    const edges = input.consumeEdges();
    if (edges.mutePressed) audio.toggleMute();
    if (edges.enterPressed) {
      audio.ensure();
      if (world.phase === 'title') startMatch(world);
      else if (world.phase === 'end') startMatch(world);
    }
    if (edges.pausePressed && (world.phase === 'play' || world.phase === 'paused')) {
      world.phase = world.phase === 'play' ? 'paused' : 'play';
      if (world.phase === 'play') audio.ensure();
    }
    if (edges.click) {
      audio.ensure();
      handleClick(edges.click);
    }

    while (acc >= STEP) {
      if (world.phase === 'play') {
        const controlled = world.players[world.controlled];
        const move = {
          mx: input.mx, my: input.my, sprint: input.sprint,
          shoot: edges.shoot, pass: edges.pass, aimY: input.aimY,
        };
        // A click while carrying aims the next shot at that height.
        if (edges.click && world.ball.owner === controlled) {
          move.aimY = edges.click.y;
        }
        stepWorld(world, move, STEP);
        edges.shoot = false;
        edges.pass = false;
      } else {
        stepWorld(world, null, STEP);
      }
      if (edges.switchPressed && world.phase === 'play') {
        switchControlled(world);
        edges.switchPressed = false;
      }
      acc -= STEP;
    }
    drainEvents();
    drawWorld(ctx, world);
  }

  // Click: aim a shot when carrying, otherwise pick the team-mate nearest
  // the click. On the title and full-time screens a click kicks off.
  function handleClick(point) {
    if (world.phase === 'title' || world.phase === 'end') {
      startMatch(world);
      return;
    }
    if (world.phase !== 'play') return;
    const controlled = world.players[world.controlled];
    if (world.ball.owner === controlled) {
      input.aimY = point.y;
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of world.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = Math.hypot(p.x - point.x, p.y - point.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best && bestD < 90) world.controlled = world.players.indexOf(best);
  }

  // Keep the autopilot honest: it is only used for screenshots and tests.
  requestAnimationFrame(frame);
}
