// The reef's teeth: eel patrol/chase AI, the leviathan, and mines.
// Eels are simple state machines — patrol a loop, chase a close diver,
// stunned by a harpoon — so their behaviour is readable at a glance.

import {
  EEL_RADIUS, EEL_PATROL_SPEED, EEL_CHASE_SPEED, EEL_CHASE_RANGE,
  LEVIATHAN_RADIUS, LEVIATHAN_SPEED, MINE_RADIUS, MINE_TRIGGER,
  DIVER_RADIUS,
} from './config.js';
import { clamp, dist } from './random.js';

/** Step one eel: patrol its loop, or chase the diver when close. */
export function stepEel(eel, diver, dt) {
  eel.phase += dt * 2;
  if (eel.stun > 0) {
    eel.stun -= dt;
    return;
  }
  const d = dist(eel.x, eel.y, diver.x, diver.y);
  if (d < EEL_CHASE_RANGE && diver.invuln <= 0) {
    eel.state = 'chase';
    const dx = (diver.x - eel.x) / d;
    const dy = (diver.y - eel.y) / d;
    eel.x += dx * EEL_CHASE_SPEED * dt;
    eel.y += dy * EEL_CHASE_SPEED * dt;
  } else {
    eel.state = 'patrol';
    eel.t += eel.dir * (EEL_PATROL_SPEED * dt) / 300;
    if (eel.t > 1) { eel.t = 1; eel.dir = -1; }
    if (eel.t < 0) { eel.t = 0; eel.dir = 1; }
    const nx = eel.ax + (eel.bx - eel.ax) * eel.t;
    const ny = eel.ay + (eel.by - eel.ay) * eel.t;
    eel.x = nx;
    eel.y = ny;
  }
}

/** Step the leviathan: a slow, wide ellipse around the deep lair. */
export function stepLeviathan(lev, diver, dt) {
  if (!lev) return;
  lev.phase += dt * 0.6;
  if (lev.stun > 0) {
    lev.stun -= dt;
    return;
  }
  const d = dist(lev.x, lev.y, diver.x, diver.y);
  if (d < 260 && diver.invuln <= 0) {
    lev.state = 'chase';
    const dx = (diver.x - lev.x) / d;
    const dy = (diver.y - lev.y) / d;
    lev.x += dx * LEVIATHAN_SPEED * dt;
    lev.y += dy * LEVIATHAN_SPEED * dt;
  } else {
    lev.state = 'patrol';
    lev.angle += dt * 0.12;
    lev.x = lev.cx + Math.cos(lev.angle) * lev.rx;
    lev.y = lev.cy + Math.sin(lev.angle) * lev.ry;
  }
}

/** Does the diver touch this eel? */
export function eelTouches(eel, diver) {
  return dist(eel.x, eel.y, diver.x, diver.y) < EEL_RADIUS + DIVER_RADIUS - 4;
}

/** Does the diver touch the leviathan? */
export function leviathanTouches(lev, diver) {
  if (!lev) return false;
  return dist(lev.x, lev.y, diver.x, diver.y) < LEVIATHAN_RADIUS + DIVER_RADIUS - 6;
}

/** Does the diver trigger this mine? Returns true once (mine explodes). */
export function mineTriggered(mine, diver) {
  if (mine.exploded) return false;
  return dist(mine.x, mine.y, diver.x, diver.y) < MINE_TRIGGER;
}

/** Harpoon line from the diver toward the aim point: what does it hit first? */
export function harpoonHit(diver, world) {
  const dx = diver.aimX - diver.x;
  const dy = diver.aimY - diver.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len;
  const uy = dy / len;
  const range = diver.harpoonRange;
  let best = null;
  let bestT = range;

  const consider = (t, hit) => {
    if (t > 0 && t < bestT) { bestT = t; best = hit; }
  };
  // Point-vs-ray distance for circular targets.
  const rayCircle = (cx, cy, r) => {
    const px = cx - diver.x;
    const py = cy - diver.y;
    const t = px * ux + py * uy;
    if (t < 0 || t > range) return -1;
    const perp = Math.abs(px * uy - py * ux);
    return perp < r + 6 ? t : -1;
  };

  for (const s of world.salvage) {
    if (s.taken) continue;
    const t = rayCircle(s.x, s.y, s.radius);
    if (t >= 0) consider(t, { type: 'salvage', target: s, t });
  }
  for (const m of world.mines) {
    if (m.exploded) continue;
    const t = rayCircle(m.x, m.y, MINE_RADIUS);
    if (t >= 0) consider(t, { type: 'mine', target: m, t });
  }
  for (const e of world.eels) {
    const t = rayCircle(e.x, e.y, EEL_RADIUS);
    if (t >= 0) consider(t, { type: 'eel', target: e, t });
  }
  if (world.leviathan) {
    const t = rayCircle(world.leviathan.x, world.leviathan.y, LEVIATHAN_RADIUS);
    if (t >= 0) consider(t, { type: 'leviathan', target: world.leviathan, t });
  }
  return best;
}

export { clamp };
