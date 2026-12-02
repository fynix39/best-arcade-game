// GLOWTIDE — the game itself: screens, contracts, scoring, progression.
// The state machine: title -> playing -> complete | gameover, with pause.
// Everything a screenshot or the autopilot needs is exported.

import {
  CONTRACTS, SUITS, UPGRADES, STEP, MAX_LIVES,
  COMBO_WINDOW, COMBO_STEP, COMBO_MAX, DEEP_Y, DEEP_BONUS_MULT,
  MINE_DEFUSE_BONUS, HARPOON_STUN, INVULN_TIME, KNOCKBACK,
  STAR_TIME, STAR_OXYGEN, OXYGEN_LOW_WARN,
  MARLA_LOW_OXYGEN, MARLA_HALF_QUOTA, MARLA_QUOTA_DONE, MARLA_DEATH,
  MARLA_STUN,
} from './config.js';
import { clamp } from './random.js';
import { buildWorld, remainingValue } from './world.js';
import { createDiver, stepDiver, respawnDiver, lightRadius } from './diver.js';
import {
  stepEel, stepLeviathan, eelTouches, leviathanTouches,
  mineTriggered, harpoonHit,
} from './enemies.js';

export const SCREENS = ['title', 'playing', 'complete', 'gameover', 'paused'];

/** Fresh session state. `seed` drives every reef; `suitIndex` the rig. */
export function createGame(seed, suitIndex = 0) {
  return {
    seed,
    screen: 'title',
    prevScreen: 'title',
    contractIndex: 0,
    suitIndex,
    unlockedSuits: [0],
    upgradeLevels: { tank: 0, light: 0, fins: 0 },
    pearls: 0, // currency earned this session
    unlockedContracts: [0],
    contractStars: {}, // contractIndex -> 1..3
    score: 0,
    sessionScore: 0,
    lives: MAX_LIVES,
    world: null,
    diver: null,
    contractScore: 0, // score earned inside the current dive
    collectedValue: 0, // salvage value toward the quota
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    salvageTaken: 0,
    minesDefused: 0,
    eelsStunned: 0,
    elapsed: 0, // seconds inside the current dive
    sessionTime: 0,
    marla: 'Welcome to the reef, diver. Pick a contract and get wet.',
    marlaTimer: 0,
    marlaQueue: [],
    shake: 0,
    flash: 0,
    lowOxygenWarned: false,
    halfQuotaAnnounced: false,
    muted: false,
    time: 0, // global animation clock (render only)
    // Title-screen attract mode: a diver swims the reef behind the cards.
    attract: null,
    // Complete-screen breakdown.
    breakdown: null,
    stars: 0,
    // Game-over stats.
    finalScore: 0,
  };
}

/** Current suit object (with cost/unlock state). */
export function currentSuit(game) {
  return SUITS[game.suitIndex];
}

/** Effective upgrades for the diver. */
export function currentUpgrades(game) {
  return game.upgradeLevels;
}

/** Start a dive on contract `index` (0-based). */
export function startContract(game, index) {
  const contract = CONTRACTS[index];
  game.contractIndex = index;
  game.world = buildWorld(index, game.seed);
  game.diver = createDiver(currentSuit(game), currentUpgrades(game));
  game.contractScore = 0;
  game.collectedValue = 0;
  game.combo = 0;
  game.comboTimer = 0;
  game.elapsed = 0;
  game.lives = MAX_LIVES;
  game.shake = 0;
  game.flash = 0;
  game.lowOxygenWarned = false;
  game.halfQuotaAnnounced = false;
  game.breakdown = null;
  game.screen = 'playing';
  say(game, contract.marla);
  return game;
}

/** Say a line from Captain Marla (radio chatter). */
export function say(game, line) {
  game.marla = line;
  game.marlaTimer = 4.5;
}

/** Combo multiplier right now. */
export function comboMult(game) {
  return 1 + COMBO_STEP * Math.min(game.combo, COMBO_MAX);
}

/** Add scored points for a salvage pickup. */
function awardSalvage(game, item) {
  const deep = item.y > DEEP_Y;
  let value = item.value * (deep ? DEEP_BONUS_MULT : 1);
  value = Math.round(value * comboMult(game));
  game.contractScore += value;
  game.score += value;
  game.sessionScore += value;
  game.collectedValue += item.value;
  game.salvageTaken += 1;
  game.combo += 1;
  game.comboTimer = COMBO_WINDOW;
  if (game.combo > game.bestCombo) game.bestCombo = game.combo;
  return { value, deep };
}

/** Lose a life: knockback, invulnerability, maybe game over. */
function loseLife(game, cause) {
  if (game.diver.invuln > 0 || game.screen !== 'playing') return;
  game.lives -= 1;
  game.shake = 0.5;
  game.flash = 0.35;
  game.combo = 0;
  game.comboTimer = 0;
  say(game, MARLA_DEATH);
  if (game.lives <= 0) {
    game.finalScore = game.sessionScore;
    game.screen = 'gameover';
    return;
  }
  respawnDiver(game.diver);
}

/** Finish the dive: stars, pearls, unlock the next contract. */
function completeContract(game) {
  const contract = CONTRACTS[game.contractIndex];
  const oxygenLeft = game.diver.oxygen;
  let stars = 1;
  if (game.elapsed <= STAR_TIME[2]) stars = 2;
  if (game.elapsed <= STAR_TIME[3] && oxygenLeft >= STAR_OXYGEN) stars = 3;
  game.stars = stars;
  const prev = game.contractStars[game.contractIndex] || 0;
  if (stars > prev) game.contractStars[game.contractIndex] = stars;
  const timeBonus = Math.max(0, Math.round((150 - game.elapsed) * 5));
  const oxygenBonus = Math.round(oxygenLeft * 500);
  const total = game.contractScore + timeBonus + oxygenBonus;
  game.score += timeBonus + oxygenBonus;
  game.sessionScore += timeBonus + oxygenBonus;
  game.pearls += game.contractScore; // salvage pays in pearls too
  autoUnlockProgress(game);
  game.breakdown = {
    salvage: game.contractScore,
    time: timeBonus,
    oxygen: oxygenBonus,
    total,
    stars,
    quota: contract.quota,
    collected: game.collectedValue,
    elapsed: game.elapsed,
  };
  const next = game.contractIndex + 1;
  if (next < CONTRACTS.length && !game.unlockedContracts.includes(next)) {
    game.unlockedContracts.push(next);
  }
  game.screen = 'complete';
}

/** Resolve a harpoon shot: reel in salvage, defuse a mine, stun a beast. */
function resolveHarpoon(game) {
  const hit = harpoonHit(game.diver, game.world);
  if (!hit) return null;
  if (hit.type === 'salvage') {
    hit.target.taken = true;
    const res = awardSalvage(game, hit.target);
    return { kind: 'pickup', ...res, item: hit.target };
  }
  if (hit.type === 'mine') {
    hit.target.exploded = true;
    game.minesDefused += 1;
    game.contractScore += MINE_DEFUSE_BONUS;
    game.score += MINE_DEFUSE_BONUS;
    game.sessionScore += MINE_DEFUSE_BONUS;
    return { kind: 'defuse', value: MINE_DEFUSE_BONUS };
  }
  if (hit.type === 'eel') {
    hit.target.stun = HARPOON_STUN;
    hit.target.state = 'patrol';
    game.eelsStunned += 1;
    say(game, MARLA_STUN);
    return { kind: 'stun' };
  }
  if (hit.type === 'leviathan') {
    hit.target.stun = HARPOON_STUN * 0.6;
    return { kind: 'stun' };
  }
  return null;
}

/**
 * Step the game one fixed step. `action` is the input state; `sfx` is an
 * optional audio object (null in tests). Returns a list of events for the
 * renderer / audio layer: { type, ... }.
 */
export function stepGame(game, action, dt, sfx = null) {
  const events = [];
  game.time += dt;

  // Global toggles work on every screen.
  if (action.mute) {
    game.muted = !game.muted;
    if (sfx) sfx.toggleMute();
  }

  if (game.screen === 'title') {
    autoUnlockProgress(game);
    if (action.confirm || action.digit >= 1) {
      const idx = action.digit >= 1 ? action.digit - 1 : game.contractIndex;
      if (idx < game.unlockedContracts.length) {
        startContract(game, game.unlockedContracts[idx]);
        events.push({ type: 'start', contract: idx });
        if (sfx) sfx.click();
      }
    }
    if (action.suitNext || action.suitPrev) {
      // Cycle only through suits the diver has earned.
      const owned = game.unlockedSuits;
      const at = owned.indexOf(game.suitIndex);
      const dir = action.suitNext ? 1 : -1;
      game.suitIndex = owned[(at + dir + owned.length) % owned.length];
      if (sfx) sfx.click();
    }
    // Attract mode: swim a ghost diver behind the title cards.
    if (!game.attract) {
      game.attract = {
        world: buildWorld(0, game.seed),
        diver: createDiver(SUITS[0], { tank: 0, light: 0, fins: 0 }),
        t: 0,
      };
    }
    const at = game.attract;
    at.t += dt;
    at.diver.x = game.seed % 2 === 0
      ? 400 + 300 * Math.sin(at.t * 0.25)
      : 1800 - 300 * Math.sin(at.t * 0.25);
    at.diver.y = 500 + 120 * Math.sin(at.t * 0.4);
    at.diver.kick = at.t * 3;
    return events;
  }

  if (game.screen === 'complete') {
    if (action.confirm || action.restart) {
      game.screen = 'title';
      if (sfx) sfx.click();
    }
    return events;
  }

  if (game.screen === 'gameover') {
    if (action.restart || action.confirm) {
      // Fresh session, same seed: the run starts over.
      const seed = game.seed;
      const fresh = createGame(seed, game.suitIndex);
      Object.assign(game, fresh);
      game.screen = 'title';
      if (sfx) sfx.click();
    }
    return events;
  }

  if (game.screen === 'paused') {
    if (action.pause || action.back) {
      game.screen = 'playing';
      if (sfx) sfx.click();
    }
    return events;
  }

  // ---- playing ----
  if (action.pause) {
    game.screen = 'paused';
    return events;
  }
  game.elapsed += dt;
  game.sessionTime += dt;
  if (game.marlaTimer > 0) game.marlaTimer -= dt;
  if (game.shake > 0) game.shake -= dt;
  if (game.flash > 0) game.flash -= dt;
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 0;
  }

  const diver = game.diver;
  const world = game.world;
  const contract = CONTRACTS[game.contractIndex];

  // Camera for pointer conversion (diver.js reads action.cameraX/Y).
  const cam = {
    x: clamp(diver.x - 640, 0, world.width - 1280),
    y: clamp(diver.y - 360, 0, world.height - 720),
  };
  action.cameraX = cam.x;
  action.cameraY = cam.y;

  const dev = stepDiver(diver, action, world, dt, contract.night);
  if (dev.firedHarpoon) {
    const res = resolveHarpoon(game);
    events.push({ type: 'harpoon', result: res });
    if (sfx) {
      sfx.harpoon();
      if (res?.kind === 'pickup') sfx.pickup(game.combo);
      if (res?.kind === 'defuse') sfx.defuse();
      if (res?.kind === 'stun') sfx.stun();
    }
  }
  if (dev.drowned) {
    events.push({ type: 'drowned' });
    if (sfx) sfx.hurt();
    loseLife(game, 'drowned');
    if (game.screen !== 'playing') return events;
  }

  // Salvage pickup by touch.
  for (const s of world.salvage) {
    if (s.taken) continue;
    if (Math.hypot(s.x - diver.x, s.y - diver.y) < s.radius + 16) {
      s.taken = true;
      const res = awardSalvage(game, s);
      events.push({ type: 'pickup', ...res, item: s });
      if (sfx) {
        if (s.kind === 'golden') sfx.golden();
        else sfx.pickup(game.combo);
      }
    }
  }

  // Air pockets refill the tank.
  for (const p of world.airPockets) {
    if (p.used) continue;
    if (Math.hypot(p.x - diver.x, p.y - diver.y) < 26 + 16) {
      p.used = true;
      diver.oxygen = 1;
      events.push({ type: 'air' });
      if (sfx) sfx.air();
    }
  }

  // Mines.
  for (const m of world.mines) {
    if (mineTriggered(m, diver)) {
      m.exploded = true;
      events.push({ type: 'explosion', x: m.x, y: m.y });
      if (sfx) sfx.explosion();
      const d = Math.hypot(diver.x - m.x, diver.y - m.y) || 1;
      diver.vx += ((diver.x - m.x) / d) * KNOCKBACK;
      diver.vy += ((diver.y - m.y) / d) * KNOCKBACK;
      loseLife(game, 'mine');
      if (game.screen !== 'playing') return events;
    }
  }

  // Eels.
  for (const e of world.eels) {
    stepEel(e, diver, dt);
    if (diver.invuln <= 0 && eelTouches(e, diver)) {
      events.push({ type: 'bitten' });
      if (sfx) sfx.hurt();
      loseLife(game, 'eel');
      if (game.screen !== 'playing') return events;
    }
  }

  // Leviathan.
  if (world.leviathan) {
    stepLeviathan(world.leviathan, diver, dt);
    if (diver.invuln <= 0 && leviathanTouches(world.leviathan, diver)) {
      events.push({ type: 'bitten' });
      if (sfx) sfx.hurt();
      loseLife(game, 'leviathan');
      if (game.screen !== 'playing') return events;
    }
  }

  // Low-oxygen warning, once per dive.
  if (!game.lowOxygenWarned && diver.oxygen < OXYGEN_LOW_WARN && diver.y > 150) {
    game.lowOxygenWarned = true;
    say(game, MARLA_LOW_OXYGEN);
    events.push({ type: 'lowOxygen' });
    if (sfx) sfx.lowOxygen();
  }

  // Half-quota cheer.
  if (!game.halfQuotaAnnounced && game.collectedValue >= contract.quota / 2) {
    game.halfQuotaAnnounced = true;
    say(game, MARLA_HALF_QUOTA);
  }

  // Quota made: the dive is complete.
  if (game.collectedValue >= contract.quota) {
    say(game, MARLA_QUOTA_DONE);
    events.push({ type: 'complete' });
    if (sfx) sfx.complete();
    completeContract(game);
    return events;
  }

  return events;
}

/** Stars earned for a contract (0 if never finished). */
export function starsFor(game, index) {
  return game.contractStars[index] || 0;
}

/** Buy a suit (0-based). Returns true if bought/selected. */
export function buySuit(game, index) {
  if (game.unlockedSuits.includes(index)) {
    game.suitIndex = index;
    return true;
  }
  const suit = SUITS[index];
  if (game.pearls >= suit.cost) {
    game.pearls -= suit.cost;
    game.unlockedSuits.push(index);
    game.suitIndex = index;
    return true;
  }
  return false;
}

/** Buy an upgrade level. Returns true if bought. */
export function buyUpgrade(game, id) {
  const up = UPGRADES.find((u) => u.id === id);
  const level = game.upgradeLevels[id] || 0;
  if (level >= up.costs.length) return false;
  const cost = up.costs[level];
  if (game.pearls < cost) return false;
  game.pearls -= cost;
  game.upgradeLevels[id] = level + 1;
  return true;
}

/**
 * Progression, earned not bought: suits and upgrade levels unlock
 * automatically when the diver's banked pearls cross their thresholds,
 * so the title screen always shows the next goal. Thresholds are
 * cumulative (a level's cost adds to the previous levels').
 */
export function autoUnlockProgress(game) {
  for (let i = 0; i < SUITS.length; i++) {
    if (!game.unlockedSuits.includes(i) && game.pearls >= SUITS[i].cost) {
      game.unlockedSuits.push(i);
    }
  }
  for (const up of UPGRADES) {
    let total = 0;
    let level = 0;
    for (const cost of up.costs) {
      total += cost;
      if (game.pearls >= total) level += 1;
    }
    if (level > (game.upgradeLevels[up.id] || 0)) {
      game.upgradeLevels[up.id] = level;
    }
  }
}

/** Light radius for the render (re-export for convenience). */
export { lightRadius };
export { remainingValue };
