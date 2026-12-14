// Generates the 77 course stages into docs/stages.js (deterministic: same seed -> same maps).
// node tools/genstages.js
// Interior is 11 x 15. Chars: . floor  X wall  o breakable  P player
// enemies: 1 apprentice 2 mushroom 3 sniper 4 bomber 5 stealth 6 dodger 7 rapid 8 shadow
const fs = require('fs');
const W = 11, H = 15;

const COURSES = [
  {id:'forest',  n:5,  count:[1,3], walls:[4,7],  brk:0.45, style:'grove',
   pool:p => [['1', 1.2 - p], ['2', 0.2 + p]]},
  {id:'cave',    n:7,  count:[2,4], walls:[6,9],  brk:0.40, style:'bars',
   pool:p => [['1', 0.8 - p * 0.6], ['2', 0.8], ['3', 0.3 + p * 0.5], ['4', 0.2 + p * 0.6]]},
  {id:'desert',  n:10, count:[3,5], walls:[6,10], brk:0.40, style:'ruins',
   pool:p => [['1', 0.4 - p * 0.3], ['2', 0.7], ['3', 0.6], ['4', 0.5], ['7', 0.3 + p * 0.5], ['5', p * 0.6]]},
  {id:'glacier', n:15, count:[3,6], walls:[7,11], brk:0.35, style:'pillars',
   pool:p => [['2', 0.6], ['3', 0.6], ['4', 0.4], ['5', 0.4], ['7', 0.5], ['6', 0.2 + p * 0.6]]},
  {id:'volcano', n:20, count:[4,7], walls:[7,12], brk:0.35, style:'bars',
   pool:p => [['2', 0.4], ['3', 0.6], ['4', 0.6], ['5', 0.5], ['6', 0.6], ['7', 0.6], ['8', p > 0.5 ? 0.25 : 0]]},
  {id:'space',   n:20, count:[5,8], walls:[6,11], brk:0.30, style:'scatter',
   pool:p => [['3', 0.6], ['4', 0.5], ['5', 0.6], ['6', 0.7], ['7', 0.6], ['8', 0.15 + p * 0.35]]},
];
const MAX_SHADOW = {volcano: 1, space: 2};

function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pickW(r, list){ const s = list.reduce((a, [, w]) => a + Math.max(0, w), 0); let x = r() * s; for (const [k, w] of list){ x -= Math.max(0, w); if (x <= 0) return k; } return list[list.length - 1][0]; }

const SHAPES = {
  grove:   [[[0,0]], [[0,0],[1,0]], [[0,0],[0,1]], [[0,0],[1,0],[0,1],[1,1]]],
  bars:    [[[0,0],[1,0],[2,0]], [[0,0],[1,0],[2,0],[3,0]], [[0,0],[0,1],[0,2]], [[0,0],[1,0],[0,1]]],
  ruins:   [[[0,0],[1,0]], [[0,0],[1,0],[2,0]], [[0,0],[0,1]], [[0,0],[1,0],[1,1]], [[0,0],[1,0],[0,1],[1,1]]],
  pillars: [[[0,0],[0,1]], [[0,0],[0,1],[0,2]], [[0,0]], [[0,0],[1,0]]],
  scatter: [[[0,0]], [[0,0],[1,1]], [[0,0],[1,0]], [[0,0],[0,1]]],
};

function gen(course, si, attempt){
  const r = rng((COURSES.indexOf(course) + 1) * 100003 + si * 7919 + attempt * 104729);
  const p = course.n > 1 ? si / (course.n - 1) : 0;
  const g = Array.from({length: H}, () => Array(W).fill('.'));
  const set = (x, y, c) => { g[y][x] = c; g[y][W - 1 - x] = c; }; // mirror left-right
  const nPieces = Math.round(course.walls[0] + (course.walls[1] - course.walls[0]) * p * (0.7 + r() * 0.3));
  const shapes = SHAPES[course.style];
  for (let k = 0; k < nPieces; k++){
    const sh = shapes[Math.floor(r() * shapes.length)];
    const ox = Math.floor(r() * 5), oy = 2 + Math.floor(r() * 9); // rows 2..10 (+shape)
    const mat = r() < course.brk ? 'o' : 'X';
    for (const [dx, dy] of sh){ const x = ox + dx, y = oy + dy; if (x >= 0 && x < W && y >= 2 && y <= 11) set(x, y, mat); }
  }
  // keep the centre lane open near the player and a gap in each row band
  for (let y = 11; y < H; y++) for (let x = 0; x < W; x++) if (y >= 12) g[y][x] = '.';
  g[13][5] = 'P';
  // enemies
  const count = Math.round(course.count[0] + (course.count[1] - course.count[0]) * p);
  const slots = [];
  for (let y = 0; y <= 4; y++) for (let x = 0; x < W; x++) if (g[y][x] === '.') slots.push([x, y]);
  const placed = [];
  let shadows = 0;
  for (let k = 0; k < count && slots.length; k++){
    // spread out: pick the slot farthest from already placed enemies (with a little randomness)
    let best = null, bd = -1;
    for (let t = 0; t < 12; t++){
      const s = slots[Math.floor(r() * slots.length)];
      const d = placed.length ? Math.min(...placed.map(([x, y]) => Math.hypot(x - s[0], y - s[1]))) : 9 - s[1];
      if (d > bd){ bd = d; best = s; }
    }
    let type = pickW(r, course.pool(p));
    if (type === '8'){ if (shadows >= (MAX_SHADOW[course.id] || 0)) type = '6'; else shadows++; }
    if (si === 0 && course.id === 'forest') type = '1'; // first ever stage: one slow apprentice
    g[best[1]][best[0]] = type; placed.push(best);
    slots.splice(slots.indexOf(best), 1);
  }
  return g.map(row => row.join(''));
}

function valid(map){
  const flat = map.join('');
  if ((flat.match(/P/g) || []).length !== 1) return false;
  if (!/[1-8]/.test(flat)) return false;
  // every non-wall cell reachable from P (breakables count as passable: bombs open them)
  let px, py; map.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'P'){ px = x; py = y; } }));
  const seen = new Set([px + ',' + py]), q = [[px, py]];
  while (q.length){ const [x, y] = q.pop(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H || map[ny][nx] === 'X') continue; const k = nx + ',' + ny; if (!seen.has(k)){ seen.add(k); q.push([nx, ny]); } } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map[y][x] !== 'X' && !seen.has(x + ',' + y)) return false;
  // every enemy has at least 2 open neighbours (not boxed in) and walls are not too dense
  const walls = (flat.match(/[Xo]/g) || []).length;
  if (walls > 42) return false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (/[1-8]/.test(map[y][x])){
    let open = 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && map[ny][nx] === '.') open++; }
    if (open < 2) return false;
  }
  return true;
}

const out = {};
for (const c of COURSES){
  out[c.id] = [];
  for (let s = 0; s < c.n; s++){
    let m, a = 0;
    do { m = gen(c, s, a++); } while (!valid(m) && a < 500);
    if (!valid(m)) throw new Error(`no valid map for ${c.id} ${s + 1}`);
    out[c.id].push(m);
  }
}
const js = '// generated by tools/genstages.js — do not edit by hand\nwindow.MAGIK_STAGES = ' + JSON.stringify(out, null, 0).replace(/\],\[/g, '],\n[') + ';\n';
fs.writeFileSync(__dirname + '/../docs/stages.js', js);
console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(' '), 'total', Object.values(out).reduce((a, v) => a + v.length, 0));
