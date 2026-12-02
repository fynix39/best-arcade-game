// Screenshot scenes + the autopilot. Every scene plays the real rules
// forward from a fresh world for a fixed number of steps, steered by
// the autopilot, so the frame is what a short game really looks like
// and the same seed always gives the same frame.

import { STEP, VIEW_W, VIEW_H, WORLD_W, WORLD_H, CONTRACTS } from './config.js';
import { clamp } from './random.js';
import { createGame, startContract, stepGame, autoUnlockProgress } from './game.js';
import { blankAction } from './input.js';
import { remainingSalvage } from './world.js';

const COVER_SECONDS = 26;
const PLAY_SECONDS = 34;
const END_MAX_SECONDS = 420;

/**
 * The autopilot's brain: pick a target, steer, dodge, breathe, shoot.
 * `reckless` ignores air and hazards (used only to stage a real
 * game-over: the diver drowns three times and the reef wins).
 */
export function autopilotAction(game, opts = {}) {
  const reckless = !!opts.reckless;
  const action = blankAction();
  const diver = game.diver;
  const world = game.world;
  if (!diver || !world || game.screen !== 'playing') return action;

  // Camera for pointer conversion (world -> screen).
  const camX = clamp(diver.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const camY = clamp(diver.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  action.cameraX = camX;
  action.cameraY = camY;

  // --- target selection ---
  let target = null;
  let targetKind = 'salvage';
  const airLow = diver.oxygen < 0.35;
  // Flee first: a chasing eel outranks every pickup. Run until it is
  // well outside its chase range, harpooning it on the way out.
  let fleeFrom = null;
  if (!reckless) {
    for (const e of world.eels) {
      if (e.stun > 0) continue;
      const d = Math.hypot(e.x - diver.x, e.y - diver.y);
      if (e.state === 'chase' || d < 220) { fleeFrom = e; break; }
    }
    if (!fleeFrom && world.leviathan && world.leviathan.stun <= 0) {
      const lv = world.leviathan;
      const d = Math.hypot(lv.x - diver.x, lv.y - diver.y);
      if (lv.state === 'chase' || d < 320) fleeFrom = lv;
    }
  }
  if (fleeFrom) {
    const away = Math.atan2(diver.y - fleeFrom.y, diver.x - fleeFrom.x);
    target = {
      x: diver.x + Math.cos(away) * 400,
      y: diver.y + Math.sin(away) * 400,
    };
    targetKind = 'flee';
  }
  if (!target && !reckless && airLow) {
    // Nearest air pocket, or the surface if none is close.
    let best = null; let bestD = Infinity;
    for (const p of world.airPockets) {
      if (p.used) continue;
      const d = Math.hypot(p.x - diver.x, p.y - diver.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best && bestD < 900) { target = best; targetKind = 'air'; }
    else { target = { x: WORLD_W / 2, y: 100 }; targetKind = 'surface'; }
  }
  if (!target) {
    // Best salvage by value over distance (golden pearls pull hard).
    let best = null; let bestScore = -Infinity;
    for (const s of remainingSalvage(world)) {
      const d = Math.hypot(s.x - diver.x, s.y - diver.y) + 40;
      const score = (s.value * (s.y > 1000 ? 1.5 : 1)) / d;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    target = best;
    targetKind = 'salvage';
  }
  if (!target) return action;

  // --- steering: desired velocity toward the target ---
  let dx = target.x - diver.x;
  let dy = target.y - diver.y;
  const dLen = Math.hypot(dx, dy) || 1;
  dx /= dLen; dy /= dLen;

  // --- hazard repulsion (skipped when reckless or fleeing) ---
  let nearHazard = false;
  if (!reckless && targetKind !== 'flee') {
    const repel = (hx, hy, radius, strength) => {
      const d = Math.hypot(diver.x - hx, diver.y - hy);
      if (d < radius && d > 1) {
        nearHazard = true;
        const w = strength * (1 - d / radius);
        dx += ((diver.x - hx) / d) * w;
        dy += ((diver.y - hy) / d) * w;
      }
    };
    for (const m of world.mines) {
      if (!m.exploded) repel(m.x, m.y, 180, 2.2);
    }
    for (const e of world.eels) {
      if (e.stun <= 0) repel(e.x, e.y, 170, 1.4);
    }
    if (world.leviathan && world.leviathan.stun <= 0) {
      repel(world.leviathan.x, world.leviathan.y, 320, 2.0);
    }
  }

  // --- stuck detection: if we barely moved, sidestep perpendicular ---
  const st = autopilotAction._stuck || (autopilotAction._stuck = { x: diver.x, y: diver.y, t: 0, detour: 0 });
  st.t += STEP;
  if (st.t > 2) {
    const moved = Math.hypot(diver.x - st.x, diver.y - st.y);
    if (moved < 12) {
      st.detour = 1.2;
    }
    st.x = diver.x; st.y = diver.y; st.t = 0;
  }
  if (st.detour > 0) {
    st.detour -= STEP;
    const px = -dy; const py = dx;
    dx += px * 1.5; dy += py * 1.5;
  }

  const nLen = Math.hypot(dx, dy) || 1;
  dx /= nLen; dy /= nLen;

  // Deadband steering: only press keys for a real component.
  if (dx > 0.25) action.right = true;
  else if (dx < -0.25) action.left = true;
  if (dy > 0.25) action.down = true;
  else if (dy < -0.25) action.up = true;
  action.boost = dLen > 320 && diver.oxygen > 0.5 && targetKind !== 'air' && !nearHazard;

  // --- harpoon: aim at the target, fire when it is in range ---
  // Prefer stunning a close eel over grabbing salvage.
  let aim = target;
  let fire = false;
  if (!reckless) {
    for (const e of world.eels) {
      const d = Math.hypot(e.x - diver.x, e.y - diver.y);
      if (e.stun <= 0 && d < diver.harpoonRange && d < 220) {
        aim = e; fire = true; break;
      }
    }
    if (!fire && targetKind === 'salvage') {
      const d = Math.hypot(target.x - diver.x, target.y - diver.y);
      if (d < diver.harpoonRange * 0.9) fire = true;
    }
    if (!fire) {
      for (const m of world.mines) {
        if (m.exploded) continue;
        const d = Math.hypot(m.x - diver.x, m.y - diver.y);
        if (d < diver.harpoonRange * 0.8) { aim = m; fire = true; break; }
      }
    }
  }
  action.pointer = {
    x: clamp(aim.x - camX, 0, VIEW_W),
    y: clamp(aim.y - camY, 0, VIEW_H),
  };
  action.harpoon = fire;
  action.pointerDown = false;
  return action;
}

/** Run the autopilot until the frame is busy: quota half-done AND something
 *  interesting (eel, mine, salvage) close to the diver. */
export function runUntilBusy(game, frac, maxSeconds, opts = {}) {
  autopilotAction._stuck = null;
  const quota = CONTRACTS[game.contractIndex].quota;
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (game.screen !== 'playing') break;
    if (game.collectedValue >= quota * frac) {
      const d = game.diver;
      const nearEel = game.world.eels.some((e) => Math.hypot(e.x - d.x, e.y - d.y) < 380);
      const nearMine = game.world.mines.some((m) => !m.exploded && Math.hypot(m.x - d.x, m.y - d.y) < 320);
      const nearSalvage = remainingSalvage(game.world).some((s) => Math.hypot(s.x - d.x, s.y - d.y) < 220);
      if (nearEel || nearMine || nearSalvage) break;
    }
    stepGame(game, autopilotAction(game, opts), STEP);
  }
  return game.elapsed;
}

/** Run the autopilot until the diver has collected `frac` of the quota. */
export function runUntilCollected(game, frac, maxSeconds, opts = {}) {
  autopilotAction._stuck = null;
  const quota = CONTRACTS[game.contractIndex].quota;
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (game.screen !== 'playing') break;
    if (game.collectedValue >= quota * frac) break;
    stepGame(game, autopilotAction(game, opts), STEP);
  }
  return game.elapsed;
}

/** Run the autopilot for `seconds` of game time. Returns seconds played. */
export function runAutopilot(game, seconds, opts = {}) {
  autopilotAction._stuck = null;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (game.screen !== 'playing') break;
    stepGame(game, autopilotAction(game, opts), STEP);
  }
  return game.elapsed;
}

/**
 * Stage one screenshot scene on a fresh game. Returns { game, time }.
 * Scenes: start (title), cover (minefield mid-dive), play (night dive),
 * end (a real game over on the leviathan contract).
 */
export function stageShot(name, seed) {
  if (name === 'start') {
    const game = createGame(seed, 0);
    game.screen = 'title';
    // Attract mode: let the reef swim behind the title for 4 seconds.
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      stepGame(game, blankAction(), STEP);
    }
    return { game, time: 4 };
  }
  if (name === 'cover') {
    const game = createGame(seed, 0);
    // Earn the pro suit first so the cover shows the working rig.
    game.pearls = 900;
    autoUnlockProgress(game);
    game.suitIndex = 1;
    startContract(game, 3); // EEL HOLLOW — four eels, busy water
    // Stop mid-quota on a busy frame, never the complete screen.
    runUntilBusy(game, 0.5, COVER_SECONDS);
    return { game, time: game.elapsed };
  }
  if (name === 'play') {
    const game = createGame(seed, 0);
    game.pearls = 2100;
    autoUnlockProgress(game);
    game.suitIndex = 2;
    startContract(game, 4); // NIGHT DIVE
    runUntilBusy(game, 0.5, PLAY_SECONDS);
    return { game, time: game.elapsed };
  }
  if (name === 'end') {
    const game = createGame(seed, 0);
    game.pearls = 2100;
    autoUnlockProgress(game);
    game.suitIndex = 2;
    startContract(game, 7); // LEVIATHAN'S LAIR
    // Play properly first so the final score is a real one — but stop
    // at half the quota, so the dive is still open — then go reckless:
    // chase the deep gold, ignore air and teeth.
    runUntilCollected(game, 0.5, 20);
    runAutopilot(game, END_MAX_SECONDS, { reckless: true });
    if (game.screen === 'playing') {
      // Fallback: the reckless diver survived the budget. Force the
      // honest end by dropping the diver in the deep with an empty tank:
      // one drowning, no air, no mercy.
      game.diver.oxygen = 0.001;
      game.diver.y = 1200;
      game.diver.vx = 0;
      game.diver.vy = 0;
      game.lives = 1;
      game.diver.invuln = 0;
      for (let i = 0; i < Math.round(3 / STEP) && game.screen === 'playing'; i++) {
        stepGame(game, blankAction(), STEP);
      }
    }
    return { game, time: game.elapsed };
  }
  return stageShot('start', seed);
}

export { CONTRACTS };
