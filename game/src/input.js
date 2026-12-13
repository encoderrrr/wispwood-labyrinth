// input.js — keyboard and mouse for Wispwood Labyrinth.
// One job: track held keys, turn clicks into game actions, wake audio.

import { wakeAudio } from './audio.js';

export const keys = new Set();
export const mouse = { x: 0, y: 0, down: false };

export function axis() {
  let x = 0, y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y -= 1;
  if (keys.has('arrowdown') || keys.has('s')) y += 1;
  if (x && y) { const inv = Math.SQRT1_2; x *= inv; y *= inv; }
  return { x, y };
}

export function sprintHeld() {
  return keys.has('shift');
}

// handlers: { onKey(key), onClick(x, y) } in canvas coordinates.
export function attachInput(canvas, handlers) {
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    wakeAudio();
    if (!event.repeat) handlers.onKey(key === ' ' ? 'space' : key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x; mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    wakeAudio();
    const p = toCanvas(event);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true;
    handlers.onClick(p.x, p.y);
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
}
