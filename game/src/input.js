// Derby Senja — keyboard and mouse, turned into one plain input object a frame.
// WASD or arrows move the controlled shirt, Shift sprints, Space shoots toward
// the goal, X passes to the best-placed teammate, left click shoots toward the
// clicked spot (or selects a teammate when clicked), Tab switches shirts,
// P pauses, M mutes, Enter starts or restarts.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_SWITCH = 8;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null; // {x, y} in canvas pixels, consumed by the game loop
  let mouse = { x: 0, y: 0 };

  function onKeyDown(event) {
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'Tab') { event.preventDefault(); actions |= ACTION_SWITCH; }
  }
  function onKeyUp(event) { held.delete(event.code); }
  function onBlur() { held.clear(); }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onMouseMove(event) { mouse = canvasPoint(event); }
  function onMouseDown(event) {
    if (event.button !== 0) return;
    click = canvasPoint(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function direction() {
    let x = 0; let y = 0;
    for (const code of held) {
      const move = MOVE_KEYS[code];
      if (move) { x += move[0]; y += move[1]; }
    }
    return { x, y };
  }

  return {
    // The held movement and sprint state, read every frame.
    read() {
      const { x, y } = direction();
      return {
        moveX: x, moveY: y,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        shoot: held.has('Space'),
        pass: held.has('KeyX'),
        mouse,
      };
    },
    // Edge-triggered actions since the last call (confirm, pause, mute, switch).
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    // The latest left click, if any, since the last call.
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
