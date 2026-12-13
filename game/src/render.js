// render.js — painting Wispwood Labyrinth on the canvas.
// One job: the maze, its keepers and wardens, the ledger panel with the
// filling map, and every screen (menu, pause, clear, victory, defeat).

import { VIEW_W, VIEW_H, PANEL_X, TILE, LEVELS, DIFFICULTIES, formatTime, formatCount } from './config.js';
import { hash2 } from './maze.js';
import { mouse } from './input.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const INK = '#f0e8d2';
const DIM = '#b9b096';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = '') {
  ctx.font = `${weight} ${size}px ${SERIF}`.trim();
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function exploredPercentOf(depth) {
  return Math.min(100, Math.round(100 * depth.exploredFloor / Math.max(1, depth.layout.floorTiles)));
}

// ---------------------------------------------------------------- world

function drawFloorTile(ctx, depth, tx, ty, sx, sy) {
  const theme = depth.level.theme;
  ctx.fillStyle = (tx + ty) % 2 ? theme.floorA : theme.floorB;
  ctx.fillRect(sx, sy, TILE, TILE);
  const h1 = hash2(tx, ty, depth.maze.seed);
  if (h1 > 0.72) {                       // a worn flagstone crack
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx + 8 + h1 * 14, sy + 10);
    ctx.lineTo(sx + 18 + h1 * 10, sy + 24);
    ctx.lineTo(sx + 12 + h1 * 16, sy + 38);
    ctx.stroke();
  }
  if (h1 < 0.16) {                       // scattered grit
    ctx.fillStyle = 'rgba(255,244,214,0.10)';
    for (let i = 0; i < 4; i++) {
      const gx = sx + 6 + hash2(tx * 7 + i, ty, 3) * 34;
      const gy = sy + 6 + hash2(tx, ty * 7 + i, 5) * 34;
      ctx.fillRect(gx, gy, 2.4, 2.4);
    }
  }
}

function drawWallTile(ctx, depth, tx, ty, sx, sy, t) {
  const theme = depth.level.theme;
  const { maze } = depth;
  const floorBelow = ty + 1 < maze.h && !maze.tiles[(ty + 1) * maze.w + tx];
  ctx.fillStyle = theme.wallEdge;
  ctx.fillRect(sx, sy, TILE, TILE);
  const lift = floorBelow ? 7 : 3;       // walls loom over the path below
  ctx.fillStyle = theme.wall;
  rr(ctx, sx + 1.5, sy + 1.5, TILE - 3, TILE - 3 - lift, 7);
  ctx.fill();
  ctx.fillStyle = theme.wallTop;
  rr(ctx, sx + 4, sy + 3.5, TILE - 8, TILE - 12 - lift, 6);
  ctx.fill();
  // Hedge-dark mottling and a few bright leaves, fixed per tile.
  for (let i = 0; i < 5; i++) {
    const hx = sx + 6 + hash2(tx * 13 + i, ty * 3, 11) * 32;
    const hy = sy + 6 + hash2(tx * 3, ty * 13 + i, 13) * (TILE - 18 - lift);
    ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,230,0.10)';
    ctx.beginPath();
    ctx.arc(hx, hy, 3.4 + hash2(i, tx + ty, 17) * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (floorBelow) {                      // shadow lip onto the corridor
    const grad = ctx.createLinearGradient(0, sy + TILE - lift, 0, sy + TILE + 9);
    grad.addColorStop(0, 'rgba(0,0,0,0.34)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy + TILE - lift, TILE, lift + 9);
  }
  // A wall torch now and then, where the hedge meets a path.
  if (floorBelow && hash2(tx, ty, 977) > 0.93) {
    const fx = sx + TILE / 2, fy = sy + TILE - 12;
    ctx.strokeStyle = '#5a4028';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(fx, fy + 9); ctx.lineTo(fx, fy); ctx.stroke();
    const flick = 1 + Math.sin(t * 11 + tx * 3.1) * 0.16;
    const glow = ctx.createRadialGradient(fx, fy - 4, 2, fx, fy - 4, 46 * flick);
    glow.addColorStop(0, 'rgba(255,196,96,0.5)');
    glow.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(fx, fy - 4, 46 * flick, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf7a';
    ctx.beginPath();
    ctx.ellipse(fx, fy - 5, 4.6, 8 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(fx, fy - 3.4, 2.2, 4.4 * flick, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExitPortal(ctx, depth, sx, sy, t) {
  const theme = depth.level.theme;
  const cx = sx + TILE / 2, cy = sy + TILE / 2;
  const pulse = 1 + Math.sin(t * 2.6) * 0.07;
  // Beacon: a column of light so the way out is worth finding.
  const beam = ctx.createLinearGradient(0, cy - 190, 0, cy);
  beam.addColorStop(0, 'rgba(255,226,122,0)');
  beam.addColorStop(1, 'rgba(255,226,122,0.30)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy - 190); ctx.lineTo(cx + 7, cy - 190);
  ctx.lineTo(cx + 20, cy); ctx.lineTo(cx - 20, cy);
  ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 74 * pulse);
  glow.addColorStop(0, 'rgba(255,240,180,0.85)');
  glow.addColorStop(0.45, 'rgba(255,210,90,0.34)');
  glow.addColorStop(1, 'rgba(255,210,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 74 * pulse, 0, Math.PI * 2); ctx.fill();
  // Stone arch with a swirling gold heart.
  ctx.fillStyle = '#3a3428';
  rr(ctx, cx - 19, cy - 24, 38, 46, 16); ctx.fill();
  ctx.fillStyle = '#574c36';
  rr(ctx, cx - 19, cy - 24, 38, 12, 8); ctx.fill();
  const swirl = ctx.createRadialGradient(cx, cy - 2, 1, cx, cy - 2, 17);
  swirl.addColorStop(0, '#fffbe8');
  swirl.addColorStop(0.55, theme.accent);
  swirl.addColorStop(1, 'rgba(190,120,30,0.15)');
  ctx.fillStyle = swirl;
  ctx.beginPath(); ctx.ellipse(cx, cy - 1, 13.5 * pulse, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,200,0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = t * 1.7 + i * 2.1;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 6 + i * 4.4, a, a + 1.9);
    ctx.stroke();
  }
  // The carved sign.
  ctx.fillStyle = '#241d12';
  rr(ctx, cx - 27, cy - 47, 54, 19, 5); ctx.fill();
  ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.4;
  rr(ctx, cx - 27, cy - 47, 54, 19, 5); ctx.stroke();
  text(ctx, 'WAY OUT', cx, cy - 37, 12.5, theme.accent, 'center', 'bold');
}

function drawGate(ctx, depth, gate, sx, sy) {
  const cx = sx + TILE / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(sx + 3, sy + TILE - 8, TILE - 6, 6);
  if (gate.open) {
    ctx.fillStyle = '#6b5836';
    rr(ctx, sx + 1, sy + 4, 9, TILE - 8, 3); ctx.fill();
    rr(ctx, sx + TILE - 10, sy + 4, 9, TILE - 8, 3); ctx.fill();
    text(ctx, 'open', cx, sy + TILE - 8, 10.5, 'rgba(240,232,210,0.75)', 'center', 'italic');
    return;
  }
  // Portcullis: iron bars, cross beam, and a fat brass lock.
  ctx.fillStyle = '#2e2a33';
  ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
  for (let i = 0; i < 5; i++) {
    const bx = sx + 7 + i * 8.4;
    const grad = ctx.createLinearGradient(bx, 0, bx + 5, 0);
    grad.addColorStop(0, '#4a4554'); grad.addColorStop(0.5, '#8d86a0'); grad.addColorStop(1, '#37333f');
    ctx.fillStyle = grad;
    ctx.fillRect(bx, sy + 3, 5, TILE - 6);
    ctx.beginPath();
    ctx.moveTo(bx, sy + TILE - 3); ctx.lineTo(bx + 5, sy + TILE - 3); ctx.lineTo(bx + 2.5, sy + TILE + 2);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#54492e';
  ctx.fillRect(sx + 2, sy + 9, TILE - 4, 6);
  ctx.fillRect(sx + 2, sy + TILE - 16, TILE - 4, 6);
  ctx.fillStyle = '#c9a227';
  rr(ctx, cx - 9, sy + TILE / 2 - 8, 18, 17, 4); ctx.fill();
  ctx.strokeStyle = '#8a6d14'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, sy + TILE / 2 - 8, 6.5, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#4a3808';
  ctx.beginPath(); ctx.arc(cx, sy + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 1.4, sy + TILE / 2, 2.8, 6);
}

function drawGem(ctx, x, y, t, hue) {
  const bob = Math.sin(t * 3 + x * 2.2 + y) * 2.4;
  const colours = ['#7fe7d2', '#ff9ecf', '#9ecbff', '#ffe27a'];
  const colour = colours[Math.floor(hue * colours.length) % colours.length];
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, 17);
  glow.addColorStop(0, 'rgba(255,255,255,0.5)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y + bob, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - 10 + bob); ctx.lineTo(x + 7.5, y + bob);
  ctx.lineTo(x, y + 11 + bob); ctx.lineTo(x - 7.5, y + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y - 10 + bob); ctx.lineTo(x + 7.5, y + bob); ctx.lineTo(x, y + bob);
  ctx.closePath(); ctx.fill();
}

function drawKey(ctx, x, y, t) {
  const bob = Math.sin(t * 2.6 + x) * 2.6;
  const glow = ctx.createRadialGradient(x, y + bob, 1, x, y + bob, 26);
  glow.addColorStop(0, 'rgba(255,217,122,0.55)');
  glow.addColorStop(1, 'rgba(255,217,122,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y + bob, 26, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6 + Math.sin(t * 1.8) * 0.12);
  ctx.strokeStyle = '#e8b93c';
  ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.arc(-8, 0, 6.4, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(15, 0); ctx.stroke();
  ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(10, 6.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(15, 8.5); ctx.stroke();
  ctx.restore();
}

function drawOil(ctx, x, y, t) {
  const bob = Math.sin(t * 2.2 + y * 1.7) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 13, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a22';
  rr(ctx, x - 7, y - 4 + bob, 14, 17, 5); ctx.fill();
  ctx.fillStyle = '#a86a32';
  rr(ctx, x - 7, y - 4 + bob, 14, 6, 5); ctx.fill();
  ctx.fillStyle = '#ffb35c';
  ctx.beginPath(); ctx.arc(x, y + 5 + bob, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3a1a';
  ctx.fillRect(x - 2.6, y - 10 + bob, 5.2, 6);
}

function drawKeeper(ctx, depth, t) {
  const p = depth.player;
  const x = p.x * TILE - depth.cam.x;
  const y = p.y * TILE - depth.cam.y;
  const bob = p.moving ? Math.abs(Math.sin(p.stepPhase)) * 3 : Math.sin(t * 2.1) * 1.1;
  const blink = depth.invulnT > 0 && Math.floor(t * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(x, y + 15, 13, 4.6, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak
  const cloak = ctx.createLinearGradient(x, y - 20, x, y + 16);
  cloak.addColorStop(0, '#2f6f6a');
  cloak.addColorStop(1, '#1c4744');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x, y - 19 - bob);
  ctx.quadraticCurveTo(x + 14, y - 6 - bob, x + 11, y + 15);
  ctx.quadraticCurveTo(x, y + 19, x - 11, y + 15);
  ctx.quadraticCurveTo(x - 14, y - 6 - bob, x, y - 19 - bob);
  ctx.fill();
  // Scarf tails streaming behind
  ctx.strokeStyle = '#e0a83c';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  const sway = Math.sin(t * 5.2) * 3 - p.face * 4;
  ctx.beginPath();
  ctx.moveTo(x - p.face * 3, y - 11 - bob);
  ctx.quadraticCurveTo(x - p.face * 14, y - 6 + sway, x - p.face * 19, y + 3 + sway * 1.4);
  ctx.stroke();
  // Hood and face
  ctx.fillStyle = '#24524e';
  ctx.beginPath(); ctx.arc(x, y - 14 - bob, 10.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(x + p.face * 2.4, y - 12.6 - bob, 6.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#20303a';
  ctx.beginPath(); ctx.arc(x + p.face * 5.4, y - 13.4 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e0a83c';
  ctx.beginPath(); ctx.arc(x, y - 20.4 - bob, 3.1, 0, Math.PI * 2); ctx.fill();
  // The lantern, swinging from one hand
  const swing = Math.sin(p.stepPhase * 0.9 + 0.6) * (p.moving ? 5 : 1.6);
  const lx = x + p.face * 15 + swing * 0.4;
  const ly = y + 3 - bob * 0.4 + Math.abs(swing) * 0.5;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 58);
  glow.addColorStop(0, 'rgba(255,224,150,0.75)');
  glow.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(x + p.face * 8, y - 4 - bob); ctx.lineTo(lx, ly - 9); ctx.stroke();
  ctx.fillStyle = '#4a3a20';
  rr(ctx, lx - 6, ly - 9, 12, 17, 3); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  rr(ctx, lx - 3.8, ly - 5.6, 7.6, 10.4, 2); ctx.fill();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath(); ctx.ellipse(lx, ly, 2.1, 3.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, depth, warden, t) {
  const x = warden.x * TILE - depth.cam.x;
  const y = warden.y * TILE - depth.cam.y;
  const hover = Math.sin(t * 2.4 + warden.wobble) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, 12, 4.2, 0, 0, Math.PI * 2); ctx.fill();
  const robe = ctx.createLinearGradient(x, y - 22, x, y + 16);
  robe.addColorStop(0, warden.chasing ? '#5c2233' : '#3d2b4d');
  robe.addColorStop(1, '#1e1626');
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(x, y - 23 + hover);
  ctx.quadraticCurveTo(x + 15, y - 8 + hover, x + 12, y + 14 + hover * 0.4);
  for (let i = 0; i < 4; i++) {
    const fx = x + 12 - i * 8;
    ctx.lineTo(fx - 4, y + 9 + hover * 0.4 + Math.sin(t * 6 + i * 1.7 + warden.wobble) * 2.6);
    ctx.lineTo(fx - 8, y + 14 + hover * 0.4);
  }
  ctx.quadraticCurveTo(x - 15, y - 8 + hover, x, y - 23 + hover);
  ctx.fill();
  // Hood shadow and ember eyes
  ctx.fillStyle = '#120d18';
  ctx.beginPath(); ctx.ellipse(x + warden.face * 2, y - 14 + hover, 8, 9.4, 0, 0, Math.PI * 2); ctx.fill();
  const eyeColour = warden.chasing ? '#ff5a4a' : '#ffb35c';
  ctx.fillStyle = eyeColour;
  for (const off of [-3.4, 3.4]) {
    ctx.beginPath();
    ctx.arc(x + warden.face * 2 + off, y - 14.6 + hover, warden.chasing ? 2.1 : 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (warden.chasing) {
    text(ctx, '!', x, y - 38 + hover, 24, '#ff7a6b', 'center', 'bold');
  }
  // Cold blue lantern
  const lx = x - warden.face * 14, ly = y + 4 + hover;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 34);
  glow.addColorStop(0, 'rgba(140,190,255,0.55)');
  glow.addColorStop(1, 'rgba(140,190,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c3542';
  rr(ctx, lx - 5, ly - 7.4, 10, 14.4, 2.6); ctx.fill();
  ctx.fillStyle = '#bfe0ff';
  rr(ctx, lx - 3, ly - 4.4, 6, 8.6, 1.6); ctx.fill();
}

function drawWorld(ctx, state, t) {
  const depth = state.depth;
  const { maze, layout } = depth;
  const theme = depth.level.theme;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PANEL_X, VIEW_H);
  ctx.clip();
  if (depth.shake > 0) {
    ctx.translate((hash2(Math.floor(t * 60), 1) - 0.5) * depth.shake,
      (hash2(2, Math.floor(t * 60)) - 0.5) * depth.shake);
  }
  ctx.fillStyle = `rgb(${theme.fog})`;
  ctx.fillRect(-12, -12, PANEL_X + 24, VIEW_H + 24);

  const x0 = Math.max(0, Math.floor(depth.cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(depth.cam.y / TILE) - 1);
  const x1 = Math.min(maze.w - 1, Math.ceil((depth.cam.x + PANEL_X) / TILE) + 1);
  const y1 = Math.min(maze.h - 1, Math.ceil((depth.cam.y + VIEW_H) / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = tx * TILE - depth.cam.x, sy = ty * TILE - depth.cam.y;
      if (maze.tiles[ty * maze.w + tx]) drawWallTile(ctx, depth, tx, ty, sx, sy, t);
      else drawFloorTile(ctx, depth, tx, ty, sx, sy);
    }
  }

  // Breadcrumb trail: where the keeper has already walked.
  for (const dot of depth.trail) {
    const age = Math.min(1, dot.t / 26);
    ctx.fillStyle = `rgba(255,233,168,${0.34 * (1 - age)})`;
    ctx.beginPath();
    ctx.arc(dot.x * TILE - depth.cam.x, dot.y * TILE - depth.cam.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (depth.clickPath && depth.clickMark) {
    const mx = depth.clickMark.x * TILE - depth.cam.x;
    const my = depth.clickMark.y * TILE - depth.cam.y;
    ctx.strokeStyle = 'rgba(255,233,168,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(mx, my, 9 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
  }

  for (const oil of layout.oils) {
    if (!oil.taken) drawOil(ctx, (oil.x + 0.5) * TILE - depth.cam.x, (oil.y + 0.5) * TILE - depth.cam.y, t);
  }
  for (const gem of layout.gems) {
    if (!gem.taken) drawGem(ctx, (gem.x + 0.5) * TILE - depth.cam.x, (gem.y + 0.5) * TILE - depth.cam.y, t, gem.hue);
  }
  for (const key of layout.keys) {
    if (!key.taken) drawKey(ctx, (key.x + 0.5) * TILE - depth.cam.x, (key.y + 0.5) * TILE - depth.cam.y, t);
  }
  for (const gate of layout.gates) {
    drawGate(ctx, depth, gate, gate.x * TILE - depth.cam.x, gate.y * TILE - depth.cam.y);
  }
  drawExitPortal(ctx, depth, layout.exit.x * TILE - depth.cam.x, layout.exit.y * TILE - depth.cam.y, t);
  // Start marker: the mossy door you came in by.
  const startX = (layout.start.x + 0.5) * TILE - depth.cam.x;
  const startY = (layout.start.y + 0.5) * TILE - depth.cam.y;
  ctx.strokeStyle = 'rgba(240,232,210,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(startX, startY, 13, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'in', startX, startY, 11, 'rgba(240,232,210,0.65)', 'center', 'italic');

  for (const warden of depth.wardens) drawWarden(ctx, depth, warden, t);
  drawKeeper(ctx, depth, t);

  for (const p of depth.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x * TILE - depth.cam.x, p.y * TILE - depth.cam.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Lantern darkness: the wood closes in beyond the light.
  const px = depth.player.x * TILE - depth.cam.x;
  const py = depth.player.y * TILE - depth.cam.y;
  const lightR = depth.flareT > 0 ? 620 : depth.oil > 0 ? 460 : 240;
  const dark = ctx.createRadialGradient(px, py, lightR * 0.42, px, py, lightR * 1.55);
  dark.addColorStop(0, 'rgba(4,8,10,0)');
  dark.addColorStop(0.62, `rgba(${theme.fog},0.20)`);
  dark.addColorStop(1, `rgba(${theme.fog},0.60)`);
  ctx.fillStyle = dark;
  ctx.fillRect(-12, -12, PANEL_X + 24, VIEW_H + 24);

  // Fireflies drifting in the dark.
  for (let i = 0; i < 26; i++) {
    const fx = (hash2(i, 31) * PANEL_X + Math.sin(t * 0.24 + i * 2.4) * 26 + PANEL_X) % PANEL_X;
    const fy = (hash2(i, 47) * VIEW_H + Math.cos(t * 0.19 + i * 1.9) * 20 + VIEW_H) % VIEW_H;
    const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 1.3 + i * 2.7));
    ctx.fillStyle = `rgba(255,240,180,${0.5 * tw})`;
    ctx.beginPath(); ctx.arc(fx, fy, 1.9, 0, Math.PI * 2); ctx.fill();
  }

  // Compass needle toward the way out, riding the lantern's rim.
  const exitDx = layout.exit.x + 0.5 - depth.player.x;
  const exitDy = layout.exit.y + 0.5 - depth.player.y;
  const exitDist = Math.hypot(exitDx, exitDy);
  if (exitDist > 2.2) {
    const a = Math.atan2(exitDy, exitDx);
    const nx = px + Math.cos(a) * 62, ny = py + Math.sin(a) * 62;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,226,122,0.92)';
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3.4, 0); ctx.lineTo(-7, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, `${Math.round(exitDist)}`, px + Math.cos(a) * 84, py + Math.sin(a) * 84,
      13, 'rgba(255,226,122,0.9)', 'center', 'bold');
  }

  for (const f of depth.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    text(ctx, f.text, f.x * TILE - depth.cam.x, (f.y - f.t * 0.85) * TILE - depth.cam.y,
      19, f.colour, 'center', 'bold');
  }
  ctx.globalAlpha = 1;

  if (depth.hurtT > 0) {
    const hurt = ctx.createRadialGradient(PANEL_X / 2, VIEW_H / 2, 240, PANEL_X / 2, VIEW_H / 2, 640);
    hurt.addColorStop(0, 'rgba(180,30,20,0)');
    hurt.addColorStop(1, `rgba(180,30,20,${0.42 * depth.hurtT})`);
    ctx.fillStyle = hurt;
    ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- panel

function drawMinimap(ctx, state, x, y, w, h) {
  const depth = state.depth;
  const { maze, layout } = depth;
  const theme = depth.level.theme;
  ctx.fillStyle = '#0d141b';
  rr(ctx, x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(240,232,210,0.25)';
  ctx.lineWidth = 1.4;
  rr(ctx, x, y, w, h, 9); ctx.stroke();
  const cell = Math.min((w - 14) / maze.w, (h - 14) / maze.h);
  const ox = x + (w - cell * maze.w) / 2;
  const oy = y + (h - cell * maze.h) / 2;
  for (let ty = 0; ty < maze.h; ty++) {
    for (let tx = 0; tx < maze.w; tx++) {
      const i = ty * maze.w + tx;
      if (!depth.explored[i]) continue;              // the map fills as you go
      ctx.fillStyle = maze.tiles[i] ? theme.wall : '#d9c9a3';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, Math.max(1, cell - 0.4), Math.max(1, cell - 0.4));
    }
  }
  const dot = (tx, ty, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gate of layout.gates) {
    if (depth.explored[gate.y * maze.w + gate.x]) dot(gate.x, gate.y, gate.open ? '#8a9a7a' : '#e0a83c', 3.4);
  }
  for (const key of layout.keys) {
    if (!key.taken && depth.explored[key.y * maze.w + key.x]) dot(key.x, key.y, '#ffd97a', 3.2);
  }
  if (depth.explored[layout.exit.y * maze.w + layout.exit.x]) {
    const ex = ox + (layout.exit.x + 0.5) * cell, ey = oy + (layout.exit.y + 0.5) * cell;
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? 3 : 7;
      const vx = ex + Math.cos(a) * r, vy = ey + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
    }
    ctx.closePath(); ctx.fill();
  }
  for (const warden of depth.wardens) {
    const wx = Math.floor(warden.x), wy = Math.floor(warden.y);
    if (depth.explored[wy * maze.w + wx]) dot(wx, wy, '#ff7a6b', 3);
  }
  // The keeper, ringed so the eye lands here first.
  const kx = ox + depth.player.x * cell, ky = oy + depth.player.y * cell;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(kx, ky, 5.6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#2fd6c0';
  ctx.beginPath(); ctx.arc(kx, ky, 3.8, 0, Math.PI * 2); ctx.fill();
}

function bar(ctx, x, y, w, frac, colour, label, value) {
  text(ctx, label, x, y, 12.5, DIM, 'left', 'bold');
  text(ctx, value, x + w, y, 12.5, INK, 'right', 'bold');
  ctx.fillStyle = 'rgba(240,232,210,0.14)';
  rr(ctx, x, y + 9, w, 9, 4.5); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { rr(ctx, x, y + 9, Math.max(9, w * Math.min(1, frac)), 9, 4.5); ctx.fill(); }
}

function heart(ctx, x, y, full) {
  ctx.fillStyle = full ? '#ff6b7a' : 'rgba(240,232,210,0.18)';
  ctx.beginPath();
  ctx.moveTo(x, y + 7);
  ctx.bezierCurveTo(x - 11, y - 3, x - 5, y - 11, x, y - 4.4);
  ctx.bezierCurveTo(x + 5, y - 11, x + 11, y - 3, x, y + 7);
  ctx.fill();
}

function drawPanel(ctx, state) {
  const depth = state.depth;
  const x = PANEL_X;
  const grad = ctx.createLinearGradient(x, 0, VIEW_W, 0);
  grad.addColorStop(0, '#16202a');
  grad.addColorStop(1, '#101820');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, VIEW_W - x, VIEW_H);
  ctx.fillStyle = 'rgba(255,217,122,0.5)';
  ctx.fillRect(x, 0, 2.4, VIEW_H);
  const px = x + 22, pw = VIEW_W - x - 44;

  text(ctx, 'WISPWOOD', px, 30, 21, '#ffd97a', 'left', 'bold');
  text(ctx, depth.level.name, px + pw, 30, 15.5, INK, 'right', 'italic');
  text(ctx, `${depth.difficulty.name} · depth ${state.levelIdx + 1} of ${LEVELS.length}`,
    px, 54, 13, DIM);

  // The run, timed and counted, big enough to read at a glance.
  ctx.fillStyle = 'rgba(240,232,210,0.06)';
  rr(ctx, px, 70, pw, 92, 10); ctx.fill();
  text(ctx, 'TIME', px + 14, 90, 12.5, DIM, 'left', 'bold');
  const overPar = depth.time > depth.layout.par;
  text(ctx, formatTime(depth.time), px + 14, 122, 40, overPar ? '#ffb35c' : INK, 'left', 'bold');
  text(ctx, `par ${formatTime(depth.layout.par)}`, px + 14, 149, 13, DIM);
  text(ctx, 'STEPS', px + pw - 14, 90, 12.5, DIM, 'right', 'bold');
  text(ctx, formatCount(depth.steps), px + pw - 14, 122, 40, INK, 'right', 'bold');
  text(ctx, 'counted as you walk', px + pw - 14, 149, 13, DIM, 'right');

  text(ctx, 'SCORE', px, 184, 12.5, DIM, 'left', 'bold');
  text(ctx, formatCount(state.score), px + pw, 184, 24, '#ffd97a', 'right', 'bold');

  for (let i = 0; i < depth.difficulty.hearts; i++) {
    heart(ctx, px + 12 + i * 27, 216, i < depth.hearts);
  }
  text(ctx, `keys ${depth.keysHeld}`, px + pw, 214, 16, depth.keysHeld ? '#ffd97a' : DIM, 'right', 'bold');
  text(ctx, `gems ${depth.gemsGot}/${depth.layout.gems.length}`, px + pw, 238, 15, '#7fe7d2', 'right');

  bar(ctx, px, 256, pw, depth.oil / 100, depth.oil < 25 ? '#ff7a6b' : '#ffb35c',
    'LANTERN OIL', `${Math.round(depth.oil)}%`);
  bar(ctx, px, 292, pw, depth.stamina / 100, '#7fc97f', 'BREATH (SHIFT = SPRINT)', '');

  text(ctx, 'THE MAP FILLS AS YOU GO', px, 340, 12.5, DIM, 'left', 'bold');
  text(ctx, `${exploredPercentOf(depth)}% explored`, px + pw, 340, 14.5, INK, 'right', 'bold');
  drawMinimap(ctx, state, px, 354, pw, 196);

  // Objective, always in plain words.
  const locked = depth.layout.gates.filter((g) => !g.open).length;
  const objective = locked && depth.keysHeld === 0
    ? 'Find a brass key, open the gate,\nthen reach the gilded WAY OUT.'
    : locked
      ? 'Key in hand — open the locked gate,\nthen reach the gilded WAY OUT.'
      : 'Reach the gilded WAY OUT.\nGems hide in dead ends.';
  ctx.fillStyle = 'rgba(255,217,122,0.09)';
  rr(ctx, px, 562, pw, 58, 9); ctx.fill();
  objective.split('\n').forEach((line, i) => {
    text(ctx, line, px + 13, 580 + i * 21, 15, INK);
  });

  text(ctx, 'WASD / arrows walk · click a path to stroll there', px, 642, 12.5, DIM);
  text(ctx, 'Space flare (oil) · P pause · R regrow · M mute', px, 663, 12.5, DIM);
  text(ctx, state.muted ? 'sound off (M)' : 'wardens cost a heart and +10s', px, 692, 12.5, 'rgba(185,176,150,0.75)', 'left', 'italic');
}

// ---------------------------------------------------------------- screens

function button(ctx, state, x, y, w, h, label, action, primary = false) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#e8b93c' : '#c9a227') : (hover ? 'rgba(240,232,210,0.2)' : 'rgba(240,232,210,0.1)');
  rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = primary ? '#ffe9a8' : 'rgba(240,232,210,0.4)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 19, primary ? '#2a2110' : INK, 'center', 'bold');
  state.hitboxes.push({ x, y, w, h, action });
}

function drawMessages(ctx, state) {
  const depth = state.depth;
  depth.messages.forEach((m, i) => {
    const alpha = Math.min(1, (5.2 - m.t) / 0.8, m.t / 0.25 + 0.2);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `italic 18px ${SERIF}`;
    const w = ctx.measureText(m.text).width + 44;
    const x = PANEL_X / 2 - w / 2, y = 26 + i * 44;
    ctx.fillStyle = 'rgba(10,16,20,0.78)';
    rr(ctx, x, y, w, 36, 18); ctx.fill();
    ctx.strokeStyle = m.kind === 'warn' ? 'rgba(255,150,120,0.7)'
      : m.kind === 'good' ? 'rgba(127,231,210,0.7)' : 'rgba(255,217,122,0.55)';
    ctx.lineWidth = 1.4;
    rr(ctx, x, y, w, 36, 18); ctx.stroke();
    text(ctx, m.text, PANEL_X / 2, y + 19, 18, INK, 'center', 'italic');
  });
  ctx.globalAlpha = 1;
}

function drawMenu(ctx, state, actions, t) {
  drawWorld(ctx, state, t);
  ctx.fillStyle = 'rgba(6,12,16,0.66)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  drawPanel(ctx, state);
  const cx = PANEL_X / 2;
  text(ctx, 'WISPWOOD', cx, 108, 74, '#ffd97a', 'center', 'bold');
  text(ctx, 'L A B Y R I N T H', cx, 158, 30, INK, 'center', 'bold');
  text(ctx, 'Five hedge-depths, one lantern, and a way out worth finding.', cx, 196, 19, DIM, 'center', 'italic');
  text(ctx, 'The map fills as you walk. Every run is timed, every step counted.', cx, 222, 17, DIM, 'center', 'italic');

  DIFFICULTIES.forEach((diff, i) => {
    const w = 252, h = 132, x = cx - (w * 3 + 36) / 2 + i * (w + 18), y = 262;
    const chosen = state.difficulty === i;
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    ctx.fillStyle = chosen ? 'rgba(255,217,122,0.16)' : hover ? 'rgba(240,232,210,0.1)' : 'rgba(16,24,32,0.82)';
    rr(ctx, x, y, w, h, 13); ctx.fill();
    ctx.strokeStyle = chosen ? '#ffd97a' : 'rgba(240,232,210,0.3)';
    ctx.lineWidth = chosen ? 2.6 : 1.4;
    rr(ctx, x, y, w, h, 13); ctx.stroke();
    text(ctx, diff.name, x + w / 2, y + 30, 21, chosen ? '#ffd97a' : INK, 'center', 'bold');
    diff.blurb.split('\n').forEach((line, li) => {
      text(ctx, line, x + w / 2, y + 62 + li * 21, 14.5, DIM, 'center');
    });
    text(ctx, `${diff.hearts} hearts · score ×${diff.scoreMul}`, x + w / 2, y + 112, 13.5, DIM, 'center', 'italic');
    state.hitboxes.push({ x, y, w, h, action: () => actions.pickDifficulty(i) });
  });

  const how = [
    ['Walk', 'WASD / arrows, or click a corridor'],
    ['Sprint', 'hold Shift — breath is short'],
    ['Flare', 'Space burns oil, floods the map'],
    ['Gates', 'brass keys hide in dead ends'],
    ['Wardens', 'a cold touch: −1 heart, +10 seconds'],
  ];
  how.forEach(([head, body], i) => {
    const x = cx - 330 + (i % 2) * 345;
    const y = 448 + Math.floor(i / 2) * 34;
    text(ctx, head, x, y, 16, '#7fe7d2', 'left', 'bold');
    text(ctx, body, x + 92, y, 15.5, INK);
  });

  button(ctx, state, cx - 150, 576, 300, 58, 'LIGHT THE LANTERN', actions.begin, true);
  text(ctx, 'Enter to begin · 1 / 2 / 3 choose a delve · M mute', cx, 662, 14.5, DIM, 'center', 'italic');
}

function statRows(ctx, rows, cx, y) {
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 210, y + i * 34, 18, DIM);
    text(ctx, value, cx + 210, y + i * 34, 18, INK, 'right', 'bold');
  });
}

function drawClear(ctx, state, actions, t) {
  drawWorld(ctx, state, t);
  drawPanel(ctx, state);
  ctx.fillStyle = 'rgba(6,12,16,0.62)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const cx = PANEL_X / 2;
  const c = state.lastClear;
  ctx.fillStyle = 'rgba(16,24,32,0.94)';
  rr(ctx, cx - 300, 92, 600, 520, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.65)';
  ctx.lineWidth = 2;
  rr(ctx, cx - 300, 92, 600, 520, 18); ctx.stroke();
  text(ctx, 'DEPTH CLEARED', cx, 146, 40, '#ffd97a', 'center', 'bold');
  text(ctx, c.levelName, cx, 186, 20, DIM, 'center', 'italic');
  statRows(ctx, [
    ['Time (par ' + formatTime(c.par) + ')', formatTime(c.time)],
    ['Steps counted', formatCount(c.steps)],
    ['Gems gathered', `${c.gems} of ${c.gemsTotal}`],
    ['Map explored', `${c.explored}%`],
    ['Hearts kept', `${c.hearts}`],
    ['Depth + bonuses', `+${formatCount(c.gained)}`],
    ['Run score', formatCount(state.score)],
  ], cx, 240);
  const next = LEVELS[state.levelIdx + 1];
  text(ctx, next ? `Next: ${next.name} — larger, darker, more wardens.` : '', cx, 496, 16.5, DIM, 'center', 'italic');
  button(ctx, state, cx - 150, 524, 300, 56, 'DESCEND DEEPER', actions.nextDepth, true);
}

function drawEnd(ctx, state, actions, t, won) {
  drawWorld(ctx, state, t);
  drawPanel(ctx, state);
  ctx.fillStyle = 'rgba(6,12,16,0.66)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const cx = PANEL_X / 2;
  ctx.fillStyle = 'rgba(16,24,32,0.95)';
  rr(ctx, cx - 310, 84, 620, 540, 18); ctx.fill();
  ctx.strokeStyle = won ? 'rgba(255,217,122,0.8)' : 'rgba(255,122,107,0.65)';
  ctx.lineWidth = 2.2;
  rr(ctx, cx - 310, 84, 620, 540, 18); ctx.stroke();
  text(ctx, won ? 'THE GILDED HEART IS YOURS' : 'THE LANTERN GOES OUT',
    cx, 142, won ? 37 : 40, won ? '#ffd97a' : '#ff9a8a', 'center', 'bold');
  text(ctx, won
    ? 'Five depths walked, five ways out found. Wispwood bows to its keeper.'
    : 'The wardens keep the dark a little longer. The hedge regrows…',
    cx, 184, 17.5, DIM, 'center', 'italic');
  statRows(ctx, [
    ['Depths cleared', `${state.depthsCleared} of ${LEVELS.length}`],
    ['Total time', formatTime(state.totalTime)],
    ['Total steps counted', formatCount(state.totalSteps)],
    ['Gems gathered', formatCount(state.totalGems)],
    ['Delve', DIFFICULTIES[state.difficulty].name],
    ['Final score', formatCount(state.score)],
  ], cx, 244);
  button(ctx, state, cx - 280, 500, 268, 56, 'WALK AGAIN (R)', actions.again, true);
  button(ctx, state, cx + 12, 500, 268, 56, 'TITLE (ENTER)', actions.toMenu);
}

function drawPaused(ctx, state, actions) {
  ctx.fillStyle = 'rgba(6,12,16,0.68)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const cx = PANEL_X / 2;
  text(ctx, 'PAUSED', cx, 268, 52, '#ffd97a', 'center', 'bold');
  text(ctx, 'The hedge holds its breath.', cx, 316, 19, DIM, 'center', 'italic');
  button(ctx, state, cx - 140, 356, 280, 54, 'KEEP WALKING', actions.resume, true);
  button(ctx, state, cx - 140, 428, 280, 54, 'TITLE', actions.toMenu);
}

export function draw(ctx, state, actions) {
  const t = state.animT;
  state.hitboxes = [];
  ctx.fillStyle = '#0a0f14';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!state.depth) return;
  if (state.screen === 'menu') { drawMenu(ctx, state, actions, t); return; }
  if (state.screen === 'clear') { drawClear(ctx, state, actions, t); return; }
  if (state.screen === 'victory') { drawEnd(ctx, state, actions, t, true); return; }
  if (state.screen === 'defeat') { drawEnd(ctx, state, actions, t, false); return; }
  drawWorld(ctx, state, t);
  drawPanel(ctx, state);
  drawMessages(ctx, state);
  if (state.paused) drawPaused(ctx, state, actions);
}
