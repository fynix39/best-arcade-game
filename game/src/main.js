// GLOWTIDE — boot, main loop, screenshot staging.
// The page stages a scene synchronously on load when ?shot=<scene> is
// present (?shot=cover&seed=1), so a screenshot is deterministic: the
// same URL always renders the same frame.

import { VIEW_W, VIEW_H, STEP } from './config.js';
import { createGame, stepGame } from './game.js';
import { bindInput, blankAction } from './input.js';
import { createAudio } from './audio.js';
import { render, spawnParticles } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const audio = createAudio();
const { action, syncHeld } = bindInput(canvas);

let game;
let harpoonFlash = 0;
let lastScreen = '';

if (shotName) {
  // Screenshot mode: stage the scene, render one frame, stop.
  // No audio, no animation loop — the frame is fully deterministic.
  const staged = stageShot(shotName, seed);
  game = staged.game;
  game.time = staged.time;
  render(ctx, game, 0);
  document.title = `GLOWTIDE — ${shotName}`;
  if (statusEl) {
    statusEl.textContent = `GLOWTIDE ${shotName}: score ${game.score}, screen ${game.screen}`;
  }
} else {
  // Play mode: the real game loop on a fixed timestep.
  game = createGame(seed, 0);
  let acc = 0;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      const act = syncHeld();
      game.pointer = act.pointer;
      const events = stepGame(game, act, STEP, audio);
      for (const ev of events) {
        if (ev.type === 'explosion') spawnParticles(ev.x, ev.y, 'explosion', 22);
        if (ev.type === 'pickup') spawnParticles(ev.item.x, ev.item.y, ev.item.kind === 'golden' ? 'gold' : 'pickup', ev.item.kind === 'golden' ? 20 : 10);
        if (ev.type === 'harpoon') harpoonFlash = 0.12;
        if (ev.type === 'start') audio.startDrone();
        if (ev.type === 'complete' || ev.type === 'drowned') audio.stopDrone();
      }
      if (harpoonFlash > 0) harpoonFlash -= STEP;
      acc -= STEP;
      steps += 1;
    }
    if (steps === 5) acc = 0; // drop backlog rather than spiral
    if (game.screen !== lastScreen) {
      lastScreen = game.screen;
      if (statusEl) {
        statusEl.textContent = `GLOWTIDE: ${game.screen}, score ${game.score}`;
      }
    }
    render(ctx, game, harpoonFlash);
    requestAnimationFrame(frame);
  }

  // First gesture unlocks audio (browser policy).
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  requestAnimationFrame(frame);
}

export { game };
