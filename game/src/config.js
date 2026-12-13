// config.js — the five depths of Wispwood, difficulties and shared constants.
// One job: every number and colour the rest of the game agrees on.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PANEL_X = 928;          // right-hand ledger panel starts here
export const TILE = 46;              // world pixels per maze tile

export const DIFFICULTIES = [
  { id: 'stroll',    name: 'Lantern Stroll', blurb: 'Small hedges, sleepy wardens,\nplenty of oil. Learn the wood.',
    sizeMul: 0.8,  wardens: 0, wardenSpeed: 0,    parMul: 1.5,  hearts: 5, scoreMul: 1 },
  { id: 'delve',     name: 'The Delve',      blurb: 'The true Wispwood: locked gates,\npatrolling wardens, honest par.',
    sizeMul: 1,    wardens: 1, wardenSpeed: 1.55, parMul: 1,    hearts: 4, scoreMul: 2 },
  { id: 'nightmare', name: 'Wispmare',       blurb: 'Vast dark, fast wardens, thin oil.\nFor keepers who fear nothing.',
    sizeMul: 1.22, wardens: 2, wardenSpeed: 2.05, parMul: 0.78, hearts: 3, scoreMul: 3 },
];

// Each depth is a fresh procedurally grown maze with its own palette and
// a reason to be harder than the last: bigger, more wardens, more gates.
export const LEVELS = [
  { name: 'I · The Moss Gate',      cells: 13, gates: 1, gems: 8,  wardens: 1,
    theme: { floorA: '#3a5a44', floorB: '#33503c', wall: '#4a6b4f', wallTop: '#6f9a6a',
             wallEdge: '#1d2f22', accent: '#ffd97a', glow: '#ffe9a8', fog: '10,22,16' } },
  { name: 'II · Ember Hollow',      cells: 16, gates: 1, gems: 10, wardens: 2,
    theme: { floorA: '#5a4034', floorB: '#4f372c', wall: '#6e4a3a', wallTop: '#a06a4c',
             wallEdge: '#2c1c16', accent: '#ffb35c', glow: '#ffd9a0', fog: '24,12,8' } },
  { name: 'III · The Frost Vaults', cells: 19, gates: 2, gems: 12, wardens: 3,
    theme: { floorA: '#3a5268', floorB: '#33495e', wall: '#4d6a82', wallTop: '#7fa6c4',
             wallEdge: '#16242f', accent: '#a8e6ff', glow: '#d8f4ff', fog: '8,16,26' } },
  { name: 'IV · Violet Deep',       cells: 22, gates: 2, gems: 14, wardens: 4,
    theme: { floorA: '#4c3f66', floorB: '#423659', wall: '#5c4a7d', wallTop: '#8a6fb5',
             wallEdge: '#201830', accent: '#e3b3ff', glow: '#f2dcff', fog: '16,10,28' } },
  { name: 'V · The Gilded Heart',   cells: 25, gates: 3, gems: 16, wardens: 5,
    theme: { floorA: '#5c4e2e', floorB: '#504328', wall: '#77602f', wallTop: '#b08f42',
             wallEdge: '#2a2110', accent: '#ffe27a', glow: '#fff3b0', fog: '24,18,6' } },
];

export const SCORE = {
  gem: 50, key: 150, gate: 100, depth: 500,
  parBonusPerSecond: 5, exploredPerPercent: 2, heartKept: 200,
};

export const PLAYER = {
  radius: 0.30,        // in tiles
  walk: 4.6,           // tiles per second
  sprint: 6.8,
  lantern: 4.4,        // sight radius in tiles
  flareRadius: 8.5,
  flareOil: 34,
  oilDrain: 1.15,      // per second while lit (it is always lit)
  oilPickup: 45,
};

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function formatCount(n) {
  return Math.round(n).toLocaleString('en-GB');
}
