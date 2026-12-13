// shots.js — frozen, deterministic scenes for the entry screenshots.
// One job: ?shot=cover|menu|gate|victory poses the real game mid-run,
// with the map part-filled and the run timed and counted, then holds
// still so a headless browser can photograph it.

import { TILE, PANEL_X, VIEW_H } from './config.js';
import { hash2 } from './maze.js';

function markExplored(depth, cx, cy, radius) {
  const { maze } = depth;
  const r = Math.ceil(radius);
  for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++) {
    for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++) {
      if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius) continue;
      const i = y * maze.w + x;
      if (!depth.explored[i]) {
        depth.explored[i] = 1;
        if (!maze.tiles[i]) depth.exploredFloor++;
      }
    }
  }
}

// Walk the true route in the record books: the explored map grows along
// the path the keeper took, with glimpses down side passages.
function walkRoute(depth, uptoIndex, radius = 2.5) {
  const route = depth.layout.solution;
  for (let i = 0; i <= Math.min(uptoIndex, route.length - 1); i += 2) {
    markExplored(depth, route[i].x + 0.5, route[i].y + 0.5, radius);
  }
  for (let i = 0; i <= Math.min(uptoIndex, route.length - 1); i += 3) {
    depth.trail.push({ x: route[i].x + 0.5, y: route[i].y + 0.5, t: i * 0.35 });
  }
}

function placePlayer(depth, tile, face = 1) {
  depth.player.x = tile.x + 0.5;
  depth.player.y = tile.y + 0.5;
  depth.player.face = face;
  depth.player.moving = true;
  depth.player.stepPhase = 2.2;
  const worldW = depth.maze.w * TILE, worldH = depth.maze.h * TILE;
  const clampCam = (v, world, view) => world <= view
    ? (world - view) / 2 : Math.max(0, Math.min(world - view, v));
  depth.cam.x = clampCam(depth.player.x * TILE - PANEL_X / 2, worldW, PANEL_X);
  depth.cam.y = clampCam(depth.player.y * TILE - VIEW_H / 2, worldH, VIEW_H);
}

function poseWarden(depth, index, tile, chasing) {
  const warden = depth.wardens[index];
  if (!warden || !tile) return;
  warden.x = tile.x + 0.5;
  warden.y = tile.y + 0.5;
  warden.chasing = chasing;
  warden.face = 1;
}

export function applyShotScene(state, shot, api) {
  state.frozen = true;
  state.animT = 12.34;

  if (shot === 'menu') {
    api.startRun(1, 20261213);
    const depth = api.startDepth(1);
    const route = depth.layout.solution;
    walkRoute(depth, Math.floor(route.length * 0.55), 2.7);
    placePlayer(depth, route[Math.floor(route.length * 0.55)]);
    depth.time = 52; depth.steps = 164; depth.gemsGot = 5; depth.hearts = 3;
    depth.oil = 72; state.score = 1850;
    depth.messages = [];
    state.screen = 'menu';
    return;
  }

  if (shot === 'gate') {
    api.startRun(1, 20261213);
    const depth = api.startDepth(2);
    const route = depth.layout.solution;
    const gate = depth.layout.gates.find((g) => !g.open) || depth.layout.gates[0];
    const gateIdx = route.findIndex((p) => p.x === gate.x && p.y === gate.y);
    const at = Math.max(6, gateIdx - 4);
    walkRoute(depth, at, 2.4);
    placePlayer(depth, route[at]);
    markExplored(depth, depth.player.x, depth.player.y, 8.5);   // the flare
    depth.flareT = 0.9;
    depth.time = 94; depth.steps = 238; depth.gemsGot = 4; depth.hearts = 4;
    depth.oil = 41; depth.keysHeld = 0; state.score = 1325;
    depth.layout.gems.slice(0, 4).forEach((g) => { g.taken = true; });
    poseWarden(depth, 0, route[Math.max(0, at - 7)], true);
    poseWarden(depth, 1, route[Math.min(route.length - 1, at + 16)], false);
    depth.messages = [{ text: 'Locked fast — a brass key glints somewhere behind you.', kind: 'warn', t: 0.6 }];
    state.screen = 'play';
    return;
  }

  if (shot === 'victory') {
    api.startRun(1, 20261213);
    const depth = api.startDepth(4);
    const route = depth.layout.solution;
    walkRoute(depth, route.length - 1, 3.1);
    // Most of the Gilded Heart charted by the end of a winning run.
    for (let y = 0; y < depth.maze.h; y++) {
      for (let x = 0; x < depth.maze.w; x++) {
        if (hash2(x, y, 4242) < 0.8) markExplored(depth, x + 0.5, y + 0.5, 0.6);
      }
    }
    placePlayer(depth, depth.layout.exit);
    depth.time = 176; depth.steps = 512; depth.gemsGot = 13; depth.hearts = 3;
    depth.oil = 58; depth.keysHeld = 1;
    state.score = 12480; state.totalTime = 641; state.totalSteps = 1986;
    state.totalGems = 41; state.depthsCleared = 5;
    state.lastClear = { final: true };
    depth.messages = [];
    state.screen = 'victory';
    return;
  }

  // cover: Ember Hollow, seconds from the way out, warden at heel.
  api.startRun(1, 20261213);
  const depth = api.startDepth(1);
  const route = depth.layout.solution;
  const at = route.length - 7;
  walkRoute(depth, at, 2.6);
  placePlayer(depth, route[at]);
  markExplored(depth, depth.player.x, depth.player.y, 4.6);
  depth.time = 61; depth.steps = 188; depth.gemsGot = 7; depth.hearts = 3;
  depth.oil = 68; depth.keysHeld = 0; depth.stamina = 64;
  state.score = 2450; state.depthsCleared = 1;
  depth.layout.gems.slice(0, 7).forEach((g) => { g.taken = true; });
  depth.layout.keys.forEach((k) => { k.taken = true; });
  depth.layout.gates.forEach((g) => { g.open = true; });
  poseWarden(depth, 0, route[at - 5], true);
  poseWarden(depth, 1, route[Math.floor(route.length * 0.4)], false);
  depth.messages = [{ text: 'The way out glows ahead — almost there, keeper!', kind: 'good', t: 0.6 }];
  state.screen = 'play';
}
