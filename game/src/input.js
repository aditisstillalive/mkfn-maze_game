// Keyboard and mouse. Arrows or WASD move (the most recently pressed held key wins, so turns at a
// junction answer at once); Q, F and E use the tools; Space or Enter confirms; Esc or P pauses; M
// mutes. The mouse clicks a mapped tile to walk there, right-clicks a wall to burn it, and clicks
// the ledger's tool cards and buttons. Clicks arrive in the canvas's 1280 x 800 logical space.
import { SCREEN } from './config.js';
import { DIRS } from './pathfind.js';

const MOVE_KEYS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};
const ACTION_KEYS = {
  KeyQ: 'ember', Digit1: 'ember',
  KeyF: 'flare', Digit2: 'flare',
  KeyE: 'wisp', Digit3: 'wisp',
  Space: 'confirm', Enter: 'confirm',
  Escape: 'pause', KeyP: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
};

export function createInput(canvas) {
  const held = [];
  const actions = [];
  const clicks = [];
  const pointer = { x: -1, y: -1, inside: false };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * SCREEN.width, y: ((event.clientY - rect.top) / rect.height) * SCREEN.height };
  }

  window.addEventListener('keydown', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move !== undefined) {
      event.preventDefault();
      if (!held.includes(move)) held.push(move);
      if (!event.repeat) actions.push({ tap: DIRS[move] });
      return;
    }
    const action = ACTION_KEYS[event.code];
    if (action && !event.repeat) {
      event.preventDefault();
      actions.push(action);
    }
  });
  window.addEventListener('keyup', (event) => {
    const move = MOVE_KEYS[event.code];
    if (move !== undefined) held.splice(held.indexOf(move), 1);
  });
  window.addEventListener('blur', () => {
    held.length = 0;
  });
  canvas.addEventListener('pointermove', (event) => {
    Object.assign(pointer, toLogical(event), { inside: true });
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    clicks.push({ ...toLogical(event), button: event.button });
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The direction held now, the last pressed first; null when none. */
    direction: () => (held.length > 0 ? DIRS[held[held.length - 1]] : null),
    takeActions: () => actions.splice(0, actions.length),
    takeClicks: () => clicks.splice(0, clicks.length),
    pointer,
  };
}
