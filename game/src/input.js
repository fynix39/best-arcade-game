// Keyboard + mouse input. The game reads one plain `action` object per
// step, so the autopilot and the screenshot stager can drive the exact
// same rules as a human hand.

export function blankAction() {
  return {
    up: false, down: false, left: false, right: false,
    boost: false, harpoon: false,
    pointer: null, // { x, y } in screen (canvas) pixels, or null
    pointerDown: false,
    confirm: false, restart: false, back: false,
    pause: false, mute: false,
    digit: 0, // 1-8 contract select, 0 = none
    suitPrev: false, suitNext: false,
  };
}

/**
 * Binds keyboard + mouse on a canvas and returns { action, consume }.
 * `action` is the live state; `consume()` returns the edge-triggered
 * presses (confirm/restart/...) since the last step and clears them, so
 * a held key never double-fires a menu action.
 */
export function bindInput(canvas) {
  const keys = new Set();
  const action = blankAction();
  const edges = blankAction();
  let pointer = null;
  let pointerDown = false;

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ShiftLeft: 'boost', ShiftRight: 'boost',
    Space: 'harpoon',
    Enter: 'confirm',
    KeyR: 'restart',
    Escape: 'back',
    KeyP: 'pause',
    KeyM: 'mute',
    KeyQ: 'suitPrev', KeyE: 'suitNext',
  };

  function updatePointer(e) {
    const r = canvas.getBoundingClientRect();
    pointer = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  }

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      e.preventDefault();
      if (!keys.has(e.code)) edges[name] = true;
      keys.add(e.code);
    }
    if (e.code.startsWith('Digit')) {
      const d = Number(e.code.slice(5));
      if (d >= 1 && d <= 8 && !keys.has(e.code)) edges.digit = d;
      keys.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerdown', (e) => {
    updatePointer(e);
    pointerDown = true;
    edges.harpoon = true;
    edges.pointerDown = true;
  });
  canvas.addEventListener('pointerup', () => { pointerDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function syncHeld() {
    action.up = keys.has('ArrowUp') || keys.has('KeyW');
    action.down = keys.has('ArrowDown') || keys.has('KeyS');
    action.left = keys.has('ArrowLeft') || keys.has('KeyA');
    action.right = keys.has('ArrowRight') || keys.has('KeyD');
    action.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    action.harpoon = keys.has('Space') || pointerDown;
    action.pointer = pointer;
    action.pointerDown = pointerDown;
    // Edge-triggered bits ride along for exactly one step.
    action.confirm = edges.confirm;
    action.restart = edges.restart;
    action.back = edges.back;
    action.pause = edges.pause;
    action.mute = edges.mute;
    action.digit = edges.digit;
    action.suitPrev = edges.suitPrev;
    action.suitNext = edges.suitNext;
    // Clear the edges after copying them out.
    edges.confirm = false; edges.restart = false; edges.back = false;
    edges.pause = false; edges.mute = false; edges.digit = 0;
    edges.suitPrev = false; edges.suitNext = false;
    edges.harpoon = false; edges.pointerDown = false;
    return action;
  }

  return { action, syncHeld };
}
