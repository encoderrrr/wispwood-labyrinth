// maze.js — growing a Wispwood maze and finding ways through it.
// One job: procedural generation (recursive backtracker + braiding),
// breadth-first paths, and placing the exit, gates, keys and treasure.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed = 0) {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 2246822519, 3266489917) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// A maze is a tile grid: 1 = wall, 0 = floor. Cells live on odd tiles.
export function generateMaze(cells, seed) {
  const rng = makeRng(seed);
  const w = cells * 2 + 1;
  const h = cells * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  const seen = new Uint8Array(cells * cells);
  const stack = [[0, 0]];
  seen[0] = 1;
  tiles[w + 1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cells || ny >= cells) continue;
      if (!seen[ny * cells + nx]) options.push([nx, ny, dx, dy]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[Math.floor(rng() * options.length)];
    tiles[(cy * 2 + 1 + dy) * w + (cx * 2 + 1 + dx)] = 0;   // knock the wall between
    tiles[(ny * 2 + 1) * w + (nx * 2 + 1)] = 0;
    seen[ny * cells + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid: open some dead ends into loops, so a wrong turn is a detour,
  // not a sentence. Roughly one wall in nine that joins two floors goes.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (!tiles[y * w + x]) continue;
      const horiz = !tiles[y * w + x - 1] && !tiles[y * w + x + 1];
      const vert = !tiles[(y - 1) * w + x] && !tiles[(y + 1) * w + x];
      if ((horiz !== vert) && rng() < 0.11) tiles[y * w + x] = 0;
    }
  }
  return { tiles, w, h, cells, seed };
}

export function isFloor(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.w && y < maze.h && maze.tiles[y * maze.w + x] === 0;
}

// Breadth-first distances from a tile; blocked(x,y) may bar extra tiles
// (locked gates). Returns { dist, prev } over the whole grid.
export function bfs(maze, sx, sy, blocked = null) {
  const { w, h, tiles } = maze;
  const dist = new Int32Array(w * h).fill(-1);
  const prev = new Int32Array(w * h).fill(-1);
  const queue = [sy * w + sx];
  dist[sy * w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % w, cy = (cur / w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (tiles[ni] || dist[ni] !== -1) continue;
      if (blocked && blocked(nx, ny)) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

export function pathTo(maze, bfsResult, tx, ty) {
  const { w } = maze;
  let cur = ty * w + tx;
  if (bfsResult.dist[cur] < 0) return null;
  const path = [];
  while (cur !== -1) {
    path.push({ x: cur % w, y: (cur / w) | 0 });
    cur = bfsResult.prev[cur];
  }
  return path.reverse();
}

export function findPath(maze, sx, sy, tx, ty, blocked = null) {
  return pathTo(maze, bfs(maze, sx, sy, blocked), tx, ty);
}

function deadEnds(maze) {
  const out = [];
  for (let y = 1; y < maze.h - 1; y++) {
    for (let x = 1; x < maze.w - 1; x++) {
      if (!isFloor(maze, x, y)) continue;
      let open = 0;
      for (const [dx, dy] of DIRS) if (isFloor(maze, x + dx, y + dy)) open++;
      if (open === 1) out.push({ x, y });
    }
  }
  return out;
}

// Lay out one depth: start corner, the farthest tile as the way out,
// locked gates standing on the true route with their keys hidden in
// branches you can reach before each gate, gems in dead ends (the
// reward for a wrong turn), oil flasks, and warden patrol anchors.
export function layoutDepth(maze, level, difficulty) {
  const rng = makeRng(maze.seed ^ 0x9e3779b9);
  const start = { x: 1, y: 1 };
  const fromStart = bfs(maze, start.x, start.y);

  // The way out: the farthest reachable floor tile from the start.
  let exit = start, best = -1;
  for (let i = 0; i < fromStart.dist.length; i++) {
    if (fromStart.dist[i] > best) { best = fromStart.dist[i]; exit = { x: i % maze.w, y: (i / maze.w) | 0 }; }
  }
  const solution = pathTo(maze, fromStart, exit.x, exit.y);
  const onSolution = new Set(solution.map((p) => p.y * maze.w + p.x));

  // Gates on the solution route, spaced along it; each key waits in a
  // dead end reachable without passing its own gate (or any later one).
  const gates = [];
  const keys = [];
  const gateCount = Math.max(0, level.gates);
  for (let g = 0; g < gateCount; g++) {
    const at = Math.floor(solution.length * (0.38 + 0.2 * g));
    let spot = null;
    for (let k = at; k < solution.length - 4 && !spot; k++) {
      const p = solution[k];
      if (p.x % 2 === 0 || p.y % 2 === 0) spot = p;      // a doorway tile, not a cell
    }
    if (!spot) break;
    gates.push({ x: spot.x, y: spot.y, open: false, id: g });
  }
  const gateSet = new Set(gates.map((g) => g.y * maze.w + g.x));
  const ends = deadEnds(maze).filter((p) => !(p.x === start.x && p.y === start.y)
    && !(p.x === exit.x && p.y === exit.y));
  for (let g = 0; g < gates.length; g++) {
    const barred = new Set(gates.slice(g).map((q) => q.y * maze.w + q.x));
    const reach = bfs(maze, start.x, start.y, (x, y) => barred.has(y * maze.w + x));
    const candidates = ends.filter((p) => reach.dist[p.y * maze.w + p.x] > 6
      && !keys.some((k) => k.x === p.x && k.y === p.y));
    candidates.sort((a, b) => reach.dist[b.y * maze.w + b.x] - reach.dist[a.y * maze.w + a.x]);
    const pick = candidates[Math.floor(rng() * Math.min(4, candidates.length))] || null;
    if (pick) keys.push({ x: pick.x, y: pick.y, taken: false, id: g });
    else { gates[g].open = true; }   // no honest hiding place: leave it ajar
  }

  // Gems reward exploring: dead ends first, then quiet corners.
  const gems = [];
  const gemSpots = ends
    .filter((p) => !keys.some((k) => k.x === p.x && k.y === p.y))
    .sort(() => rng() - 0.5);
  for (const p of gemSpots) {
    if (gems.length >= level.gems) break;
    gems.push({ x: p.x, y: p.y, taken: false, hue: rng() });
  }
  while (gems.length < level.gems) {
    const x = 1 + Math.floor(rng() * (maze.w - 2));
    const y = 1 + Math.floor(rng() * (maze.h - 2));
    if (isFloor(maze, x, y) && !onSolution.has(y * maze.w + x)
      && !gems.some((g) => g.x === x && g.y === y)) gems.push({ x, y, taken: false, hue: rng() });
  }

  // Oil flasks along the way, so the lantern can always be fed.
  const oils = [];
  for (let i = 1; i <= 3; i++) {
    const p = solution[Math.floor(solution.length * i / 4)];
    if (p && !gateSet.has(p.y * maze.w + p.x)) oils.push({ x: p.x, y: p.y, taken: false });
  }

  // Warden anchors: floor tiles a good walk from the start, spread out.
  const anchors = [];
  const wantWardens = Math.max(0, level.wardens + difficulty.wardens - 1);
  let guard = 0;
  while (anchors.length < wantWardens && guard++ < 400) {
    const x = 1 + Math.floor(rng() * (maze.w - 2));
    const y = 1 + Math.floor(rng() * (maze.h - 2));
    if (!isFloor(maze, x, y)) continue;
    if (fromStart.dist[y * maze.w + x] < maze.cells) continue;
    if (anchors.some((a) => Math.abs(a.x - x) + Math.abs(a.y - y) < 9)) continue;
    anchors.push({ x, y });
  }

  let floorTiles = 0;
  for (const t of maze.tiles) if (!t) floorTiles++;

  return {
    start, exit, solution, gates, keys, gems, oils, anchors, floorTiles,
    par: Math.round(solution.length * 0.85 * difficulty.parMul),
  };
}
