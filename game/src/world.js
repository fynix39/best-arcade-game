// The reef: everything a contract's world holds, generated from one
// seeded stream so the same contract + seed always builds the same reef.

import {
  CONTRACTS, WORLD_W, WORLD_H, SURFACE_Y, FLOOR_Y,
  DEEP_Y, SALVAGE,
} from './config.js';
import { makeRng, clamp } from './random.js';

/** Build the world for a contract index (0-based) and a seed. */
export function buildWorld(contractIndex, seed) {
  const c = CONTRACTS[contractIndex];
  const rng = makeRng(seed * 7919 + contractIndex * 104729 + 13);
  const world = {
    contractIndex, seed,
    salvage: [], mines: [], eels: [], currents: [],
    airPockets: [], rocks: [], corals: [], bubbles: [],
    leviathan: null,
    width: WORLD_W, height: WORLD_H,
  };

  // Decorative rock clusters on the floor and shelf ledges.
  for (let i = 0; i < 46; i++) {
    world.rocks.push({
      x: rng.range(40, WORLD_W - 40),
      y: rng.range(FLOOR_Y - 40, WORLD_H - 20),
      r: rng.range(18, 70),
      shade: rng.range(0, 1),
    });
  }
  // Coral fans: bright, static, purely decorative — the reef's furniture.
  const coralColors = ['#ff5d8f', '#ff9f43', '#a55eea', '#2bcbba', '#f7b731'];
  for (let i = 0; i < 60; i++) {
    world.corals.push({
      x: rng.range(30, WORLD_W - 30),
      y: rng.range(SURFACE_Y + 120, FLOOR_Y - 10),
      r: rng.range(10, 30),
      branches: rng.int(3, 6),
      color: rng.pick(coralColors),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // Salvage: pearls scattered mid-water, crates near the floor, golden
  // pearls only in the deep (the risk/reward spine of the game).
  const placeSalvage = (kind, count, yMin, yMax) => {
    for (let i = 0; i < count; i++) {
      let x; let y; let ok = false; let tries = 0;
      while (!ok && tries++ < 40) {
        x = rng.range(60, WORLD_W - 60);
        y = rng.range(yMin, yMax);
        ok = world.salvage.every((s) => Math.hypot(s.x - x, s.y - y) > 70);
      }
      world.salvage.push({
        kind, x, y,
        value: SALVAGE[kind].value,
        radius: SALVAGE[kind].radius,
        phase: rng.range(0, Math.PI * 2),
        taken: false,
      });
    }
  };
  placeSalvage('pearl', c.pearls, SURFACE_Y + 80, FLOOR_Y - 40);
  placeSalvage('crate', c.crates, SURFACE_Y + 300, FLOOR_Y - 30);
  placeSalvage('golden', c.golden, DEEP_Y, FLOOR_Y - 30);

  // Mines: static hazards, kept clear of the entry point.
  for (let i = 0; i < c.mines; i++) {
    let x; let y; let ok = false; let tries = 0;
    while (!ok && tries++ < 40) {
      x = rng.range(120, WORLD_W - 120);
      y = rng.range(SURFACE_Y + 150, FLOOR_Y - 40);
      ok = Math.hypot(x - WORLD_W / 2, y - 220) > 260
        && world.mines.every((m) => Math.hypot(m.x - x, m.y - y) > 130);
    }
    world.mines.push({ x, y, exploded: false, phase: rng.range(0, Math.PI * 2) });
  }

  // Eels: patrol loops between two waypoints.
  for (let i = 0; i < c.eels; i++) {
    const cx = rng.range(300, WORLD_W - 300);
    const cy = rng.range(SURFACE_Y + 250, FLOOR_Y - 150);
    world.eels.push({
      x: cx, y: cy,
      ax: cx - rng.range(120, 260), bx: cx + rng.range(120, 260),
      ay: cy, by: cy + rng.range(-80, 80),
      t: rng.range(0, 1), dir: rng.chance(0.5) ? 1 : -1,
      state: 'patrol', stun: 0, phase: rng.range(0, Math.PI * 2),
    });
  }

  // Currents: wide push zones, drawn as flowing arrows.
  for (let i = 0; i < c.currents; i++) {
    const angle = rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, -Math.PI / 4]);
    world.currents.push({
      x: rng.range(300, WORLD_W - 300),
      y: rng.range(SURFACE_Y + 200, FLOOR_Y - 100),
      w: rng.range(220, 420), h: rng.range(140, 260),
      angle, strength: rng.range(90, 150),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // Air pockets: bubble clusters that refill the tank on touch.
  for (let i = 0; i < c.air; i++) {
    world.airPockets.push({
      x: rng.range(150, WORLD_W - 150),
      y: rng.range(SURFACE_Y + 250, FLOOR_Y - 100),
      used: false, phase: rng.range(0, Math.PI * 2),
    });
  }

  // The leviathan: one big patrol loop in the deep for contract 8.
  if (c.leviathan) {
    world.leviathan = {
      x: WORLD_W / 2, y: DEEP_Y + 150,
      cx: WORLD_W / 2, cy: DEEP_Y + 150, rx: 700, ry: 160,
      angle: 0, state: 'patrol', stun: 0, phase: 0,
    };
  }

  return world;
}

/** Salvage still on the reef (for the autopilot and the HUD). */
export function remainingSalvage(world) {
  return world.salvage.filter((s) => !s.taken);
}

/** Total salvage value left in the world. */
export function remainingValue(world) {
  return remainingSalvage(world).reduce((sum, s) => sum + s.value, 0);
}

/** Current push at a point (0 outside every zone). */
export function currentAt(world, x, y) {
  let fx = 0; let fy = 0;
  for (const c of world.currents) {
    if (Math.abs(x - c.x) < c.w / 2 && Math.abs(y - c.y) < c.h / 2) {
      fx += Math.cos(c.angle) * c.strength;
      fy += Math.sin(c.angle) * c.strength;
    }
  }
  return { x: fx, y: fy };
}

export { clamp };
