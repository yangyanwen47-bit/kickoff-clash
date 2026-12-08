// Keyboard and mouse input. Each frame main.js takes one snapshot: held keys
// plus the edge flags (pass / shoot / pause / confirm / click) pressed since the
// last snapshot, so one press fires exactly once however many steps run.
import { VIEW } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, onFirstGesture) {
  const held = new Set();
  const pressed = new Set();
  let pointerX = VIEW.width / 2;
  let pointerY = VIEW.height / 2;
  let pointerActive = false;
  let pointerClicked = false;
  let gestured = false;

  function gesture() {
    if (gestured) return;
    gestured = true;
    if (onFirstGesture) onFirstGesture();
  }

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const ox = (rect.width - VIEW.width * scale) / 2;
    const oy = (rect.height - VIEW.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    gesture();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointerX = p.x;
    pointerY = p.y;
    pointerActive = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event);
    pointerX = p.x;
    pointerY = p.y;
    pointerActive = true;
    pointerClicked = true;
    pressed.add('Pointer');
    gesture();
  });

  function snapshot() {
    let mx = 0;
    let my = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) {
        mx += dir[0];
        my += dir[1];
      }
    }
    const snap = {
      moveX: mx,
      moveY: my,
      sprint: held.has('KeyC'),
      passPressed: pressed.has('Space') || pressed.has('KeyX'),
      shootPressed: pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyZ'),
      pausePressed: pressed.has('KeyP') || pressed.has('Escape'),
      confirmPressed: pressed.has('Space') || pressed.has('Enter') || pressed.has('Pointer'),
      pointerX,
      pointerY,
      pointerActive,
      pointerClicked,
    };
    pressed.clear();
    pointerClicked = false;
    return snap;
  }

  /** The same held state with every edge flag cleared, for later steps in a frame. */
  function heldOnly(snap) {
    return {
      ...snap,
      passPressed: false,
      shootPressed: false,
      pausePressed: false,
      confirmPressed: false,
      pointerClicked: false,
    };
  }

  return { snapshot, heldOnly };
}
