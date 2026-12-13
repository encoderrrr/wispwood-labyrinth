// main.js — Wispwood Labyrinth: run state, movement, wardens, scoring.
// One job: the rules of the run. Drawing lives in render.js, maze
// growing in maze.js, sound in audio.js, devices in input.js.

import { LEVELS, DIFFICULTIES, PLAYER, SCORE, TILE, PANEL_X, VIEW_H } from './config.js';
import { generateMaze, layoutDepth, bfs, findPath, isFloor, makeRng } from './maze.js';
import { attachInput, axis, sprintHeld } from './input.js';
import { sfx, toggleMute, isMuted } from './audio.js';
import { draw } from './render.js';
import { applyShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const state = {
  screen: 'menu',            // menu | play | clear | victory | defeat
  paused: false,
  frozen: false,             // screenshot scenes hold still
  animT: 0,
  difficulty: 1,
  levelIdx: 0,
  seedBase: (Date.now() % 1000000000) | 0,
  score: 0, totalTime: 0, totalSteps: 0, totalGems: 0, depthsCleared: 0,
  depth: null,
  hitboxes: [],
  muted: false,
  lastClear: null,
};

function say(depth, text, kind = 'info') {
  depth.messages.push({ text, kind, t: 0 });
  if (depth.messages.length > 3) depth.messages.shift();
}

export function startRun(difficultyIdx = state.difficulty, seedBase = state.seedBase) {
  state.difficulty = difficultyIdx;
  state.seedBase = seedBase;
  state.score = 0; state.totalTime = 0; state.totalSteps = 0;
  state.totalGems = 0; state.depthsCleared = 0; state.lastClear = null;
  startDepth(0);
  state.screen = 'play';
  state.paused = false;
}

export function startDepth(idx) {
  const level = LEVELS[idx];
  const difficulty = DIFFICULTIES[state.difficulty];
  state.levelIdx = idx;
  const cells = Math.max(9, Math.round(level.cells * difficulty.sizeMul));
  const seed = (state.seedBase + idx * 7919 + cells * 131) | 0;
  const maze = generateMaze(cells, seed);
  const layout = layoutDepth(maze, level, difficulty);
  const rng = makeRng(seed ^ 0x51ab);
  const depth = {
    level, difficulty, maze, layout, rng,
    player: {
      x: layout.start.x + 0.5, y: layout.start.y + 0.5,
      face: 1, moving: false, stepPhase: 0, stepAcc: 0,
    },
    wardens: layout.anchors.map((a, i) => ({
      x: a.x + 0.5, y: a.y + 0.5, path: null, pi: 0, repath: i * 0.37,
      speed: difficulty.wardenSpeed * (0.9 + rng() * 0.25),
      chasing: false, face: 1, wobble: rng() * 6.28,
    })),
    explored: new Uint8Array(maze.w * maze.h),
    exploredFloor: 0,
    time: 0, steps: 0, lastTile: `${layout.start.x},${layout.start.y}`,
    keysHeld: 0, gemsGot: 0, hearts: difficulty.hearts,
    oil: 100, stamina: 100, flareT: 0, hurtT: 0, invulnT: 0,
    cam: { x: 0, y: 0 }, shake: 0,
    trail: [], particles: [], floaters: [], messages: [],
    clickPath: null, clickMark: null, bumpCool: 0, lockedCool: 0, nearCool: 0,
    finished: false,
  };
  state.depth = depth;
  reveal(depth, PLAYER.lantern);
  centreCamera(depth, true);
  say(depth, `${level.name} — find the gilded way out.`);
  if (layout.gates.some((g) => !g.open)) say(depth, 'A locked gate bars the true route. Hunt its brass key.', 'warn');
  return depth;
}

export function reveal(depth, radius) {
  const { maze, player } = depth;
  const r = Math.ceil(radius);
  const px = Math.floor(player.x), py = Math.floor(player.y);
  for (let y = py - r; y <= py + r; y++) {
    for (let x = px - r; x <= px + r; x++) {
      if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
      const d = Math.hypot(x + 0.5 - player.x, y + 0.5 - player.y);
      if (d > radius) continue;
      const i = y * maze.w + x;
      if (!depth.explored[i]) {
        depth.explored[i] = 1;
        if (!maze.tiles[i]) depth.exploredFloor++;
      }
    }
  }
}

export function exploredPercent(depth) {
  return Math.min(100, Math.round(100 * depth.exploredFloor / Math.max(1, depth.layout.floorTiles)));
}

function gateAt(depth, x, y) {
  return depth.layout.gates.find((g) => g.x === x && g.y === y) || null;
}

function solidAt(depth, x, y) {
  if (!isFloor(depth.maze, x, y)) return true;
  const gate = gateAt(depth, x, y);
  return !!(gate && !gate.open);
}

// Circle-versus-tiles movement, axis by axis so corners slide kindly.
function moveActor(depth, actor, dx, dy, radius) {
  const tryAxis = (nx, ny) => {
    const minX = Math.floor(nx - radius), maxX = Math.floor(nx + radius);
    const minY = Math.floor(ny - radius), maxY = Math.floor(ny + radius);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!solidAt(depth, tx, ty)) continue;
        const cx = Math.max(tx, Math.min(nx, tx + 1));
        const cy = Math.max(ty, Math.min(ny, ty + 1));
        if (Math.hypot(nx - cx, ny - cy) < radius) return false;
      }
    }
    actor.x = nx; actor.y = ny;
    return true;
  };
  const movedX = dx !== 0 && tryAxis(actor.x + dx, actor.y);
  const movedY = dy !== 0 && tryAxis(actor.x, actor.y + dy);
  return movedX || movedY;
}

function centreCamera(depth, snap = false) {
  const worldW = depth.maze.w * TILE, worldH = depth.maze.h * TILE;
  const tx = depth.player.x * TILE - PANEL_X / 2;
  const ty = depth.player.y * TILE - VIEW_H / 2;
  const clampCam = (v, world, view) => world <= view ? (world - view) / 2 : Math.max(0, Math.min(world - view, v));
  const gx = clampCam(tx, worldW, PANEL_X);
  const gy = clampCam(ty, worldH, VIEW_H);
  if (snap) { depth.cam.x = gx; depth.cam.y = gy; }
  else {
    depth.cam.x += (gx - depth.cam.x) * 0.12;
    depth.cam.y += (gy - depth.cam.y) * 0.12;
  }
}

function burst(depth, x, y, colour, n = 14, speed = 2.2) {
  for (let i = 0; i < n; i++) {
    const a = depth.rng() * Math.PI * 2;
    const v = (0.4 + depth.rng() * 0.9) * speed;
    depth.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      t: 0, life: 0.55 + depth.rng() * 0.6, colour, size: 2 + depth.rng() * 3,
    });
  }
}

function floater(depth, x, y, text, colour = '#ffd97a') {
  depth.floaters.push({ x, y, text, colour, t: 0 });
}

function checkPickups(depth) {
  const { player, layout } = depth;
  const near = (p, r = 0.62) => Math.hypot(p.x + 0.5 - player.x, p.y + 0.5 - player.y) < r;
  for (const gem of layout.gems) {
    if (gem.taken || !near(gem)) continue;
    gem.taken = true; depth.gemsGot++; state.totalGems++;
    const pts = SCORE.gem * depth.difficulty.scoreMul;
    state.score += pts;
    burst(depth, gem.x + 0.5, gem.y + 0.5, '#7fe7d2', 12);
    floater(depth, gem.x + 0.5, gem.y, `+${pts}`);
    sfx.gem(depth.gemsGot);
  }
  for (const key of layout.keys) {
    if (key.taken || !near(key, 0.7)) continue;
    key.taken = true; depth.keysHeld++;
    state.score += SCORE.key * depth.difficulty.scoreMul;
    burst(depth, key.x + 0.5, key.y + 0.5, '#ffd97a', 18);
    floater(depth, key.x + 0.5, key.y, 'BRASS KEY!');
    say(depth, 'Brass key in hand — the locked gate will yield now.', 'good');
    sfx.key();
  }
  for (const oil of layout.oils) {
    if (oil.taken || !near(oil, 0.66)) continue;
    oil.taken = true;
    depth.oil = Math.min(100, depth.oil + PLAYER.oilPickup);
    floater(depth, oil.x + 0.5, oil.y, '+ OIL', '#ffb35c');
    sfx.oil();
  }
  // Gates: brush a locked gate with a key and it creaks open.
  for (const gate of layout.gates) {
    if (gate.open) continue;
    const d = Math.hypot(gate.x + 0.5 - player.x, gate.y + 0.5 - player.y);
    if (d > 1.15) continue;
    if (depth.keysHeld > 0) {
      gate.open = true; depth.keysHeld--;
      state.score += SCORE.gate * depth.difficulty.scoreMul;
      burst(depth, gate.x + 0.5, gate.y + 0.5, '#c9a86a', 20, 1.6);
      say(depth, 'The gate creaks open. The way deepens…', 'good');
      depth.clickPath = null;
      sfx.gate();
    } else if (depth.lockedCool <= 0) {
      depth.lockedCool = 2.4;
      say(depth, 'Locked fast. Somewhere behind you, a brass key glints.', 'warn');
      sfx.locked();
    }
  }
  const exit = layout.exit;
  if (!depth.finished && Math.hypot(exit.x + 0.5 - player.x, exit.y + 0.5 - player.y) < 0.55) {
    finishDepth(depth);
  }
}

function finishDepth(depth) {
  depth.finished = true;
  const parBonus = Math.max(0, Math.round(depth.layout.par - depth.time)) * SCORE.parBonusPerSecond;
  const mapBonus = exploredPercent(depth) * SCORE.exploredPerPercent;
  const heartBonus = depth.hearts * SCORE.heartKept;
  const depthPoints = SCORE.depth * depth.difficulty.scoreMul;
  const gained = depthPoints + parBonus + mapBonus + heartBonus;
  state.score += gained;
  state.totalTime += depth.time;
  state.totalSteps += depth.steps;
  state.depthsCleared++;
  state.lastClear = {
    levelName: depth.level.name, time: depth.time, par: depth.layout.par,
    steps: depth.steps, gems: depth.gemsGot, gemsTotal: depth.layout.gems.length,
    explored: exploredPercent(depth), hearts: depth.hearts,
    depthPoints, parBonus, mapBonus, heartBonus, gained,
    final: state.levelIdx >= LEVELS.length - 1,
  };
  burst(depth, depth.layout.exit.x + 0.5, depth.layout.exit.y + 0.5, '#ffe27a', 60, 3.4);
  if (state.lastClear.final) { state.screen = 'victory'; sfx.victory(); }
  else { state.screen = 'clear'; sfx.depthClear(); }
}

function hurtPlayer(depth, warden) {
  if (depth.invulnT > 0 || depth.finished) return;
  depth.hearts--;
  depth.invulnT = 1.6;
  depth.hurtT = 0.7;
  depth.shake = 9;
  depth.time += 10;                       // a wrong turn, paid in seconds
  const dx = depth.player.x - warden.x, dy = depth.player.y - warden.y;
  const d = Math.max(0.2, Math.hypot(dx, dy));
  moveActor(depth, depth.player, (dx / d) * 1.1, (dy / d) * 1.1, PLAYER.radius);
  burst(depth, depth.player.x, depth.player.y, '#ff7a6b', 16);
  floater(depth, depth.player.x, depth.player.y - 0.6, '+10s', '#ff9a8a');
  sfx.hurt();
  if (depth.hearts <= 0) {
    state.totalTime += depth.time;
    state.totalSteps += depth.steps;
    state.screen = 'defeat';
    sfx.defeat();
  } else {
    say(depth, `A warden's cold hand! ${depth.hearts} heart${depth.hearts === 1 ? '' : 's'} left, +10 seconds.`, 'warn');
  }
}

function updateWardens(depth, dt) {
  const { player, maze } = depth;
  const blocked = (x, y) => { const g = gateAt(depth, x, y); return !!(g && !g.open); };
  for (const warden of depth.wardens) {
    warden.repath -= dt;
    const distToPlayer = Math.hypot(player.x - warden.x, player.y - warden.y);
    const wasChasing = warden.chasing;
    warden.chasing = distToPlayer < 5.2;
    if (warden.chasing && !wasChasing && depth.nearCool <= 0) {
      depth.nearCool = 3;
      say(depth, 'A warden has your scent — run, or break its line!', 'warn');
      sfx.wardenNear();
    }
    if (warden.repath <= 0 || !warden.path || warden.pi >= warden.path.length) {
      warden.repath = warden.chasing ? 0.45 : 1.4;
      let target;
      if (warden.chasing) target = { x: Math.floor(player.x), y: Math.floor(player.y) };
      else {
        // Patrol: a far floor tile, so wardens haunt the whole depth.
        const reach = bfs(maze, Math.floor(warden.x), Math.floor(warden.y), blocked);
        const far = [];
        for (let i = 0; i < reach.dist.length; i++) {
          if (reach.dist[i] > maze.cells * 0.8) far.push(i);
        }
        const pick = far.length ? far[Math.floor(depth.rng() * far.length)] : 0;
        target = { x: pick % maze.w, y: (pick / maze.w) | 0 };
      }
      warden.path = findPath(maze, Math.floor(warden.x), Math.floor(warden.y), target.x, target.y, blocked);
      warden.pi = warden.path && warden.path.length > 1 ? 1 : 0;
    }
    if (warden.path && warden.pi < warden.path.length) {
      const node = warden.path[warden.pi];
      const tx = node.x + 0.5, ty = node.y + 0.5;
      const dx = tx - warden.x, dy = ty - warden.y;
      const d = Math.hypot(dx, dy);
      const speed = warden.speed * (warden.chasing ? 1.18 : 1);
      if (d < 0.08) warden.pi++;
      else {
        warden.face = dx < -0.02 ? -1 : dx > 0.02 ? 1 : warden.face;
        moveActor(depth, warden, (dx / d) * speed * dt, (dy / d) * speed * dt, 0.3);
      }
    }
    if (distToPlayer < 0.62) hurtPlayer(depth, warden);
  }
}

function updatePlay(dt) {
  const depth = state.depth;
  if (!depth || depth.finished) return;
  depth.time += dt;
  depth.oil = Math.max(0, depth.oil - PLAYER.oilDrain * dt);
  depth.flareT = Math.max(0, depth.flareT - dt);
  depth.hurtT = Math.max(0, depth.hurtT - dt);
  depth.invulnT = Math.max(0, depth.invulnT - dt);
  depth.bumpCool = Math.max(0, depth.bumpCool - dt);
  depth.lockedCool = Math.max(0, depth.lockedCool - dt);
  depth.nearCool = Math.max(0, depth.nearCool - dt);
  depth.shake = Math.max(0, depth.shake - dt * 26);

  const player = depth.player;
  const a = axis();
  let vx = a.x, vy = a.y;
  if (vx || vy) depth.clickPath = null;
  else if (depth.clickPath && depth.clickPath.length) {
    const node = depth.clickPath[0];
    const dx = node.x + 0.5 - player.x, dy = node.y + 0.5 - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.12) depth.clickPath.shift();
    else { vx = dx / d; vy = dy / d; }
    if (!depth.clickPath.length) depth.clickPath = null;
  }
  const sprinting = sprintHeld() && depth.stamina > 1 && (vx || vy);
  depth.stamina = Math.max(0, Math.min(100, depth.stamina + (sprinting ? -30 : 17) * dt));
  const speed = sprinting ? PLAYER.sprint : PLAYER.walk;
  player.moving = !!(vx || vy);
  if (player.moving) {
    if (vx) player.face = vx < 0 ? -1 : 1;
    const beforeX = player.x, beforeY = player.y;
    const moved = moveActor(depth, player, vx * speed * dt, vy * speed * dt, PLAYER.radius);
    const travelled = Math.hypot(player.x - beforeX, player.y - beforeY);
    player.stepAcc += travelled;
    player.stepPhase += dt * (sprinting ? 13 : 9.5);
    if (player.stepAcc > 0.52) { player.stepAcc = 0; sfx.step(sprinting); }
    if (!moved && depth.bumpCool <= 0) { depth.bumpCool = 0.35; sfx.bump(); }
    if (travelled > 0.004) {
      depth.trail.push({ x: player.x, y: player.y, t: 0 });
      if (depth.trail.length > 260) depth.trail.shift();
    }
  }

  const tileKey = `${Math.floor(player.x)},${Math.floor(player.y)}`;
  if (tileKey !== depth.lastTile) { depth.lastTile = tileKey; depth.steps++; }

  const sight = depth.flareT > 0 ? PLAYER.flareRadius
    : depth.oil > 0 ? PLAYER.lantern : 2.3;
  reveal(depth, sight);
  checkPickups(depth);
  updateWardens(depth, dt);
  centreCamera(depth);

  for (const p of depth.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1.4 * dt; }
  depth.particles = depth.particles.filter((p) => p.t < p.life);
  for (const f of depth.floaters) f.t += dt;
  depth.floaters = depth.floaters.filter((f) => f.t < 1.5);
  for (const m of depth.messages) m.t += dt;
  depth.messages = depth.messages.filter((m) => m.t < 5.2);
  for (const t of depth.trail) t.t += dt;
}

function flare() {
  const depth = state.depth;
  if (!depth || state.screen !== 'play' || state.paused) return;
  if (depth.oil < PLAYER.flareOil) {
    say(depth, 'Not enough oil to flare the lantern.', 'warn');
    sfx.locked();
    return;
  }
  depth.oil -= PLAYER.flareOil;
  depth.flareT = 1.15;
  reveal(depth, PLAYER.flareRadius);
  burst(depth, depth.player.x, depth.player.y, '#ffe9a8', 26, 3);
  say(depth, 'Lantern flare! The map drinks in the light.', 'good');
  sfx.flare();
}

function onKey(key) {
  if (key === 'm') { state.muted = toggleMute(); return; }
  if (state.screen === 'menu') {
    if (key === '1' || key === '2' || key === '3') state.difficulty = Number(key) - 1;
    if (key === 'enter' || key === 'space') startRun(state.difficulty, (Date.now() % 1000000000) | 0);
    return;
  }
  if (state.screen === 'clear') {
    if (key === 'enter' || key === 'space') { startDepth(state.levelIdx + 1); state.screen = 'play'; }
    return;
  }
  if (state.screen === 'victory' || state.screen === 'defeat') {
    if (key === 'r') startRun(state.difficulty, (Date.now() % 1000000000) | 0);
    if (key === 'enter' || key === 'escape') state.screen = 'menu';
    return;
  }
  if (key === 'p' || key === 'escape') state.paused = !state.paused;
  if (key === 'space' || key === 'f') flare();
  if (key === 'r' && state.depth) {
    // Restart the depth: score earned inside it is handed back roughly
    // by replaying from the depth's start totals.
    const keepScore = state.score;
    startDepth(state.levelIdx);
    state.score = keepScore;
    say(state.depth, 'The depth regrows around you. Again, keeper.');
  }
}

function onClick(x, y) {
  for (const box of state.hitboxes) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      sfx.click();
      box.action();
      return;
    }
  }
  if (state.screen !== 'play' || state.paused || !state.depth) return;
  if (x >= PANEL_X) return;
  const depth = state.depth;
  const wx = (x + depth.cam.x) / TILE, wy = (y + depth.cam.y) / TILE;
  const tx = Math.floor(wx), ty = Math.floor(wy);
  if (!isFloor(depth.maze, tx, ty)) return;
  const blocked = (gx, gy) => { const g = gateAt(depth, gx, gy); return !!(g && !g.open); };
  const path = findPath(depth.maze, Math.floor(depth.player.x), Math.floor(depth.player.y), tx, ty, blocked);
  if (path && path.length > 1) {
    depth.clickPath = path.slice(1);
    depth.clickMark = { x: tx + 0.5, y: ty + 0.5, t: 0 };
  }
}

export const actions = {
  pickDifficulty(i) { state.difficulty = i; },
  begin() { startRun(state.difficulty, (Date.now() % 1000000000) | 0); },
  nextDepth() { startDepth(state.levelIdx + 1); state.screen = 'play'; },
  again() { startRun(state.difficulty, (Date.now() % 1000000000) | 0); },
  toMenu() { state.screen = 'menu'; state.paused = false; },
  resume() { state.paused = false; },
};

attachInput(canvas, { onKey, onClick });

// A menu backdrop depth, so the title sits over a real grown maze.
startDepth(0);
state.screen = 'menu';

const shot = new URLSearchParams(location.search).get('shot');
if (shot) applyShotScene(state, shot, { startRun, startDepth, reveal, exploredPercent });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    state.animT += dt;
    if (state.screen === 'play' && !state.paused) updatePlay(dt);
    else if (state.depth) {
      for (const p of state.depth.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      state.depth.particles = state.depth.particles.filter((p) => p.t < p.life);
    }
  }
  draw(ctx, state, actions);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for playtesting and screenshot scenes.
window.__wisp = { state, startRun, startDepth, actions, isMuted };
