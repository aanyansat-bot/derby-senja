// Derby Senja — keyboard and mouse.
// One job: turn device events into one plain input object per frame, with
// edge-triggered presses (shoot, pass, switch, pause, enter, mute) that the
// shell consumes exactly once. No game logic lives here.

export function createInput(canvas) {
  const keys = new Set();
  const input = {
    mx: 0, my: 0, sprint: false,
    shoot: false, pass: false, aimY: undefined,
    switchPressed: false, pausePressed: false,
    enterPressed: false, mutePressed: false,
    click: null, // { x, y } in canvas pixels, consumed once
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') { input.shoot = true; e.preventDefault(); }
    if (e.code === 'KeyX') input.pass = true;
    if (e.code === 'Tab') { input.switchPressed = true; e.preventDefault(); }
    if (e.code === 'KeyP') input.pausePressed = true;
    if (e.code === 'Enter') input.enterPressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.click = {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  });

  // Recompute the held direction each frame from the live key set.
  input.poll = () => {
    let mx = 0;
    let my = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
    const mag = Math.hypot(mx, my);
    input.mx = mag > 0 ? mx / mag : 0;
    input.my = mag > 0 ? my / mag : 0;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  };

  // Edge presses are consumed once per frame by the shell.
  input.consumeEdges = () => {
    const edges = {
      shoot: input.shoot, pass: input.pass,
      switchPressed: input.switchPressed, pausePressed: input.pausePressed,
      enterPressed: input.enterPressed, mutePressed: input.mutePressed,
      click: input.click,
    };
    input.shoot = false;
    input.pass = false;
    input.switchPressed = false;
    input.pausePressed = false;
    input.enterPressed = false;
    input.mutePressed = false;
    input.click = null;
    return edges;
  };

  return input;
}
