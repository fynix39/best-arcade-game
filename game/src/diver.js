// The diver: movement, oxygen, light, harpoon. All physics here run on
// the fixed step, so a replay of the same inputs is byte-for-byte the
// same dive.

import {
  DIVER_RADIUS, DIVER_ACCEL, DIVER_MAX_SPEED, DIVER_DRAG,
  BOOST_MULT, BOOST_OXYGEN_MULT, OXYGEN_DRAIN_BASE,
  OXYGEN_DRAIN_DEPTH, HARPOON_RANGE, HARPOON_COOLDOWN,
  WORLD_W, WORLD_H, SURFACE_Y, FLOOR_Y, VIEW_W, VIEW_H,
  LIGHT_BASE, LIGHT_MIN_FRACTION,
} from './config.js';
import { clamp, dist } from './random.js';
import { currentAt } from './world.js';

/** The diver's starting state for a suit + upgrades. */
export function createDiver(suit, upgrades) {
  const tankBonus = 25 * (upgrades.tank || 0);
  return {
    x: WORLD_W / 2, y: 220,
    vx: 0, vy: 0,
    facing: 1, // -1 left, 1 right (drawn flip)
    aimX: WORLD_W / 2 + 100, aimY: 220, // harpoon aim, world coords
    oxygen: 1, // fraction of a full tank
    tankSeconds: suit.tank + tankBonus,
    speedMult: suit.speed * (1 + 0.1 * (upgrades.fins || 0)),
    lightMult: suit.light * (1 + 0.15 * (upgrades.light || 0)),
    harpoonRange: HARPOON_RANGE * suit.harpoonRange,
    harpoonCooldown: 0,
    invuln: 0,
    boosting: false,
    kick: 0, // swim-kick animation clock
    bubbles: 0, // bubble spawn accumulator
  };
}

/** Light radius right now: shrinks as the tank empties, halved at night. */
export function lightRadius(diver, night) {
  const frac = LIGHT_MIN_FRACTION + (1 - LIGHT_MIN_FRACTION) * diver.oxygen;
  let r = LIGHT_BASE * diver.lightMult * frac;
  if (night) r *= 0.55;
  return r;
}

/**
 * Step the diver one fixed step. Returns events the game loop reacts to:
 * { firedHarpoon, drowned } — the harpoon target resolution lives in
 * game.js because it touches eels, mines and salvage.
 */
export function stepDiver(diver, action, world, dt, night) {
  const events = { firedHarpoon: false, drowned: false };

  // Steering: keyboard accel + drag + current push.
  let ax = 0; let ay = 0;
  if (action.left) ax -= 1;
  if (action.right) ax += 1;
  if (action.up) ay -= 1;
  if (action.down) ay += 1;
  const len = Math.hypot(ax, ay);
  if (len > 0) { ax /= len; ay /= len; }
  diver.boosting = !!action.boost && len > 0;
  const speed = DIVER_MAX_SPEED * diver.speedMult * (diver.boosting ? BOOST_MULT : 1);
  diver.vx += ax * DIVER_ACCEL * dt;
  diver.vy += ay * DIVER_ACCEL * dt;
  const cur = currentAt(world, diver.x, diver.y);
  diver.vx += cur.x * dt;
  diver.vy += cur.y * dt;
  // Drag + speed cap.
  const drag = Math.exp(-DIVER_DRAG * dt);
  diver.vx *= drag;
  diver.vy *= drag;
  const sp = Math.hypot(diver.vx, diver.vy);
  if (sp > speed) {
    diver.vx = (diver.vx / sp) * speed;
    diver.vy = (diver.vy / sp) * speed;
  }
  diver.x = clamp(diver.x + diver.vx * dt, DIVER_RADIUS, WORLD_W - DIVER_RADIUS);
  diver.y = clamp(diver.y + diver.vy * dt, DIVER_RADIUS, WORLD_H - DIVER_RADIUS);
  if (diver.vx > 12) diver.facing = 1;
  else if (diver.vx < -12) diver.facing = -1;
  if (sp > 30) diver.kick += dt * (sp / 60);

  // Aim follows the mouse (screen space -> world space via the camera).
  if (action.pointer) {
    diver.aimX = action.pointer.x + action.cameraX;
    diver.aimY = action.pointer.y + action.cameraY;
  }

  // Oxygen: drains with depth, faster while boosting; refills at the
  // surface. Hitting zero is a drowning — the game loop handles it.
  const depthFrac = clamp((diver.y - SURFACE_Y) / (FLOOR_Y - SURFACE_Y), 0, 1);
  const drain = OXYGEN_DRAIN_BASE + OXYGEN_DRAIN_DEPTH * depthFrac;
  const mult = diver.boosting ? BOOST_OXYGEN_MULT : 1;
  if (diver.y < SURFACE_Y) {
    diver.oxygen = clamp(diver.oxygen + (dt * 3) / diver.tankSeconds, 0, 1);
  } else {
    diver.oxygen -= (drain * mult * dt) / diver.tankSeconds;
    if (diver.oxygen <= 0) {
      diver.oxygen = 0;
      events.drowned = true;
    }
  }

  if (diver.harpoonCooldown > 0) diver.harpoonCooldown -= dt;
  if (diver.invuln > 0) diver.invuln -= dt;
  if (action.harpoon && diver.harpoonCooldown <= 0) {
    diver.harpoonCooldown = HARPOON_COOLDOWN;
    events.firedHarpoon = true;
  }

  diver.bubbles += dt * (2 + sp / 80);
  return events;
}

/** Respawn at the entry after losing a life. */
export function respawnDiver(diver) {
  diver.x = WORLD_W / 2;
  diver.y = 220;
  diver.vx = 0;
  diver.vy = 0;
  diver.oxygen = 1;
  diver.invuln = 2.5;
}

/** Camera: follows the diver, clamped to the world. */
export function cameraFor(diver) {
  return {
    x: clamp(diver.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(diver.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}

export { dist };
