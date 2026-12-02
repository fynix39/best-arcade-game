// GLOWTIDE — all drawing: the reef, the diver, the HUD, the screens.
// One canvas, 1280x720, everything drawn from the game state so a
// screenshot is exactly what a player sees.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, SURFACE_Y, FLOOR_Y,
  CONTRACTS, SUITS, UPGRADES, MAX_LIVES, DEEP_Y,
} from './config.js';
import { clamp, lerp } from './random.js';
import { lightRadius } from './diver.js';
import { remainingValue } from './world.js';
import { comboMult, starsFor } from './game.js';

const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";

// Suit colours, so the diver's rig reads at a glance.
const SUIT_COLORS = ['#37e0a0', '#4db2ff', '#c084fc'];
const SUIT_TRIM = ['#0b3d2e', '#0b2a4d', '#3b0764'];

// Particles spawned from game events (explosions, pickups). Visual only:
// they never change the game state, so they cannot desync a replay.
const particles = [];
export function spawnParticles(x, y, kind, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 220;
    particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.5, max: 1,
      color: kind === 'explosion' ? '#ff9f43' : kind === 'gold' ? '#ffd32a' : '#7df9ff',
      size: 2 + Math.random() * 4,
    });
  }
  if (particles.length > 400) particles.splice(0, particles.length - 400);
}
function stepParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96; p.vy *= 0.96;
  }
}

function fmt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** ---- the reef ---- */

function drawBackground(ctx, cam, time, night) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (night) {
    g.addColorStop(0, '#020617');
    g.addColorStop(0.5, '#04122e');
    g.addColorStop(1, '#010409');
  } else {
    g.addColorStop(0, '#0a4d6e');
    g.addColorStop(0.45, '#083a5e');
    g.addColorStop(1, '#03101f');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Godrays from the surface, swaying gently.
  ctx.save();
  ctx.globalAlpha = night ? 0.03 : 0.07;
  ctx.fillStyle = '#bfefff';
  for (let i = 0; i < 6; i++) {
    const bx = ((i * 260 + time * 12) % (VIEW_W + 400)) - 200;
    ctx.beginPath();
    ctx.moveTo(bx, -20);
    ctx.lineTo(bx + 60, -20);
    ctx.lineTo(bx + 180, VIEW_H);
    ctx.lineTo(bx + 60, VIEW_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sandy floor.
  const floorY = FLOOR_Y - cam.y;
  if (floorY < VIEW_H) {
    const fg = ctx.createLinearGradient(0, floorY, 0, VIEW_H);
    fg.addColorStop(0, '#8a6d3b');
    fg.addColorStop(1, '#3d2f16');
    ctx.fillStyle = fg;
    ctx.fillRect(0, Math.max(0, floorY), VIEW_W, VIEW_H - Math.max(0, floorY));
  }
}

function drawCorals(ctx, world, cam, time) {
  for (const c of world.corals) {
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    const sway = Math.sin(time * 1.2 + c.phase) * 0.12;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sway);
    ctx.strokeStyle = c.color;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let b = 0; b < c.branches; b++) {
      const a = -Math.PI / 2 + (b - (c.branches - 1) / 2) * 0.45;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(
        Math.cos(a) * c.r * 0.5, Math.sin(a) * c.r * 0.5,
        Math.cos(a) * c.r, Math.sin(a) * c.r,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawRocks(ctx, world, cam) {
  for (const r of world.rocks) {
    const sx = r.x - cam.x;
    const sy = r.y - cam.y;
    if (sx < -90 || sx > VIEW_W + 90 || sy < -90 || sy > VIEW_H + 90) continue;
    ctx.fillStyle = r.shade > 0.5 ? '#2b3a4a' : '#1d2836';
    ctx.beginPath();
    ctx.ellipse(sx, sy, r.r, r.r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCurrents(ctx, world, cam, time) {
  for (const c of world.currents) {
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    if (sx < -c.w || sx > VIEW_W + c.w || sy < -c.h || sy > VIEW_H + c.h) continue;
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#7df9ff';
    ctx.lineWidth = 2;
    const off = (time * 60) % 40;
    for (let i = -2; i <= 2; i++) {
      const px = sx + Math.cos(c.angle + Math.PI / 2) * i * 26;
      const py = sy + Math.sin(c.angle + Math.PI / 2) * i * 26;
      ctx.beginPath();
      for (let s = -1; s <= 1; s++) {
        const d = s * 40 + off - 40;
        const x = px + Math.cos(c.angle) * d;
        const y = py + Math.sin(c.angle) * d;
        if (s === -1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // Arrowhead at the leading end.
      const hx = px + Math.cos(c.angle) * (off + 10);
      const hy = py + Math.sin(c.angle) * (off + 10);
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(c.angle) * 10, hy + Math.sin(c.angle) * 10);
      ctx.lineTo(hx + Math.cos(c.angle + 2.6) * 12, hy + Math.sin(c.angle + 2.6) * 12);
      ctx.lineTo(hx + Math.cos(c.angle - 2.6) * 12, hy + Math.sin(c.angle - 2.6) * 12);
      ctx.closePath();
      ctx.fillStyle = '#7df9ff';
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSalvage(ctx, world, cam, time) {
  for (const s of world.salvage) {
    if (s.taken) continue;
    const sx = s.x - cam.x;
    const sy = s.y - cam.y + Math.sin(time * 2 + s.phase) * 4;
    if (sx < -40 || sx > VIEW_W + 40 || sy < -40 || sy > VIEW_H + 40) continue;
    const pulse = 0.7 + 0.3 * Math.sin(time * 3 + s.phase);
    if (s.kind === 'pearl') {
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 26 * pulse);
      g.addColorStop(0, 'rgba(125,249,255,0.9)');
      g.addColorStop(0.4, 'rgba(125,249,255,0.25)');
      g.addColorStop(1, 'rgba(125,249,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 26 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#dffaff';
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7df9ff';
      ctx.beginPath(); ctx.arc(sx - 2, sy - 2, 4, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'crate') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.sin(time + s.phase) * 0.08);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, 'rgba(255,211,42,0.5)');
      g.addColorStop(1, 'rgba(255,211,42,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b8860b';
      ctx.fillRect(-11, -11, 22, 22);
      ctx.strokeStyle = '#ffd32a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.beginPath();
      ctx.moveTo(-11, -11); ctx.lineTo(11, 11);
      ctx.moveTo(11, -11); ctx.lineTo(-11, 11);
      ctx.stroke();
      ctx.restore();
    } else { // golden pearl
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 44 * pulse);
      g.addColorStop(0, 'rgba(255,215,0,0.95)');
      g.addColorStop(0.35, 'rgba(255,180,0,0.4)');
      g.addColorStop(1, 'rgba(255,180,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 44 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd32a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + time * 0.5;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * 16, sy + Math.sin(a) * 16);
        ctx.lineTo(sx + Math.cos(a) * 22, sy + Math.sin(a) * 22);
        ctx.stroke();
      }
    }
  }
}

function drawMines(ctx, world, cam, time, diver) {
  for (const m of world.mines) {
    if (m.exploded) continue;
    const sx = m.x - cam.x;
    const sy = m.y - cam.y;
    if (sx < -50 || sx > VIEW_W + 50 || sy < -50 || sy > VIEW_H + 50) continue;
    const near = diver ? Math.hypot(m.x - diver.x, m.y - diver.y) < 200 : false;
    const blink = near ? (Math.sin(time * 10) > 0 ? 1 : 0.25) : 0.6;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9aa3b2';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + m.phase;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
      ctx.lineTo(Math.cos(a) * 24, Math.sin(a) * 24);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,59,48,${blink})`;
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawEelBody(ctx, x, y, heading, length, radius, color, time, phase) {
  // A segmented sine body trailing behind the head.
  const segs = 7;
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const bx = x - Math.cos(heading) * t * length + Math.sin(time * 6 + phase - t * 5) * 8 * t;
    const by = y - Math.sin(heading) * t * length + Math.cos(time * 6 + phase - t * 5) * 8 * t;
    const r = radius * (1 - t * 0.55);
    ctx.fillStyle = i === 0 ? color : shade(color, -0.25 * t);
    ctx.beginPath(); ctx.arc(bx, by, Math.max(2, r), 0, Math.PI * 2); ctx.fill();
  }
  // Eye.
  const ex = x + Math.cos(heading) * radius * 0.5;
  const ey = y + Math.sin(heading) * radius * 0.5;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(ex, ey, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(ex + Math.cos(heading) * 1.5, ey + Math.sin(heading) * 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt * 255, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) + amt * 255, 0, 255) | 0;
  const b = clamp((n & 255) + amt * 255, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

function drawEels(ctx, world, cam, time, diver) {
  for (const e of world.eels) {
    const sx = e.x - cam.x;
    const sy = e.y - cam.y;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
    let heading;
    if (e.state === 'chase' && diver) {
      heading = Math.atan2(diver.y - e.y, diver.x - e.x);
    } else {
      heading = Math.atan2(e.by - e.ay, e.bx - e.ax) * e.dir;
      if (e.dir < 0) heading += Math.PI;
    }
    if (e.stun > 0) {
      // Stunned: drifting, stars circling.
      ctx.save();
      ctx.globalAlpha = 0.6;
      drawEelBody(ctx, sx, sy, heading, 90, 18, '#8e9bb0', time, e.phase);
      ctx.restore();
      text(ctx, '✦', sx, sy - 30, 18, '#ffd32a');
    } else {
      drawEelBody(ctx, sx, sy, heading, 90, 18, '#e0566e', time, e.phase);
    }
  }
  if (world.leviathan) {
    const lv = world.leviathan;
    const sx = lv.x - cam.x;
    const sy = lv.y - cam.y;
    if (sx > -300 && sx < VIEW_W + 300 && sy > -300 && sy < VIEW_H + 300) {
      const heading = lv.state === 'chase' && diver
        ? Math.atan2(diver.y - lv.y, diver.x - lv.x)
        : lv.angle + Math.PI / 2;
      drawEelBody(ctx, sx, sy, heading, 260, 46, '#6d28d9', time, lv.phase);
      text(ctx, 'LEVIATHAN', sx, sy - 70, 16, '#e9d5ff');
    }
  }
}

function drawAirPockets(ctx, world, cam, time) {
  for (const p of world.airPockets) {
    if (p.used) continue;
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    for (let i = 0; i < 5; i++) {
      const by = sy - 14 + Math.sin(time * 2 + p.phase + i) * 6 - i * 6;
      const bx = sx + Math.cos(time * 1.5 + p.phase + i * 1.3) * 6;
      ctx.strokeStyle = 'rgba(190,240,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, by, 3 + i * 0.8, 0, Math.PI * 2); ctx.stroke();
    }
    text(ctx, 'AIR', sx, sy + 26, 13, '#bfefff');
  }
}

function drawDiver(ctx, diver, cam, time, suitIndex, harpoonFlash) {
  const sx = diver.x - cam.x;
  const sy = diver.y - cam.y;
  const color = SUIT_COLORS[suitIndex] || SUIT_COLORS[0];
  const trim = SUIT_TRIM[suitIndex] || SUIT_TRIM[0];
  const blink = diver.invuln > 0 && Math.floor(time * 12) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  ctx.translate(sx, sy);
  ctx.scale(diver.facing, 1);
  // Fins, kicking.
  const kick = Math.sin(diver.kick * 6) * 6;
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-12, 2); ctx.lineTo(-26, -6 + kick); ctx.lineTo(-26, 8 + kick); ctx.closePath();
  ctx.fill();
  // Tank.
  ctx.fillStyle = '#cbd5e1';
  roundRect(ctx, -14, -16, 10, 26, 4);
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-14, -16, 10, 5);
  // Body.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head + mask.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(13, -3, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0ea5e9';
  roundRect(ctx, 10, -7, 10, 7, 3);
  ctx.fill();
  // Harpoon gun pointing at the aim.
  const aimA = Math.atan2(diver.aimY - diver.y, diver.aimX - diver.x);
  ctx.save();
  ctx.rotate(diver.facing === 1 ? aimA : Math.PI - aimA);
  ctx.fillStyle = '#475569';
  ctx.fillRect(8, -2, 22, 4);
  ctx.restore();
  ctx.restore();

  // Harpoon line flash.
  if (harpoonFlash > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(harpoonFlash * 4, 0, 1);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(diver.aimX - cam.x, diver.aimY - cam.y);
    ctx.stroke();
    ctx.restore();
  }
  return { sx, sy };
}

function drawBubbles(ctx, diver, cam, time) {
  // A thin trail of bubbles from the diver's regulator.
  for (let i = 0; i < 4; i++) {
    const t = ((time * 0.7 + i * 0.25) % 1);
    const bx = diver.x - cam.x - 8 + Math.sin(time * 3 + i) * 4;
    const by = diver.y - cam.y - 14 - t * 46;
    ctx.strokeStyle = `rgba(190,240,255,${0.7 * (1 - t)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(bx, by, 2 + t * 2, 0, Math.PI * 2); ctx.stroke();
  }
}

/** The darkness overlay with the diver's light punched out of it. */
let lightCanvas = null;
function drawDarkness(ctx, diver, cam, time, night) {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.fillStyle = night ? 'rgba(1,4,12,0.72)' : 'rgba(2,10,28,0.5)';
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const sx = diver.x - cam.x;
  const sy = diver.y - cam.y;
  const r = lightRadius(diver, night);
  lctx.globalCompositeOperation = 'destination-out';
  const g = lctx.createRadialGradient(sx, sy, r * 0.25, sx, sy, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  lctx.fillStyle = g;
  lctx.beginPath(); lctx.arc(sx, sy, r, 0, Math.PI * 2); lctx.fill();
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

/** ---- HUD ---- */

function drawHUD(ctx, game) {
  const contract = CONTRACTS[game.contractIndex];
  const diver = game.diver;

  // Top bar: translucent strip so the score reads over any reef.
  ctx.fillStyle = 'rgba(2,12,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, 64);

  // Lives, top-left corner.
  text(ctx, 'LIVES', 24, 18, 13, '#94a3b8', 'left');
  for (let i = 0; i < MAX_LIVES; i++) {
    const hx = 30 + i * 30;
    const hy = 40;
    ctx.fillStyle = i < game.lives ? '#ff5d73' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 6);
    ctx.bezierCurveTo(hx - 10, hy - 4, hx - 5, hy - 12, hx, hy - 5);
    ctx.bezierCurveTo(hx + 5, hy - 12, hx + 10, hy - 4, hx, hy + 6);
    ctx.fill();
  }

  // Score, top centre — the biggest number on screen.
  text(ctx, `SCORE  ${fmt(game.score)}`, VIEW_W / 2, 24, 30, '#ffffff');
  // Quota progress under the score.
  const quotaFrac = clamp(game.collectedValue / contract.quota, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  roundRect(ctx, VIEW_W / 2 - 130, 44, 260, 10, 5);
  ctx.fill();
  ctx.fillStyle = quotaFrac >= 1 ? '#37e0a0' : '#ffd32a';
  roundRect(ctx, VIEW_W / 2 - 130, 44, 260 * quotaFrac, 10, 5);
  ctx.fill();
  text(ctx, `QUOTA  ${fmt(game.collectedValue)} / ${fmt(contract.quota)}`, VIEW_W / 2, 62, 11, '#cbd5e1');

  // Contract + pearls, top-right corner.
  text(ctx, `CONTRACT ${game.contractIndex + 1}/8`, VIEW_W - 24, 18, 13, '#94a3b8', 'right');
  text(ctx, contract.name, VIEW_W - 24, 38, 16, '#ffd32a', 'right');
  text(ctx, `◉ ${fmt(game.pearls)}`, VIEW_W - 24, 56, 13, '#7df9ff', 'right');

  // Oxygen bar, bottom-left.
  const ox = diver.oxygen;
  const oxColor = ox > 0.5 ? '#37e0a0' : ox > 0.25 ? '#ffb020' : '#ff3b30';
  text(ctx, 'OXYGEN', 24, VIEW_H - 52, 13, '#94a3b8', 'left');
  ctx.fillStyle = 'rgba(2,12,28,0.6)';
  roundRect(ctx, 24, VIEW_H - 44, 220, 16, 8);
  ctx.fill();
  ctx.fillStyle = oxColor;
  roundRect(ctx, 24, VIEW_H - 44, 220 * ox, 16, 8);
  ctx.fill();
  text(ctx, `${Math.ceil(ox * diver.tankSeconds)}s`, 252, VIEW_H - 35, 13, oxColor, 'left');
  if (ox < 0.3) {
    const pulse = 0.6 + 0.4 * Math.sin(game.time * 8);
    text(ctx, 'LOW AIR!', 24, VIEW_H - 70, 15, `rgba(255,59,48,${pulse})`, 'left');
  }

  // Combo, bottom-right.
  if (game.combo >= 2) {
    text(ctx, `COMBO ×${comboMult(game).toFixed(2)}`, VIEW_W - 24, VIEW_H - 36, 22, '#ffd32a', 'right');
    text(ctx, `${game.combo} in a row`, VIEW_W - 24, VIEW_H - 14, 12, '#cbd5e1', 'right');
  }

  // Depth, right edge.
  const depth = Math.max(0, Math.round((diver.y - SURFACE_Y) / 10));
  text(ctx, `DEPTH ${depth}m`, VIEW_W - 24, VIEW_H / 2, 13, 'rgba(203,213,225,0.7)', 'right');

  // Marla's radio line, bottom centre.
  if (game.marlaTimer > 0) {
    const w = Math.min(760, 40 + game.marla.length * 8.4);
    ctx.fillStyle = 'rgba(2,12,28,0.7)';
    roundRect(ctx, VIEW_W / 2 - w / 2, VIEW_H - 96, w, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,249,255,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, `MARLA:  ${game.marla}`, VIEW_W / 2, VIEW_H - 78, 15, '#bfefff');
  }

  // Harpoon aim reticle at the mouse.
  if (diver && game.pointer) {
    const px = game.pointer.x;
    const py = game.pointer.y;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 14, py); ctx.lineTo(px - 6, py);
    ctx.moveTo(px + 6, py); ctx.lineTo(px + 14, py);
    ctx.moveTo(px, py - 14); ctx.lineTo(px, py - 6);
    ctx.moveTo(px, py + 6); ctx.lineTo(px, py + 14);
    ctx.stroke();
  }
}

/** ---- screens ---- */

function drawTitle(ctx, game) {
  // Attract reef behind the cards.
  const at = game.attract;
  if (at) {
    const cam = {
      x: clamp(at.diver.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
      y: clamp(at.diver.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
    };
    drawBackground(ctx, cam, game.time, false);
    drawCorals(ctx, at.world, cam, game.time);
    drawRocks(ctx, at.world, cam);
    drawSalvage(ctx, at.world, cam, game.time);
    drawDiver(ctx, at.diver, cam, game.time, 0, 0);
    drawDarkness(ctx, at.diver, cam, game.time, false);
  }
  ctx.fillStyle = 'rgba(1,6,18,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Title.
  text(ctx, 'GLOWTIDE', VIEW_W / 2, 74, 76, '#7df9ff');
  text(ctx, 'S A L V A G E   D I V E R   O F   T H E   N E O N   R E E F', VIEW_W / 2, 122, 17, '#ffd32a');
  text(ctx, `◉ ${fmt(game.pearls)} pearls banked`, VIEW_W - 24, 30, 15, '#7df9ff', 'right');

  // Contract cards: 4 x 2 grid.
  const cardW = 284; const cardH = 128; const gap = 16;
  const x0 = (VIEW_W - (cardW * 4 + gap * 3)) / 2;
  const y0 = 158;
  CONTRACTS.forEach((c, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = x0 + col * (cardW + gap);
    const y = y0 + row * (cardH + gap);
    const unlocked = game.unlockedContracts.includes(i);
    const selected = game.contractIndex === i;
    ctx.fillStyle = selected ? 'rgba(125,249,255,0.22)' : 'rgba(2,12,28,0.72)';
    roundRect(ctx, x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#7df9ff' : 'rgba(148,163,184,0.35)';
    ctx.lineWidth = selected ? 2.5 : 1;
    ctx.stroke();
    if (!unlocked) {
      text(ctx, `🔒  ${c.id}`, x + 16, y + 22, 15, '#64748b', 'left');
      text(ctx, '???', x + 16, y + 52, 20, '#475569', 'left');
      text(ctx, 'Finish the previous dive', x + 16, y + 84, 13, '#475569', 'left');
      return;
    }
    text(ctx, `${c.id} — ${c.name}`, x + 16, y + 22, 15, '#ffffff', 'left');
    const stars = starsFor(game, i);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), x + 16, y + 48, 16, '#ffd32a', 'left');
    text(ctx, `Quota ${fmt(c.quota)}`, x + 16, y + 74, 13, '#cbd5e1', 'left');
    const tags = [];
    if (c.night) tags.push('NIGHT');
    if (c.leviathan) tags.push('LEVIATHAN');
    if (c.eels >= 4) tags.push('EELS');
    if (c.mines >= 16) tags.push('MINES');
    if (c.currents >= 5) tags.push('STORM');
    if (c.golden > 0) tags.push(`${c.golden}× GOLD`);
    text(ctx, tags.join(' · ') || 'CALM WATER', x + 16, y + 98, 12, '#7df9ff', 'left');
    text(ctx, `[${i + 1}]`, x + cardW - 16, y + 22, 13, '#64748b', 'right');
  });

  // Suit selector row.
  const sy = y0 + cardH * 2 + gap + 22;
  text(ctx, 'YOUR RIG  —  Q / E to change', VIEW_W / 2, sy, 14, '#94a3b8');
  SUITS.forEach((s, i) => {
    const w = 300; const h = 62;
    const x = VIEW_W / 2 - (w * 3 + 32) / 2 + i * (w + 16);
    const y = sy + 16;
    const owned = game.unlockedSuits.includes(i);
    const selected = game.suitIndex === i;
    ctx.fillStyle = selected ? 'rgba(255,211,42,0.2)' : 'rgba(2,12,28,0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd32a' : 'rgba(148,163,184,0.35)';
    ctx.lineWidth = selected ? 2.5 : 1;
    ctx.stroke();
    ctx.fillStyle = SUIT_COLORS[i];
    ctx.beginPath(); ctx.arc(x + 24, y + h / 2, 12, 0, Math.PI * 2); ctx.fill();
    text(ctx, s.name, x + 44, y + 20, 15, '#ffffff', 'left');
    // Second line, clipped to the card: locked suits show only the price,
    // owned suits show the description, ellipsised to fit.
    const line2 = owned ? s.desc : `◉ ${fmt(s.cost)} to unlock`;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 44, y + 30, w - 56, 20);
    ctx.clip();
    ctx.font = `700 11px ${FONT}`;
    let shown = line2;
    while (shown.length > 1 && ctx.measureText(shown).width > w - 56) {
      shown = shown.slice(0, -1);
    }
    if (shown.length < line2.length) shown = shown.slice(0, -1) + '…';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = owned ? '#cbd5e1' : '#ffd32a';
    ctx.fillText(shown, x + 44, y + 42);
    ctx.restore();
  });

  // Upgrades row (auto-earned with banked pearls; next threshold shown).
  const uy = sy + 16 + 62 + 14;
  UPGRADES.forEach((u, i) => {
    const level = game.upgradeLevels[u.id] || 0;
    const maxed = level >= u.costs.length;
    const nextAt = maxed ? null : u.costs.slice(0, level + 1).reduce((a, b) => a + b, 0);
    text(ctx, `${u.name} ${'●'.repeat(level)}${'○'.repeat(u.costs.length - level)}  ${maxed ? 'MAX' : `next at ◉ ${fmt(nextAt)}`} — ${u.desc}`,
      VIEW_W / 2, uy + i * 20, 13, maxed ? '#37e0a0' : '#cbd5e1');
  });

  // Footer: controls + start prompt.
  const blink = 0.6 + 0.4 * Math.sin(game.time * 3);
  text(ctx, 'PRESS 1–8 OR ENTER TO DIVE', VIEW_W / 2, VIEW_H - 52, 19, `rgba(255,255,255,${blink})`);
  text(ctx, 'WASD / Arrows — swim   ·   Mouse — aim harpoon   ·   Click / Space — fire   ·   Shift — boost   ·   P — pause   ·   M — mute',
    VIEW_W / 2, VIEW_H - 24, 13, '#94a3b8');
}

function drawComplete(ctx, game) {
  ctx.fillStyle = 'rgba(1,6,18,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const b = game.breakdown;
  const contract = CONTRACTS[game.contractIndex];
  text(ctx, 'CONTRACT COMPLETE', VIEW_W / 2, 130, 52, '#37e0a0');
  text(ctx, `${contract.id} — ${contract.name}`, VIEW_W / 2, 178, 20, '#ffffff');
  const stars = '★'.repeat(game.stars) + '☆'.repeat(3 - game.stars);
  text(ctx, stars, VIEW_W / 2, 240, 56, '#ffd32a');
  const lines = [
    ['Salvage collected', fmt(b.salvage)],
    ['Time bonus', `+${fmt(b.time)}`],
    ['Oxygen bonus', `+${fmt(b.oxygen)}`],
    ['TOTAL', fmt(b.total)],
  ];
  lines.forEach(([label, value], i) => {
    const y = 310 + i * 40;
    const last = i === lines.length - 1;
    text(ctx, label, VIEW_W / 2 - 180, y, last ? 22 : 18, last ? '#ffd32a' : '#cbd5e1', 'left');
    text(ctx, value, VIEW_W / 2 + 180, y, last ? 22 : 18, last ? '#ffd32a' : '#ffffff', 'right');
  });
  text(ctx, `Session score  ${fmt(game.sessionScore)}   ·   Pearls banked  ◉ ${fmt(game.pearls)}`,
    VIEW_W / 2, 500, 16, '#7df9ff');
  const next = game.contractIndex + 1;
  if (next < CONTRACTS.length) {
    text(ctx, `Contract ${next + 1} unlocked: ${CONTRACTS[next].name}`, VIEW_W / 2, 536, 16, '#37e0a0');
  } else {
    text(ctx, 'All eight contracts complete — the reef is yours, diver.', VIEW_W / 2, 536, 16, '#37e0a0');
  }
  const blink = 0.6 + 0.4 * Math.sin(game.time * 3);
  text(ctx, 'PRESS ENTER — BACK TO THE HARBOUR', VIEW_W / 2, 610, 19, `rgba(255,255,255,${blink})`);
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10,2,8,0.85)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'THE REEF KEEPS ITS SECRETS', VIEW_W / 2, 130, 44, '#ff5d73');
  text(ctx, 'GAME OVER', VIEW_W / 2, 185, 26, '#ffffff');
  text(ctx, 'FINAL SCORE', VIEW_W / 2, 260, 18, '#94a3b8');
  text(ctx, fmt(game.finalScore), VIEW_W / 2, 320, 72, '#ffd32a');
  const done = Object.keys(game.contractStars).length;
  const stats = [
    ['Contracts completed', `${done} / 8`],
    ['Salvage taken', fmt(game.salvageTaken)],
    ['Best combo', `×${(1 + 0.25 * Math.min(game.bestCombo, 8)).toFixed(2)}  (${game.bestCombo} pickups)`],
    ['Mines defused', fmt(game.minesDefused)],
    ['Eels stunned', fmt(game.eelsStunned)],
    ['Dive time', `${Math.round(game.sessionTime)}s`],
  ];
  stats.forEach(([label, value], i) => {
    const y = 400 + i * 32;
    text(ctx, label, VIEW_W / 2 - 180, y, 16, '#cbd5e1', 'left');
    text(ctx, value, VIEW_W / 2 + 180, y, 16, '#ffffff', 'right');
  });
  const blink = 0.6 + 0.4 * Math.sin(game.time * 3);
  text(ctx, 'PRESS R TO DIVE AGAIN', VIEW_W / 2, 620, 19, `rgba(255,255,255,${blink})`);
}

function drawPaused(ctx, game) {
  ctx.fillStyle = 'rgba(1,6,18,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 20, 52, '#ffffff');
  text(ctx, 'Press P to keep diving', VIEW_W / 2, VIEW_H / 2 + 40, 18, '#cbd5e1');
}

/** ---- main render entry ---- */

export function render(ctx, game, harpoonFlash = 0) {
  stepParticles(1 / 60);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  if (game.screen === 'title') {
    drawTitle(ctx, game);
    return;
  }
  if (game.screen === 'complete') {
    // Keep the reef visible behind the panel: re-render the last dive.
    if (game.world && game.diver) renderWorld(ctx, game, harpoonFlash);
    drawComplete(ctx, game);
    return;
  }
  if (game.screen === 'gameover') {
    if (game.world && game.diver) renderWorld(ctx, game, harpoonFlash);
    drawGameOver(ctx, game);
    return;
  }
  if (game.screen === 'paused') {
    renderWorld(ctx, game, harpoonFlash);
    drawPaused(ctx, game);
    return;
  }
  renderWorld(ctx, game, harpoonFlash);
}

function renderWorld(ctx, game, harpoonFlash) {
  const world = game.world;
  const diver = game.diver;
  if (!world || !diver) return;
  const contract = CONTRACTS[game.contractIndex];
  const time = game.time;

  // Screen shake.
  let sx = 0; let sy = 0;
  if (game.shake > 0) {
    const m = game.shake * 14;
    sx = Math.sin(time * 71) * m;
    sy = Math.cos(time * 57) * m;
  }
  const cam = {
    x: clamp(diver.x - VIEW_W / 2, 0, WORLD_W - VIEW_W) + sx,
    y: clamp(diver.y - VIEW_H / 2, 0, WORLD_H - VIEW_H) + sy,
  };

  drawBackground(ctx, cam, time, contract.night);
  drawCorals(ctx, world, cam, time);
  drawRocks(ctx, world, cam);
  drawCurrents(ctx, world, cam, time);
  drawAirPockets(ctx, world, cam, time);
  drawSalvage(ctx, world, cam, time);
  drawMines(ctx, world, cam, time, diver);
  drawEels(ctx, world, cam, time, diver);
  // Particles (world space).
  ctx.save();
  for (const p of particles) {
    const px = p.x - cam.x;
    const py = p.y - cam.y;
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  drawDiver(ctx, diver, cam, time, game.suitIndex, harpoonFlash);
  drawBubbles(ctx, diver, cam, time);
  drawDarkness(ctx, diver, cam, time, contract.night);

  // Red flash on damage.
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,30,30,${clamp(game.flash, 0, 0.35)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (game.screen === 'playing') drawHUD(ctx, game);
}
