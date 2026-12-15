'use strict';
// magik!!! — wizard arena (tanks-style). World units = tiles.
(() => {
const COLS = 13, ROWS = 17;
const VERSION = '2.3.0';

// ---------- courses (stage maps come from stages.js, made by tools/genstages.js) ----------
// interior 11 x 15: . floor  X wall  o breakable  P player
// 1 apprentice 2 mushroom 3 sniper 4 bomber 5 stealth 6 dodger 7 rapid 8 shadow
// cd / err: enemy fire-rate and aim multipliers (lower = harder). Enemy move and bullet speeds are not changed.
const COURSES = [
  {id:'forest',  name:'森',   face:['#6b4a2a','#3a2614'], dim:'rgba(18,28,8,0.30)',  bg:'#18200f', glow:null,                     cd:1.30, err:1.6},
  {id:'cave',    name:'洞窟', face:['#3b3f5c','#1d1e2e'], dim:'rgba(12,10,28,0.50)', bg:'#16131c', glow:'rgba(60,110,200,0.12)', cd:1.12, err:1.25},
  {id:'desert',  name:'砂漠', face:['#9a6a3a','#5a3a1e'], dim:'rgba(40,18,0,0.50)',  bg:'#271a10', glow:null,                     cd:1.00, err:1.0},
  {id:'glacier', name:'氷河', face:['#5d86b0','#2a4466'], dim:'rgba(16,36,80,0.42)', bg:'#0f1c2c', glow:'rgba(120,180,255,0.10)', cd:0.94, err:0.9},
  {id:'volcano', name:'火山', face:['#4a2a22','#1e0e0a'], dim:'rgba(18,4,2,0.62)',   bg:'#1a0b08', glow:'rgba(255,90,30,0.10)',  cd:0.88, err:0.8},
  {id:'space',   name:'宇宙', face:['#4a4a5c','#1c1c2a'], dim:'rgba(4,4,22,0.22)',   bg:'#0a0a1a', glow:null,                     cd:0.82, err:0.7},
];
const STAGE_DATA = window.MAGIK_STAGES || {};
for (const c of COURSES) c.stages = STAGE_DATA[c.id] || [];
const courseById = id => COURSES.find(c => c.id === id);

const TYPES = {
  apprentice:{name:'見習い', note:'のんびり', sprite:'apprentice', speed:0.45, cd:3.2, maxB:1, bs:3.6, bounce:1, aim:'direct', err:0.12, pts:100, move:'idle'},
  mushroom:  {name:'キノコ', note:'すばやい', sprite:'mushroom', speed:2.3, cd:1.7, maxB:1, bs:4.2, bounce:1, aim:'bank', samples:14, err:0.07, pts:200, move:'wander'},
  sniper:    {name:'狙撃', note:'2回はね返る', sprite:'sniper', speed:0, cd:2.6, maxB:1, bs:4.8, bounce:2, aim:'bank', samples:160, err:0.012, pts:300, move:'still'},
  bomber:    {name:'爆弾魔', note:'爆弾を置く', sprite:'bomber', speed:1.7, cd:2.2, maxB:1, bs:4.2, bounce:1, aim:'bank', samples:14, err:0.06, pts:300, move:'hunt', bombs:2},
  stealth:   {name:'隠密', note:'姿が消える', sprite:'stealth', speed:1.5, cd:1.9, maxB:2, bs:4.4, bounce:1, aim:'bank', samples:28, err:0.04, pts:400, move:'wander', invis:true},
  dodger:    {name:'回避', note:'弾をよける', sprite:'dodger', speed:2.9, cd:1.3, maxB:2, bs:4.6, bounce:1, aim:'bank', samples:28, err:0.05, pts:400, move:'hunt', dodge:1},
  rapid:     {name:'高速弾', note:'弾がはやい', sprite:'rapid', speed:1.3, cd:1.9, maxB:2, bs:8.5, bounce:0, aim:'direct', err:0.03, pts:350, move:'wander'},
  shadow:    {name:'影ルル', note:'なんでもできる', sprite:'shadow', speed:2.6, cd:0.75, maxB:4, bs:5.2, bounce:1, aim:'bank', samples:56, err:0.02, pts:800, move:'hunt', bombs:2, dodge:0.75},
};
const DIGIT = {1:'apprentice',2:'mushroom',3:'sniper',4:'bomber',5:'stealth',6:'dodger',7:'rapid',8:'shadow'};
const PLAYER = {speed:3.15, maxB:5, bs:4.6, bounce:1, bombs:2, cd:0.16, hitR:0.24};
// Heights above the floor, in tiles (drawing only). Logic is 2D on the floor: the ring and the
// bullet's shadow are where hits are judged. A fired orb appears at the wand tip and settles at
// HAND_H (the riders' hands / chest), the height every orb flies at, so it crosses a rider's body right above its ring.
const RIDER_H = 1.62, RIDER_LIFT = 0.22, HAND_FRAC = 0.38; // hands: 38% up the sprite
const HAND_H = RIDER_LIFT + RIDER_H * HAND_FRAC;
// wand tip in each sprite: [x, y] as a fraction of the sprite (sprites face left). Measured from the art.
const WAND = {"hero": [0.101, 0.27], "apprentice": [0.186, 0.429], "mushroom": [0.198, 0.401], "sniper": [0.111, 0.443], "bomber": [0.113, 0.387], "stealth": [0.099, 0.423], "dodger": [0.187, 0.473], "rapid": [0.805, 0.469], "shadow": [0.101, 0.27]};
const ENEMY_HIT_R = 0.34, BODY_R = 0.31, CORE_R = 0.07, BOMB_R = 1.75;

// ---------- assets ----------
const ASSETS = ['hero','apprentice','mushroom','sniper','bomber','stealth','dodger','rapid','orb','bomb','boom','starBig','starS'];
const COURSE_ASSETS = ['forest','cave','desert','glacier','volcano','space'].flatMap(c => ['floor','wall','brk'].map(k => c + '_' + k));
const IMG = {};
function loadAssets(onProg){
  let done = 0;
  const all = ASSETS.map(n => [n, 'assets/' + n + '.png']).concat(COURSE_ASSETS.map(n => [n, 'assets/course/' + n + '.png']));
  return Promise.all(all.map(([n, src]) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => { IMG[n] = im; done++; onProg && onProg(done, all.length); res(); };
    im.onerror = () => rej(new Error('asset ' + n));
    im.src = src;
  })));
}
function tinted(img, color){
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------- audio (tiny synth) ----------
let actx = null, soundOn = true;
try { soundOn = localStorage.getItem('magik.sound') !== 'off'; } catch (e) {}
function beep(kind){
  if (!soundOn) return;
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.connect(g); g.connect(actx.destination);
    const P = {shoot:[880,1320,0.09,'triangle',0.08], bounce:[520,380,0.06,'sine',0.06], boom:[120,40,0.45,'sawtooth',0.16],
               poof:[660,220,0.22,'square',0.06], bomb:[300,260,0.08,'square',0.06], clear:[523,1046,0.5,'triangle',0.1], hit:[200,60,0.4,'sawtooth',0.14]}[kind];
    if (!P) return;
    o.type = P[3]; o.frequency.setValueAtTime(P[0], t); o.frequency.exponentialRampToValueAtTime(P[1], t + P[2]);
    g.gain.setValueAtTime(P[4], t); g.gain.exponentialRampToValueAtTime(0.0001, t + P[2]);
    o.start(t); o.stop(t + P[2] + 0.02);
  } catch (e) {}
}

// ---------- state ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, T = 32, OX = 0, OY = 0;
let grid = [], floorVar = [], wallVar = [];
let wizards = [], bullets = [], bombs = [], parts = [], marks = [];
let player = null;
let state = 'title', stageIdx = 0, score = 0, lives = 3;
let course = COURSES[0];
let stageTimer = 0, stateTimer = 0, shake = 0, simTime = 0;
let killedThisRun = new Set(); // enemy spawn keys killed (stay dead on retry)
let floorLayer = null;
let nextId = 1;
const DEBUG = /[?&]debug/.test(location.search);
// per-course progress: {reached: next stage index to play, cleared, best}
let SAVE = {};
try { SAVE = JSON.parse(localStorage.getItem('magik.courses') || '{}') || {}; } catch (e) { SAVE = {}; }
// reached = highest unlocked stage index; done = cleared stage indices
const prog = id => {
  const P = SAVE[id] = Object.assign({reached: 0, cleared: false, best: 0}, SAVE[id] || {});
  if (!Array.isArray(P.done)) P.done = Array.from({length: P.reached}, (_, i) => i).concat(P.cleared ? [courseById(id).stages.length - 1] : []);
  return P;
};
function persist(){ try { localStorage.setItem('magik.courses', JSON.stringify(SAVE)); } catch (e) {} }

const rng = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function diff(){ // course difficulty, rising a little toward the end of each course
  const p = course.stages.length > 1 ? stageIdx / (course.stages.length - 1) : 0;
  return {spd: 1, bs: 1, cd: course.cd * (1 - 0.12 * p), err: course.err * (1 - 0.3 * p)};
}

// ---------- grid ----------
function isSolid(cx, cy){ if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return true; return grid[cy][cx] > 0; }
function solidAt(x, y){ return isSolid(Math.floor(x), Math.floor(y)); }

function buildStage(i){
  const map = course.stages[i];
  grid = []; floorVar = []; wallVar = [];
  const spawns = [];
  for (let y = 0; y < ROWS; y++){
    grid.push(new Array(COLS).fill(0)); floorVar.push([]); wallVar.push([]);
    for (let x = 0; x < COLS; x++){
      floorVar[y][x] = Math.floor(hash(x * 31 + y * 977 + i * 7) * 8);
      wallVar[y][x] = Math.floor(hash(x * 13 + y * 101 + 5) * 6);
      if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) { grid[y][x] = 1; continue; }
      const ch = map[y - 1][x - 1];
      if (ch === 'X') grid[y][x] = 1;
      else if (ch === 'o') grid[y][x] = 2;
      else if (ch === 'P') spawns.push({kind:'player', x: x + 0.5, y: y + 0.5});
      else if (DIGIT[ch]) spawns.push({kind:'enemy', type: DIGIT[ch], x: x + 0.5, y: y + 0.5, key: i + ':' + x + ':' + y});
    }
  }
  return spawns;
}

function makeWizard(s){
  const w = {id: nextId++, kind: s.kind, type: s.type || 'player', x: s.x, y: s.y, sx: s.x, sy: s.y, alive: true, dying: -1,
    cd: 0.6 + rng(0.8), bulletsOut: 0, bombsOut: 0, face: 1, phase: 0, moving: 0, think: rng(0.3), path: [], goal: null,
    goalTimer: 0, fireFlash: 0, recoil: 0, rx: s.x, ry: s.y, tilt: 0, bombCd: 2 + rng(2), flee: 0, fleeFrom: null, key: s.key, vx: 0, vy: 0, seen: 0};
  if (s.kind === 'player') { w.hitR = PLAYER.hitR; w.def = null; w.cd = 0; }
  else { w.def = TYPES[s.type]; w.hitR = ENEMY_HIT_R; }
  return w;
}

function startStage(i, fresh){
  stageIdx = i;
  if (fresh) killedThisRun = new Set();
  const spawns = buildStage(i);
  wizards = []; bullets = []; bombs = []; parts = []; marks = [];
  for (const s of spawns){
    if (s.kind === 'enemy' && killedThisRun.has(s.key)) continue;
    const w = makeWizard(s); wizards.push(w);
    if (s.kind === 'player') player = w;
  }
  stageTimer = 0;
  layout(); // rebuild floor layer
  updateHUD();
}

// ---------- layout ----------
function layout(){
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  const top = 48, bottom = 8;
  T = Math.floor(Math.min(W / COLS, (H - top - bottom) / (ROWS + 0.35)));
  T = Math.max(14, T);
  OX = Math.round((W - COLS * T) / 2);
  OY = Math.round(top + (H - top - bottom - ROWS * T) / 2 + T * 0.3);
  buildFloor();
}

function buildFloor(){
  const fim = IMG[course.id + '_floor']; if (!fim) return;
  const c = document.createElement('canvas');
  c.width = Math.round(COLS * T * DPR); c.height = Math.round(ROWS * T * DPR);
  const x = c.getContext('2d'); x.scale(DPR, DPR);
  x.fillStyle = course.bg; x.fillRect(0, 0, COLS * T, ROWS * T);
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++){
    const v = floorVar[cy][cx]; // 4 rotations x flip, so one tile does not look repeated
    x.save(); x.translate(cx * T + T / 2, cy * T + T / 2); x.rotate((v % 4) * Math.PI / 2); if (v > 3) x.scale(-1, 1);
    x.drawImage(fim, -T * 0.52, -T * 0.52, T * 1.04, T * 1.04); x.restore();
  }
  // dim the floor so walls pop
  x.fillStyle = course.dim; x.fillRect(0, 0, COLS * T, ROWS * T);
  const g = x.createRadialGradient(COLS * T / 2, ROWS * T * 0.55, T * 2, COLS * T / 2, ROWS * T * 0.55, ROWS * T * 0.75);
  g.addColorStop(0, 'rgba(255,200,140,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
  x.fillStyle = g; x.fillRect(0, 0, COLS * T, ROWS * T);
  floorLayer = c;
}

// ---------- movement ----------
function resolveWalls(e, r){
  const x0 = Math.floor(e.x - r), x1 = Math.floor(e.x + r), y0 = Math.floor(e.y - r), y1 = Math.floor(e.y + r);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++){
    if (!isSolid(cx, cy)) continue;
    const nx = clamp(e.x, cx, cx + 1), ny = clamp(e.y, cy, cy + 1);
    let dx = e.x - nx, dy = e.y - ny; const d2 = dx * dx + dy * dy;
    if (d2 < r * r){
      const d = Math.sqrt(d2) || 0.0001;
      if (d2 === 0){ dx = e.x - (cx + 0.5); dy = e.y - (cy + 0.5); const dd = Math.hypot(dx, dy) || 1; e.x += dx / dd * r; e.y += dy / dd * r; }
      else { e.x += dx / d * (r - d); e.y += dy / d * (r - d); }
    }
  }
}
function moveWizard(w, dx, dy, dt){
  const len = Math.hypot(dx, dy);
  if (len > 0.001){
    const ox = w.x, oy = w.y;
    w.x += dx * dt; resolveWalls(w, BODY_R);
    w.y += dy * dt; resolveWalls(w, BODY_R);
    const moved = Math.hypot(w.x - ox, w.y - oy);
    w.phase += moved * 2.4; w.moving = Math.min(1, w.moving + dt * 8);
    if (Math.abs(dx) > 0.15) w.face = dx > 0 ? 1 : -1;
  } else w.moving = Math.max(0, w.moving - dt * 6);
}
function separate(){
  for (let i = 0; i < wizards.length; i++){ const a = wizards[i]; if (!a.alive) continue;
    for (let j = i + 1; j < wizards.length; j++){ const b = wizards[j]; if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = BODY_R * 2;
      if (d < m && d > 0.0001){ const p = (m - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; resolveWalls(a, BODY_R); resolveWalls(b, BODY_R); }
    }
  }
}

// ---------- bullets ----------
function fire(w, ang){
  const isP = w.kind === 'player', D = diff();
  const def = isP ? PLAYER : w.def;
  if (w.bulletsOut >= def.maxB) return false;
  const vx = Math.cos(ang), vy = Math.sin(ang);
  const sx = w.x + vx * (BODY_R + 0.14), sy = w.y + vy * (BODY_R + 0.14);
  w.recoil = 1; w.face = vx >= 0 ? 1 : -1; w.fireFlash = 0.5;
  const tip = wandTip(w);
  if (solidAt(sx, sy)){ puff(tip.x, tip.y - tip.h, 3, 0.25); beep('poof'); return true; }
  const sp = def.bs * (isP ? 1 : D.bs);
  const hx = tip.x, hy = tip.y;
  bullets.push({x: sx, y: sy, vx: vx * sp, vy: vy * sp, owner: w, bounce: def.bounce, age: 0, alive: true, enemy: !isP, fast: sp > 7, trail: [], hx, hy, hh: tip.h, ox: sx, oy: sy});
  parts.push({k:'muzzle', x: hx, y: hy, h: tip.h, t: 0, life: 0.18, enemy: !isP});
  w.bulletsOut++;
  beep('shoot');
  return true;
}
// wand tip on the floor plane (x, y) and its height above the floor (h), for the rider as drawn now
function wandTip(w){
  const im = spriteFor(w), key = w.kind === 'player' ? 'hero' : w.def.sprite, f = WAND[key] || [0.15, 0.4];
  const wd = RIDER_H * im.width / im.height;
  return {x: w.rx - w.face * (f[0] - 0.5) * wd, y: w.ry, h: RIDER_LIFT + RIDER_H * (1 - f[1])};
}
function killBullet(b, fx){
  if (!b.alive) return; b.alive = false; b.owner.bulletsOut = Math.max(0, b.owner.bulletsOut - 1);
  if (fx) puff(b.x, b.y - HAND_H, 3, 0.2);
}
function stepBullet(b, dt){
  b.age += dt;
  const steps = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 0.08);
  const h = dt / steps;
  for (let s = 0; s < steps && b.alive; s++){
    const nx = b.x + b.vx * h, ny = b.y + b.vy * h;
    const cx = Math.floor(nx), cy = Math.floor(ny), ocx = Math.floor(b.x), ocy = Math.floor(b.y);
    if (isSolid(cx, cy)){
      if (b.bounce <= 0){ killBullet(b, true); beep('poof'); return; }
      const sx = isSolid(cx, ocy), sy = isSolid(ocx, cy);
      if (sx && !sy) b.vx = -b.vx; else if (sy && !sx) b.vy = -b.vy; else { b.vx = -b.vx; b.vy = -b.vy; }
      b.bounce--; beep('bounce');
      spark(b.x, b.y);
      continue;
    }
    b.x = nx; b.y = ny;
    // hit wizards (core vs hit circle)
    for (const w of wizards){
      if (!w.alive) continue;
      if (w === b.owner && b.age < 0.18) continue;
      const r = w.hitR + CORE_R;
      if ((w.x - b.x) ** 2 + (w.y - b.y) ** 2 < r * r){ killBullet(b, false); hitWizard(w, b.owner); return; }
    }
    // hit bombs
    for (const bm of bombs){ if (bm.alive && (bm.x - b.x) ** 2 + (bm.y - b.y) ** 2 < 0.3 * 0.3){ killBullet(b, false); explode(bm); return; } }
  }
  b.trail.push(b.x, b.y); if (b.trail.length > 12) b.trail.splice(0, 2);
}
function bulletCollisions(){
  for (let i = 0; i < bullets.length; i++){ const a = bullets[i]; if (!a.alive) continue;
    for (let j = i + 1; j < bullets.length; j++){ const b = bullets[j]; if (!b.alive) continue;
      if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 0.24 * 0.24){ killBullet(a, true); killBullet(b, false); beep('poof'); break; }
    }
  }
}

// ---------- bombs ----------
function placeBomb(w){
  const isP = w.kind === 'player';
  const max = isP ? PLAYER.bombs : (w.def.bombs || 0);
  if (w.bombsOut >= max) return false;
  for (const b of bombs) if (b.alive && Math.hypot(b.x - w.x, b.y - w.y) < 0.6) return false;
  bombs.push({x: w.x, y: w.y, owner: w, t: 0, fuse: isP ? 8 : 6.5, alive: true});
  w.bombsOut++; beep('bomb');
  return true;
}
function stepBomb(b, dt){
  b.t += dt;
  if (b.t > 0.9){
    for (const w of wizards){ if (w.alive && w !== b.owner && Math.hypot(w.x - b.x, w.y - b.y) < 1.15){ b.fuse = Math.min(b.fuse, b.t + 0.45); } }
  }
  if (b.t >= b.fuse) explode(b);
}
function explode(b){
  if (!b.alive) return; b.alive = false; b.owner.bombsOut = Math.max(0, b.owner.bombsOut - 1);
  beep('boom'); shake = Math.max(shake, 0.32);
  parts.push({k:'boom', x: b.x, y: b.y, t: 0, life: 0.65});
  for (let i = 0; i < 9; i++) parts.push({k:'smoke', x: b.x + rng(-0.8, 0.8), y: b.y + rng(-0.8, 0.8), vx: rng(-0.6, 0.6), vy: rng(-0.9, 0.2), t: -rng(0.15), life: rng(0.7, 1.1), s: rng(0.45, 0.8), dark: true});
  marks.push({x: b.x, y: b.y, s: 1.2, k:'burn'});
  // walls
  const x0 = Math.floor(b.x - BOMB_R), x1 = Math.floor(b.x + BOMB_R), y0 = Math.floor(b.y - BOMB_R), y1 = Math.floor(b.y + BOMB_R);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++){
    if (cy <= 0 || cx <= 0 || cy >= ROWS - 1 || cx >= COLS - 1) continue;
    if (grid[cy][cx] === 2 && Math.hypot(cx + 0.5 - b.x, cy + 0.5 - b.y) < BOMB_R + 0.25){
      grid[cy][cx] = 0; score += 10;
      for (let k = 0; k < 6; k++) parts.push({k:'chip', x: cx + 0.5, y: cy + 0.5, vx: rng(-3, 3), vy: rng(-3, 3), z: 0, vz: rng(2, 4), t: 0, life: 0.9, rot: rng(6), vr: rng(-12, 12), s: rng(0.18, 0.3)});
    }
  }
  for (const w of wizards){ if (w.alive && Math.hypot(w.x - b.x, w.y - b.y) < BOMB_R + w.hitR * 0.5) hitWizard(w, b.owner); }
  for (const bl of bullets){ if (bl.alive && Math.hypot(bl.x - b.x, bl.y - b.y) < BOMB_R) killBullet(bl, true); }
  for (const o of bombs){ if (o.alive && Math.hypot(o.x - b.x, o.y - b.y) < BOMB_R) o.fuse = Math.min(o.fuse, o.t + 0.12); }
  updateHUD();
}

// ---------- damage / fx ----------
function hitWizard(w, by){
  if (!w.alive) return;
  if (w.kind === 'player' && DEBUG && window.__mk && window.__mk.invincible) return;
  w.alive = false; w.dying = 0;
  if (w.kind === 'enemy'){
    killedThisRun.add(w.key);
    if (by && by.kind === 'player'){ score += Math.round(w.def.pts * (1 + 0.25 * COURSES.indexOf(course))); }
    beep('poof');
  } else { beep('hit'); shake = Math.max(shake, 0.25); }
  updateHUD();
}
function puff(x, y, n, s){
  for (let i = 0; i < n; i++) parts.push({k:'smoke', x: x + rng(-0.15, 0.15), y: y + rng(-0.15, 0.15), vx: rng(-0.5, 0.5), vy: rng(-0.8, -0.1), t: 0, life: rng(0.35, 0.55), s: s * rng(0.7, 1.2)});
}
function spark(x, y){ for (let i = 0; i < 3; i++) parts.push({k:'spark', x, y, vx: rng(-2, 2), vy: rng(-2, 2), t: 0, life: 0.25}); }
function poofDeath(w){
  for (let i = 0; i < 7; i++){ const a = i / 7 * Math.PI * 2; parts.push({k:'smoke', x: w.rx + Math.cos(a) * 0.25, y: w.ry - 0.85 + Math.sin(a) * 0.2, vx: Math.cos(a) * 1.1, vy: Math.sin(a) * 0.8 - 0.4, t: 0, life: rng(0.6, 0.9), s: rng(0.35, 0.55)}); }
  for (let i = 0; i < 6; i++){ const a = rng(Math.PI * 2); parts.push({k:'star', x: w.rx, y: w.ry - 0.9, vx: Math.cos(a) * rng(1.5, 3), vy: Math.sin(a) * rng(1.5, 3) - 1.5, t: 0, life: rng(0.7, 1.0), rot: rng(6), vr: rng(-8, 8), s: rng(0.22, 0.4)}); }
  marks.push({x: w.x, y: w.y, s: 0.8, k: w.kind === 'player' ? 'pstar' : 'star', rot: rng(6)});
}

// ---------- AI ----------
function trace(x, y, ang, bounces, shooter, maxLen){
  let vx = Math.cos(ang), vy = Math.sin(ang);
  x += vx * (BODY_R + 0.14); y += vy * (BODY_R + 0.14);
  if (solidAt(x, y)) return null;
  const step = 0.1; let dist = 0, b = bounces;
  maxLen = maxLen || 34;
  while (dist < maxLen){
    const nx = x + vx * step, ny = y + vy * step;
    const cx = Math.floor(nx), cy = Math.floor(ny), ocx = Math.floor(x), ocy = Math.floor(y);
    if (isSolid(cx, cy)){
      if (b <= 0) return null;
      const sx = isSolid(cx, ocy), sy = isSolid(ocx, cy);
      if (sx && !sy) vx = -vx; else if (sy && !sx) vy = -vy; else { vx = -vx; vy = -vy; }
      b--; continue;
    }
    x = nx; y = ny; dist += step;
    for (const w of wizards){
      if (!w.alive) continue;
      if (w === shooter && dist < 0.8) continue;
      const r = (w.kind === 'player' ? 0.42 : 0.5);
      if ((w.x - x) ** 2 + (w.y - y) ** 2 < r * r) return {hit: w, dist};
    }
  }
  return null;
}

function bfs(sx, sy){
  const dist = new Int16Array(COLS * ROWS).fill(-1), prev = new Int16Array(COLS * ROWS).fill(-1);
  const q = [sy * COLS + sx]; dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++){
    const c = q[h], cx = c % COLS, cy = (c / COLS) | 0;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx = cx + dx, ny = cy + dy; if (isSolid(nx, ny)) continue;
      const n = ny * COLS + nx; if (dist[n] >= 0) continue;
      dist[n] = dist[c] + 1; prev[n] = c; q.push(n);
    }
  }
  return {dist, prev};
}
function pathTo(prev, sx, sy, gx, gy){
  const path = []; let c = gy * COLS + gx; const s = sy * COLS + sx;
  let guard = 400;
  while (c !== s && c >= 0 && guard--){ path.push({x: c % COLS + 0.5, y: ((c / COLS) | 0) + 0.5}); c = prev[c]; }
  return path.reverse();
}
function hasLOS(ax, ay, bx, by){
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.2);
  for (let i = 1; i < n; i++){ if (solidAt(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false; }
  return true;
}

function pickGoal(w){
  const def = w.def, cx = Math.floor(w.x), cy = Math.floor(w.y);
  const {dist, prev} = bfs(cx, cy);
  const cands = [];
  for (let i = 0; i < dist.length; i++){
    const d = dist[i]; if (d < 1) continue;
    const gx = i % COLS, gy = (i / COLS) | 0;
    let score = 0;
    if (w.flee > 0 && w.fleeFrom){
      const fd = Math.hypot(gx + 0.5 - w.fleeFrom.x, gy + 0.5 - w.fleeFrom.y);
      if (d > 6) continue; score = fd * 2 - d * 0.3;
    } else if (def.move === 'wander' || def.move === 'idle'){
      const maxD = def.move === 'idle' ? 2 : 6;
      if (d > maxD) continue; score = rng();
      // bored (no shot for a while): look for a spot that sees the player
      if (w.noShot > 2.5 && hasLOS(gx + 0.5, gy + 0.5, player.x, player.y)) score += 2;
    } else if (def.move === 'hunt'){
      if (d > 9) continue;
      const pd = Math.hypot(gx + 0.5 - player.x, gy + 0.5 - player.y);
      score = -Math.abs(pd - 4.2) + rng(0.8) + (hasLOS(gx + 0.5, gy + 0.5, player.x, player.y) ? 0.6 : 0);
    } else continue;
    // stay away from bombs
    for (const b of bombs) if (b.alive && Math.hypot(gx + 0.5 - b.x, gy + 0.5 - b.y) < BOMB_R + 0.6) score -= 10;
    cands.push([score, gx, gy]);
  }
  if (!cands.length){ w.path = []; return; }
  cands.sort((a, b) => b[0] - a[0]);
  const pick = cands[Math.floor(rng(Math.min(3, cands.length)))];
  w.path = pathTo(prev, cx, cy, pick[1], pick[2]);
  w.goalTimer = rng(2.5, 4.5);
}

function aiThink(w){
  const def = w.def, D = diff();
  if (!player || !player.alive) return;
  // shooting
  if (w.cd <= 0 && w.bulletsOut < def.maxB){
    const direct = Math.atan2(player.y - w.y, player.x - w.x);
    let best = null;
    const angs = [direct];
    if (def.aim === 'bank'){ const n = def.samples, off = rng(Math.PI * 2 / n); for (let i = 0; i < n; i++) angs.push(off + i / n * Math.PI * 2); }
    for (const a of angs){
      const r = trace(w.x, w.y, a, def.bounce, w);
      if (r && r.hit === player && (!best || r.dist < best.dist)) best = {a, dist: r.dist};
    }
    if (best){
      const err = def.err * D.err;
      const ang = best.a + rng(-err, err);
      // don't fire if the jittered shot would hit an ally first
      const chk = trace(w.x, w.y, ang, def.bounce, w);
      if (!chk || chk.hit === player || chk.hit.kind === 'player'){
        fire(w, ang);
        w.cd = def.cd * D.cd * rng(0.85, 1.25);
        w.noShot = 0;
      } else w.cd = 0.3;
    } else if (def.move === 'idle' && rng() < 0.15){
      // apprentice sometimes fires roughly toward the player anyway
      const ang = direct + rng(-0.6, 0.6);
      const chk = trace(w.x, w.y, ang, def.bounce, w);
      if (!chk || chk.hit === player) { fire(w, ang); w.cd = def.cd * D.cd * 1.4; }
    }
  }
  // bombs
  if (def.bombs && w.bombCd <= 0 && w.bombsOut < def.bombs){
    const pd = Math.hypot(player.x - w.x, player.y - w.y);
    let nearBreak = false;
    const cx = Math.floor(w.x), cy = Math.floor(w.y);
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) if (grid[cy + dy] && grid[cy + dy][cx + dx] === 2) nearBreak = true;
    if (pd < 3.6 || (nearBreak && rng() < 0.5)){
      if (placeBomb(w)){ w.flee = 2.6; w.fleeFrom = {x: w.x, y: w.y}; w.path = []; w.bombCd = rng(4, 7) * D.cd; }
    } else w.bombCd = 0.6;
  }
}

// ---------- human-like reactions to orbs ----------
// Each enemy notices an orb only after a reaction delay, misjudges its path a little (sometimes a lot),
// reacts to near orbs sooner than far ones (and may miss far ones), sometimes freezes or dodges the
// wrong way, and keeps a dodge going for a while instead of re-solving every frame.
// Skill rises with course and stage (g: 0 = first forest stage, 1 = last space stage) but is never perfect.
function humanity(w, dodgeSkill){
  const ci = COURSES.indexOf(course), n = course.stages.length;
  const g = (ci + (n > 1 ? stageIdx / (n - 1) : 0)) / COURSES.length;
  const good = dodgeSkill >= 0.7; // dodger / shadow are better at it
  return {
    delay: (good ? 0.26 : 0.34) * (1 - 0.4 * g),            // seconds before an orb is noticed (median)
    angErr: (good ? 0.22 : 0.30) * (1 - 0.45 * g),          // radians of misread direction (1 sigma)
    spdErr: 0.22 * (1 - 0.4 * g),                           // misread speed (fraction)
    range: (good ? 3.6 : 2.8) + 1.2 * g,                    // tiles: orbs farther than this get noticed late or not at all
    miss: (good ? 0.12 : 0.24) * (1 - 0.45 * g),            // chance to not react to a noticed orb at all
    wrong: 0.14 * (1 - 0.4 * g),                            // chance to dodge the wrong way
  };
}
function gauss(){ return (rng() + rng() + rng() - 1.5) * 1.41; }
function perceive(w, dodgeSkill){
  const now = simTime;
  if (w.dodge && w.dodge.until > now) return w.dodge;        // committed to a dodge already
  const H = humanity(w, dodgeSkill);
  const per = w.per || (w.per = new Map());
  for (const [b] of per) if (!b.alive) per.delete(b);
  for (const b of bullets){
    if (!b.alive || (b.owner === w && b.age < 0.3)) continue;
    const d = Math.hypot(b.x - w.x, b.y - w.y);
    let rec = per.get(b);
    const sxv = Math.sign(b.vx), syv = Math.sign(b.vy);
    if (rec && (rec.sx !== sxv || rec.sy !== syv)){ per.delete(b); rec = null; } // it bounced: has to be read again
    if (!rec){
      if (d > H.range * 2.4) continue;                         // too far to register yet
      const far = clamp((d - H.range) / H.range, 0, 1);
      const big = rng() < 0.12 ? 3 : 1;                        // now and then a bad misread
      rec = {at: now + H.delay * (0.55 + rng() * 1.0) + far * 0.6,
             ang: Math.atan2(b.vy, b.vx) + gauss() * H.angErr * big,
             spd: Math.hypot(b.vx, b.vy) * (1 + (rng() * 2 - 1) * H.spdErr),
             ox: b.x + gauss() * 0.15, oy: b.y + gauss() * 0.15, t0: now,
             ignore: rng() < H.miss + far * 0.45, sx: sxv, sy: syv};
      per.set(b, rec);
    }
    if (rec.ignore || now < rec.at) continue;
    // predicted path from what was seen when it was noticed (straight line, no bounces)
    const vx = Math.cos(rec.ang) * rec.spd, vy = Math.sin(rec.ang) * rec.spd;
    const bx = rec.ox + vx * (now - rec.t0), by = rec.oy + vy * (now - rec.t0);
    const rx = w.x - bx, ry = w.y - by, v2 = vx * vx + vy * vy;
    const t = (rx * vx + ry * vy) / v2;
    if (t < 0 || t > 0.9 * dodgeSkill + 0.35) continue;
    const px = bx + vx * t - w.x, py = by + vy * t - w.y, pd = Math.hypot(px, py);
    if (pd > 0.8) continue;
    // react — but not the same way every time
    let nx = -px, ny = -py, nl = Math.hypot(nx, ny);
    if (nl < 0.05){ const s = rng() < 0.5 ? 1 : -1; nx = -vy * s; ny = vx * s; nl = Math.hypot(nx, ny); }
    nx /= nl; ny /= nl;
    const r = rng();
    if (r < H.wrong){ nx = -nx; ny = -ny; }                      // panics the wrong way
    else if (r < H.wrong + 0.15){ const sp = Math.sqrt(v2); nx = nx * 0.5 + vx / sp * 0.7; ny = ny * 0.5 + vy / sp * 0.7; } // backs away along the shot
    const turn = gauss() * 0.35, c = Math.cos(turn), sn = Math.sin(turn);
    const k = 1.6 * (0.7 + rng() * 0.6);
    w.dodge = {mx: (nx * c - ny * sn) * k, my: (nx * sn + ny * c) * k, until: now + 0.22 + rng() * 0.4};
    return w.dodge;
  }
  return null;
}

function aiMove(w, dt){
  const def = w.def, D = diff();
  let mx = 0, my = 0;
  const speed = def.speed * D.spd;
  // danger: bullets — reacted to like a person, not a machine (see perceive())
  const dodgeSkill = def.dodge || (speed > 0 ? 0.25 : 0);
  let dodging = false;
  if (dodgeSkill > 0){
    const dv = perceive(w, dodgeSkill);
    if (dv){ mx += dv.mx; my += dv.my; dodging = true; }
  }
  // danger: bombs
  for (const b of bombs){
    if (!b.alive) continue;
    const dx = w.x - b.x, dy = w.y - b.y, d = Math.hypot(dx, dy);
    if (d < BOMB_R + 0.7 && (b.owner !== w || b.t > 0.2)){ mx += dx / (d || 1) * 1.4; my += dy / (d || 1) * 1.4; dodging = true; }
  }
  if (!dodging && speed > 0){
    w.goalTimer -= dt;
    if (w.goalTimer <= 0){ pickGoal(w); if (!w.path.length) w.goalTimer = 1; }
    if (w.path.length){
      const p = w.path[0], dx = p.x - w.x, dy = p.y - w.y, d = Math.hypot(dx, dy);
      if (d < 0.12){ w.path.shift(); if (!w.path.length) w.goalTimer = Math.min(w.goalTimer, rng(0.2, 0.9)); }
      else { mx = dx / d; my = dy / d; }
    }
  }
  const ml = Math.hypot(mx, my);
  if (ml > 1){ mx /= ml; my /= ml; }
  const sp = dodging ? Math.max(speed, 1.4 * dodgeSkill + 0.8) : speed;
  moveWizard(w, mx * sp, my * sp, dt);
}

// ---------- input ----------
const keys = {};
let mouse = {x: 0, y: 0, in: false};
let touchMove = null; // {id, sx, sy, x, y, t, drag}
let lastPointerType = 'mouse';
function screenToWorld(px, py){ return {x: (px - OX) / T, y: (py - OY) / T}; }
function playerFireAt(px, py){
  if (state !== 'play' || !player || !player.alive) return;
  const w = screenToWorld(px, py);
  if (player.cd > 0) return;
  if (fire(player, Math.atan2(w.y - player.y, w.x - player.x))) player.cd = PLAYER.cd;
}
function playerBomb(){ if (state === 'play' && player && player.alive) placeBomb(player), updateHUD(); }

cv.addEventListener('pointerdown', e => {
  lastPointerType = e.pointerType;
  if (e.pointerType === 'mouse'){ if (e.button === 0) playerFireAt(e.clientX, e.clientY); return; }
  if (!touchMove) touchMove = {id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), drag: false};
  else playerFireAt(e.clientX, e.clientY); // second finger taps fire too
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse'){ mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true; return; }
  if (touchMove && e.pointerId === touchMove.id){
    touchMove.x = e.clientX; touchMove.y = e.clientY;
    if (!touchMove.drag && Math.hypot(touchMove.x - touchMove.sx, touchMove.y - touchMove.sy) > 12) touchMove.drag = true;
  }
});
function endTouch(e){
  if (touchMove && e.pointerId === touchMove.id){
    if (!touchMove.drag && performance.now() - touchMove.t < 350) playerFireAt(touchMove.sx, touchMove.sy);
    touchMove = null;
  }
}
cv.addEventListener('pointerup', endTouch);
cv.addEventListener('pointercancel', e => { if (touchMove && e.pointerId === touchMove.id) touchMove = null; });
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse.in = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE' || e.code === 'Space'){ playerBomb(); e.preventDefault(); }
  if (e.code === 'Escape' || e.code === 'KeyP'){ if (state === 'play') openPause(); else if (state === 'pause') closePause(); }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; touchMove = null; if (state === 'play') openPause(); });
const bombBtn = document.getElementById('btnBomb');
bombBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); playerBomb(); });

function playerInput(){
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my -= 1; if (keys.KeyS || keys.ArrowDown) my += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (touchMove && touchMove.drag){
    const dx = touchMove.x - touchMove.sx, dy = touchMove.y - touchMove.sy, d = Math.hypot(dx, dy);
    const k = clamp((d - 6) / 40, 0, 1);
    if (d > 0) { mx = dx / d * k; my = dy / d * k; }
    // let the anchor follow when finger travels far (comfortable one-thumb control)
    if (d > 70){ touchMove.sx += dx / d * (d - 70); touchMove.sy += dy / d * (d - 70); }
  }
  if (DEBUG && window.__mk && window.__mk.botInput){ mx = window.__mk.botInput.mx; my = window.__mk.botInput.my; }
  const l = Math.hypot(mx, my); if (l > 1){ mx /= l; my /= l; }
  return {mx, my};
}

// ---------- update ----------
function update(dt){
  simTime += dt;
  for (const w of wizards){ w.fireFlash = Math.max(0, w.fireFlash - dt); w.recoil = Math.max(0, w.recoil - dt * 6); }
  shake = Math.max(0, shake - dt);
  for (const w of wizards){
    const k = 1 - Math.exp(-dt * 24);
    w.rx += (w.x - w.rx) * k; w.ry += (w.y - w.ry) * k;
    const vx = (w.x - (w.px === undefined ? w.x : w.px)) / dt; w.px = w.x;
    w.vxs = (w.vxs || 0) + (vx - (w.vxs || 0)) * (1 - Math.exp(-dt * 6));
    const lean = clamp(w.vxs * 0.055, -0.2, 0.2);
    w.tilt += (lean - w.tilt) * (1 - Math.exp(-dt * 5));
  }
  for (const p of parts) p.t += dt;
  parts = parts.filter(p => p.t < p.life);
  for (const w of wizards){ if (!w.alive && w.dying >= 0){ const before = w.dying; w.dying += dt; if (before < 0.22 && w.dying >= 0.22) poofDeath(w); } }

  if (state === 'play'){
    stageTimer += dt;
    if (player.alive){
      player.cd -= dt;
      const {mx, my} = playerInput();
      moveWizard(player, mx * PLAYER.speed, my * PLAYER.speed, dt);
      if (lastPointerType === 'mouse' && mouse.in && Math.abs(mx) < 0.01){ const wpt = screenToWorld(mouse.x, mouse.y); player.face = wpt.x >= player.x ? 1 : -1; }
    }
    for (const w of wizards){
      if (!w.alive || w.kind !== 'enemy') continue;
      w.cd -= dt; w.bombCd -= dt; w.flee = Math.max(0, w.flee - dt); w.noShot = (w.noShot || 0) + dt;
      w.think -= dt;
      if (w.think <= 0){ w.think = 0.12 + rng(0.12); aiThink(w); }
      aiMove(w, dt);
    }
    separate();
    for (const b of bullets) if (b.alive) stepBullet(b, dt);
    bulletCollisions();
    bullets = bullets.filter(b => b.alive);
    for (const b of bombs) if (b.alive) stepBomb(b, dt);
    bombs = bombs.filter(b => b.alive);

    const foes = wizards.filter(w => w.kind === 'enemy' && w.alive).length;
    if (!player.alive){ state = 'dying'; stateTimer = 0; }
    else if (foes === 0){ state = 'cleared'; stateTimer = 0; }
  } else if (state === 'dying' || state === 'cleared'){
    stateTimer += dt;
    for (const b of bullets) if (b.alive) stepBullet(b, dt);
    bullets = bullets.filter(b => b.alive);
    if (state === 'cleared' && stateTimer > 0.4 && !player.alive){ state = 'dying'; stateTimer = 0.4; }
    if (stateTimer > 1.6){ if (state === 'dying') onPlayerDead(); else onStageClear(); }
  }
}

function stageLabel(){ return `${course.name} ${stageIdx + 1}/${course.stages.length}`; }
function onPlayerDead(){
  lives--;
  updateHUD();
  if (lives <= 0){ gameOver(); return; }
  showCard('ミス！', `のこり ${lives}`, [], [], 1500, () => { startStage(stageIdx, false); showIntro(); });
  state = 'card';
}
function onStageClear(){
  beep('clear');
  score += 500 * (1 + COURSES.indexOf(course));
  const P = prog(course.id), last = stageIdx === course.stages.length - 1;
  let extra = '';
  if ((stageIdx + 1) % 5 === 0 && !last){ lives++; extra = '\n残機 +1'; }
  P.reached = Math.max(P.reached, Math.min(stageIdx + 1, course.stages.length - 1)); // unlock the next stage
  if (!P.done.includes(stageIdx)) P.done.push(stageIdx);
  if (last) P.cleared = true;
  P.best = Math.max(P.best, score); persist();
  updateHUD();
  state = 'card';
  if (last){
    showCard('コースクリア！', `${course.name}コース クリア\nスコア ${score}`, [], [['コース選択へ', () => openCourses()]], 0);
  } else {
    showCard('クリア！', `${stageLabel()}${extra}`, [], [], 1300, () => { startStage(stageIdx + 1, true); showIntro(); });
  }
}
function gameOver(){
  const P = prog(course.id); P.best = Math.max(P.best, score); persist();
  state = 'over';
  showCard('ゲームオーバー', `スコア ${score}\n${stageLabel()}`, [], [['このステージから', () => startCourse(course.id, stageIdx)], ['ステージ選択へ', () => openStages(course)]], 0);
}

// ---------- render ----------
function sx(x){ return OX + x * T; } function sy(y){ return OY + y * T; }
function spriteFor(w){ return w.kind === 'player' ? IMG.hero : IMG[w.def.sprite]; }

function render(){
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = course.bg; ctx.fillRect(0, 0, W, H);
  if (!floorLayer) return;
  let shx = 0, shy = 0;
  if (shake > 0){ shx = (hash(Math.floor(simTime * 30)) - 0.5) * shake * T * 0.5; shy = (hash(Math.floor(simTime * 30) + 9) - 0.5) * shake * T * 0.5; }
  ctx.save(); ctx.translate(shx, shy);
  ctx.drawImage(floorLayer, OX, OY, COLS * T, ROWS * T);
  const frame = Math.floor(simTime * 12); // stop-motion clock

  // marks on floor
  for (const m of marks){
    if (m.k === 'burn'){ const g = ctx.createRadialGradient(sx(m.x), sy(m.y), 0, sx(m.x), sy(m.y), T * m.s); g.addColorStop(0, 'rgba(10,6,4,0.55)'); g.addColorStop(1, 'rgba(10,6,4,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx(m.x), sy(m.y), T * m.s, 0, 7); ctx.fill(); }
    else { ctx.save(); ctx.globalAlpha = 0.55; ctx.translate(sx(m.x), sy(m.y)); ctx.rotate(m.rot); ctx.scale(1, 0.7); const s = T * 0.5; ctx.drawImage(IMG.starBig, -s / 2, -s / 2, s, s); ctx.restore(); }
  }
  // bombs + bullet shadows + rings (ground layer)
  for (const w of wizards){ if (!w.alive) continue; drawRing(w); }
  for (const b of bullets){ ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(sx(b.x), sy(b.y), T * 0.12, T * 0.07, 0, 0, 7); ctx.fill(); }

  // y-sorted: walls row by row, then actors in that row
  const actors = [];
  for (const w of wizards) if (w.alive || (w.dying >= 0 && w.dying < 0.22)) actors.push({y: w.y, k: 'w', o: w});
  for (const b of bombs) actors.push({y: b.y, k: 'b', o: b});
  actors.sort((a, b) => a.y - b.y);
  let ai = 0;
  for (let cy = 0; cy < ROWS; cy++){
    while (ai < actors.length && actors[ai].y < cy + 0.5){ drawActor(actors[ai], frame); ai++; }
    for (let cx = 0; cx < COLS; cx++) if (grid[cy][cx]) drawWall(cx, cy);
  }
  while (ai < actors.length){ drawActor(actors[ai], frame); ai++; }

  // bullets (float above ground)
  for (const b of bullets) drawBullet(b);
  // particles
  for (const p of parts) drawPart(p, frame);
  ctx.restore();

  // touch joystick anchor (subtle)
  if (touchMove && touchMove.drag && state === 'play'){
    ctx.strokeStyle = 'rgba(253,243,225,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(touchMove.sx, touchMove.sy, 40, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(253,243,225,0.35)'; const dx = touchMove.x - touchMove.sx, dy = touchMove.y - touchMove.sy, d = Math.hypot(dx, dy), k = Math.min(1, 40 / (d || 1));
    ctx.beginPath(); ctx.arc(touchMove.sx + dx * k, touchMove.sy + dy * k, 14, 0, 7); ctx.fill();
  }
  // PC reticle
  if (lastPointerType === 'mouse' && mouse.in && state === 'play'){
    ctx.strokeStyle = 'rgba(255,215,94,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 9, 0, 7); ctx.moveTo(mouse.x - 14, mouse.y); ctx.lineTo(mouse.x - 5, mouse.y); ctx.moveTo(mouse.x + 5, mouse.y); ctx.lineTo(mouse.x + 14, mouse.y); ctx.moveTo(mouse.x, mouse.y - 14); ctx.lineTo(mouse.x, mouse.y - 5); ctx.moveTo(mouse.x, mouse.y + 5); ctx.lineTo(mouse.x, mouse.y + 14); ctx.stroke();
  }
}

function drawRing(w){
  if (w.kind === 'enemy' && w.def.invis && w.fireFlash <= 0) return;
  const x = sx(w.x), y = sy(w.y);
  const up = (Math.sin(Math.floor(simTime * 12) / 12 * 1.9 + w.id * 1.7) + 1) / 2; // matches the float bob
  const shs = 1 - up * 0.12;
  ctx.fillStyle = `rgba(0,0,0,${0.42 - up * 0.08})`; ctx.beginPath(); ctx.ellipse(x, y, T * 0.4 * shs, T * 0.2 * shs, 0, 0, 7); ctx.fill();
  const r = w.hitR * T;
  ctx.lineWidth = Math.max(2, T * 0.07);
  ctx.strokeStyle = w.kind === 'player' ? '#ffd75e' : '#ff6b6b';
  ctx.fillStyle = w.kind === 'player' ? 'rgba(255,215,94,0.18)' : 'rgba(255,107,107,0.14)';
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.62, 0, 0, 7); ctx.fill(); ctx.stroke();
}

function drawWall(cx, cy){
  const v = grid[cy][cx];
  if (v === 1){
    // raised crystal block: dark front face + lit top (image), so walls never read as floor
    const im = IMG[course.id + '_wall'];
    const lift = T * 0.3, x0 = sx(cx), y0 = sy(cy);
    const below = cy + 1 < ROWS && grid[cy + 1][cx] === 1;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x0 + T * 0.06, y0 + T * 0.75, T, T * 0.35);
    if (!below){
      const g = ctx.createLinearGradient(0, y0 + T - lift, 0, y0 + T);
      g.addColorStop(0, course.face[0]); g.addColorStop(1, course.face[1]);
      ctx.fillStyle = g; ctx.fillRect(x0, y0 + T - lift, T, lift);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0, y0 + T - lift, T, Math.max(1, T * 0.04));
    }
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 1, y0 - lift - 1, T + 2, T + 2); ctx.clip();
    ctx.translate(x0 + T / 2, y0 - lift + T / 2);
    if (wallVar[cy][cx] > 2) ctx.scale(-1, 1);
    ctx.drawImage(im, -T * 0.56, -T * 0.56, T * 1.12, T * 1.12); ctx.restore();
    if (course.glow){ ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = course.glow; ctx.fillRect(x0, y0 - lift, T, T); ctx.restore(); }
  } else if (v === 2){
    const im = IMG[course.id + '_brk'];
    const dh = T * 0.98, dw = Math.min(T * 1.05, dh * im.width / im.height);
    ctx.fillStyle = 'rgba(255,230,180,0.10)'; ctx.fillRect(sx(cx) + T * 0.04, sy(cy) + T * 0.04, T * 0.92, T * 0.92);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(sx(cx + 0.5), sy(cy + 0.9), T * 0.45, T * 0.16, 0, 0, 7); ctx.fill();
    ctx.drawImage(im, sx(cx + 0.5) - dw / 2, sy(cy + 1) - dh + T * 0.02, dw, dh);
  }
}

// Riding sprites face left (handle forward on the left); flip to face right.
function drawActor(a, frame){
  if (a.k === 'b') return drawBomb(a.o, frame);
  const w = a.o, im = spriteFor(w);
  const q = frame + w.id * 7;               // per-actor stop-motion jitter seed
  const tq = Math.floor(simTime * 12) / 12; // stop-motion clock (12 fps)
  const h = T * RIDER_H, wd = h * im.width / im.height;
  // slow float up and down; the ground ring stays put
  const lift = T * RIDER_LIFT + Math.sin(tq * 1.9 + w.id * 1.7) * T * 0.05;
  let rot = w.tilt + (hash(q) - 0.5) * 0.025, scx = 1, scy = 1;
  const br = Math.sin(tq * 1.9 + w.id * 1.7 + 1.3) * 0.014; scy += br; scx -= br;
  if (w.recoil > 0){ scy -= 0.1 * w.recoil; scx += 0.1 * w.recoil; }
  let alpha = 1, drop = 0;
  if (!w.alive){ const t = w.dying / 0.22; scy = 1 - 0.75 * t; scx = 1 + 0.45 * t; rot = 0; drop = t * T * 0.2; }
  if (w.kind === 'enemy' && w.def.invis){
    alpha = w.fireFlash > 0 ? 0.35 + w.fireFlash : (!w.alive ? 1 : 0.05 + (hash(q) < 0.08 ? 0.12 : 0));
  }
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(sx(w.rx), sy(w.ry) - lift + drop);
  ctx.rotate(rot);
  ctx.scale(-scx * w.face, scy);
  ctx.drawImage(im, -wd / 2, -h, wd, h);
  ctx.restore();
}

function drawBomb(b, frame){
  const left = b.fuse - b.t;
  const pulse = left < 2 ? (Math.floor(simTime * (left < 1 ? 10 : 5)) % 2) : 0;
  const s = T * (0.62 + pulse * 0.06), im = IMG.bomb;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(sx(b.x), sy(b.y), T * 0.26, T * 0.12, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(sx(b.x), sy(b.y) + T * 0.08);
  ctx.rotate((hash(frame + b.x * 99) - 0.5) * 0.06);
  ctx.drawImage(im, -s * im.width / im.height / 2, -s, s * im.width / im.height, s);
  if (pulse){ ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff5030'; ctx.beginPath(); ctx.arc(0, -s * 0.4, s * 0.45, 0, 7); ctx.fill(); }
  ctx.restore();
  if (b.owner === player && b.t < 1.5){ // show blast radius briefly for own bombs
    ctx.strokeStyle = 'rgba(255,120,80,0.25)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sx(b.x), sy(b.y), BOMB_R * T, BOMB_R * T, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
}

let ORB_ENEMY = null;
function drawBullet(b){
  // just after firing, the orb comes out of the wand tip and settles onto its real (logic) path at HAND_H
  const e = 1 - Math.min(1, b.age / 0.12), ee = e * e * (3 - 2 * e);
  const x = sx(b.x + (b.hx - b.ox) * ee), y = sy(b.y + (b.hy - b.oy) * ee) - T * (HAND_H + (b.hh - HAND_H) * ee);
  for (let i = 0; i < b.trail.length; i += 2){
    const a = (i / b.trail.length) * 0.35;
    ctx.fillStyle = b.enemy ? `rgba(255,120,150,${a})` : `rgba(140,200,255,${a})`;
    ctx.beginPath(); ctx.arc(sx(b.trail[i]), sy(b.trail[i + 1]) - T * HAND_H, T * 0.08 * (i / b.trail.length + 0.4), 0, 7); ctx.fill();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, T * 0.42);
  g.addColorStop(0, b.enemy ? 'rgba(255,90,140,0.55)' : 'rgba(110,190,255,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, T * 0.42, 0, 7); ctx.fill(); ctx.restore();
  const s = T * (b.fast ? 0.34 : 0.4), im = b.enemy ? ORB_ENEMY : IMG.orb;
  ctx.drawImage(im, x - s / 2, y - s / 2, s, s);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, T * CORE_R, 0, 7); ctx.fill(); // core = hitbox
}

function drawPart(p, frame){
  const t = Math.floor(p.t * 12) / 12, k = t / p.life; // stop-motion steps
  if (p.k === 'smoke'){
    if (t < 0) return;
    const x = sx(p.x + (p.vx || 0) * t), y = sy(p.y + (p.vy || 0) * t);
    const r = T * p.s * (0.5 + k * 0.9);
    ctx.save(); ctx.globalAlpha = (1 - k) * 0.95;
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    if (p.dark){ g.addColorStop(0, '#d8d0c8'); g.addColorStop(0.7, '#8d847f'); g.addColorStop(1, '#4d4642'); }
    else { g.addColorStop(0, '#fffdf6'); g.addColorStop(0.7, '#efe4d2'); g.addColorStop(1, '#b8a892'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  } else if (p.k === 'star'){
    const x = sx(p.x + p.vx * t), y = sy(p.y + p.vy * t + 2.2 * t * t);
    const s = T * p.s * (k < 0.15 ? k / 0.15 : 1);
    ctx.save(); ctx.globalAlpha = 1 - Math.max(0, (k - 0.7) / 0.3); ctx.translate(x, y); ctx.rotate(p.rot + p.vr * t);
    ctx.drawImage(IMG.starBig, -s / 2, -s / 2, s, s); ctx.restore();
  } else if (p.k === 'boom'){
    const im = IMG.boom, grow = Math.min(1, t / 0.12), s = T * BOMB_R * 2.2 * (0.35 + 0.65 * grow);
    ctx.save(); ctx.globalAlpha = 1 - Math.max(0, (k - 0.45) / 0.55);
    ctx.translate(sx(p.x), sy(p.y)); ctx.rotate((hash(frame) - 0.5) * 0.1);
    ctx.drawImage(im, -s / 2, -s * 0.6, s, s * im.height / im.width); ctx.restore();
  } else if (p.k === 'chip'){
    const z = Math.max(0, p.vz * t - 6 * t * t);
    const x = sx(p.x + p.vx * t * 0.6), y = sy(p.y + p.vy * t * 0.6) - z * T;
    const s = T * p.s;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(x, y); ctx.rotate(p.rot + p.vr * t);
    ctx.drawImage(IMG[course.id + '_brk'], -s / 2, -s / 2, s, s); ctx.restore();
  } else if (p.k === 'spark'){
    ctx.fillStyle = `rgba(200,230,255,${1 - k})`;
    ctx.beginPath(); ctx.arc(sx(p.x + p.vx * t), sy(p.y + p.vy * t) - T * HAND_H, T * 0.05, 0, 7); ctx.fill();
  } else if (p.k === 'muzzle'){
    const r = T * (0.12 + 0.22 * k);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.enemy ? '#ff7aa8' : '#9fd8ff'; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y) - T * p.h, r, 0, 7); ctx.fill(); ctx.restore();
  }
}

// ---------- HUD / UI ----------
const $ = id => document.getElementById(id);
function updateHUD(){
  $('hudStage').textContent = stageLabel();
  $('hudScore').textContent = score;
  const lv = $('hudLives'); lv.innerHTML = '';
  const li = document.createElement('img'); li.src = 'assets/hero.png'; li.alt = ''; lv.appendChild(li);
  lv.appendChild(document.createTextNode('×' + Math.max(0, lives)));
  const fo = $('hudFoes'); fo.innerHTML = '';
  const foes = wizards.filter(w => w.kind === 'enemy');
  if (window.innerWidth < 480 && foes.length > 3){ // narrow screens: compact count so the bar never overflows
    const i = document.createElement('img'); i.src = 'assets/apprentice.png'; i.alt = ''; fo.appendChild(i);
    fo.appendChild(document.createTextNode(`${foes.filter(w => w.alive).length}/${foes.length}`));
  } else for (const w of foes){ const i = document.createElement('img'); i.src = w.def.sprite === 'shadow' ? 'assets/hero.png' : 'assets/' + w.def.sprite + '.png'; i.alt = ''; if (!w.alive) i.className = 'dead'; if (w.def.sprite === 'shadow') i.style.filter = 'brightness(.35) saturate(.4)'; fo.appendChild(i); }
  if (!fo.children.length) fo.textContent = '—';
  if (player){ const left = PLAYER.bombs - player.bombsOut; $('bombCount').textContent = left; bombBtn.classList.toggle('empty', left <= 0); }
}

const RIDER_URL = {};
function riderURL(key){
  if (RIDER_URL[key]) return RIDER_URL[key];
  return RIDER_URL[key] = key === 'shadow' ? IMG.shadow.toDataURL('image/png') : 'assets/' + key + '.png';
}
function rider(key, k){
  const d = document.createElement('div'); d.className = 'rider'; d.style.animationDelay = (-k * 0.37) + 's';
  const c = document.createElement('img'); c.src = riderURL(key); c.alt = '';
  d.appendChild(c); return d;
}
let cardTimer = 0, cardCb = null;
function showCard(band, main, foes, btns, autoMs, cb){
  $('cardBand').textContent = band; $('cardMain').textContent = main;
  const f = $('cardFoes'); f.innerHTML = '';
  for (const fo of foes){
    const d = document.createElement('div'); d.className = 'foe';
    d.appendChild(rider(fo.sprite, f.children.length)); d.appendChild(document.createTextNode(fo.name + (fo.count > 1 ? ' ×' + fo.count : '')));
    const sm = document.createElement('small'); sm.textContent = fo.note; d.appendChild(sm); f.appendChild(d);
  }
  const b = $('cardBtns'); b.innerHTML = '';
  for (const [label, fn] of btns){ const bt = document.createElement('button'); bt.className = 'bigbtn'; bt.textContent = label; bt.onclick = () => { hideCard(); fn(); }; b.appendChild(bt); }
  $('card').classList.remove('hidden');
  clearTimeout(cardTimer);
  cardCb = cb || null;
  if (autoMs) cardTimer = setTimeout(() => { hideCard(); cb && cb(); }, autoMs);
}
function hideCard(){ clearTimeout(cardTimer); $('card').classList.add('hidden'); }

function showIntro(){
  const counts = {};
  for (const w of wizards) if (w.kind === 'enemy' && w.alive){ counts[w.type] = (counts[w.type] || 0) + 1; }
  const foes = Object.keys(counts).map(k => ({sprite: TYPES[k].sprite, name: TYPES[k].name, note: TYPES[k].note, count: counts[k]}));
  state = 'card';
  showCard(stageLabel(), `敵 ${Object.values(counts).reduce((a, b) => a + b, 0)}人`, foes, [], 1700, () => { state = 'play'; });
}

function startCourse(id, from){
  course = courseById(id); score = 0; lives = 3;
  $('title').classList.add('hidden'); $('courses').classList.add('hidden'); $('stages').classList.add('hidden'); $('pause').classList.add('hidden'); hideCard();
  $('hud').classList.remove('hidden'); bombBtn.classList.remove('hidden');
  startStage(from || 0, true); showIntro();
}
function courseCard(c, i){
  const P = prog(c.id), n = c.stages.length;
  const b = document.createElement('button'); b.className = 'course' + (P.cleared ? ' done' : ''); b.dataset.course = c.id;
  const th = document.createElement('div'); th.className = 'thumb'; th.style.backgroundImage = `url(assets/course/${c.id}_floor.png)`;
  for (const k of ['wall', 'brk']){ const im = document.createElement('img'); im.src = `assets/course/${c.id}_${k}.png`; im.alt = ''; th.appendChild(im); }
  const nm = document.createElement('div'); nm.className = 'cname'; nm.textContent = c.name;
  const info = document.createElement('div'); info.className = 'cinfo';
  info.textContent = P.cleared ? `クリア ・ ${n}ステージ` : `${P.done.length} / ${n} クリア`;
  const lv = document.createElement('div'); lv.className = 'clevel'; lv.textContent = '★'.repeat(i + 1) + '☆'.repeat(5 - i);
  b.append(th, nm, lv, info);
  if (P.cleared){ const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = 'クリア'; b.appendChild(badge); }
  b.onclick = () => chooseCourse(c);
  return b;
}
function openCourses(){
  state = 'title'; hideCard(); $('pause').classList.add('hidden'); $('title').classList.add('hidden'); $('stages').classList.add('hidden');
  $('hud').classList.add('hidden'); bombBtn.classList.add('hidden');
  const g = $('courseGrid'); g.innerHTML = '';
  COURSES.forEach((c, i) => g.appendChild(courseCard(c, i)));
  $('courses').classList.remove('hidden');
}
function chooseCourse(c){ openStages(c); }
function openStages(c){
  state = 'title'; hideCard(); $('pause').classList.add('hidden'); $('courses').classList.add('hidden'); $('title').classList.add('hidden');
  $('hud').classList.add('hidden'); bombBtn.classList.add('hidden');
  const P = prog(c.id), n = c.stages.length;
  $('stagesBand').textContent = `${c.name}コース`;
  $('stagesInfo').textContent = `クリア ${P.done.length} / ${n}${P.best ? ' ・ ベスト ' + P.best : ''}`;
  const g = $('stageGrid'); g.innerHTML = '';
  for (let i = 0; i < n; i++){
    const b = document.createElement('button'), open = i <= P.reached, done = P.done.includes(i);
    b.className = 'stg' + (done ? ' done' : '') + (open ? '' : ' locked'); b.dataset.stage = i; b.disabled = !open;
    if (open) b.innerHTML = `<b>${i + 1}</b><small>${done ? 'クリア' : 'あそべる'}</small>`;
    else { b.innerHTML = '<b>？</b>'; b.setAttribute('aria-label', 'まだあそべないステージ'); } // locked: no number, no content
    if (open) b.onclick = () => startCourse(c.id, i);
    g.appendChild(b);
  }
  $('stages').classList.remove('hidden');
}
function toTitle(){
  state = 'title'; hideCard(); $('pause').classList.add('hidden'); $('courses').classList.add('hidden'); $('title').classList.add('hidden');
  $('hud').classList.add('hidden'); bombBtn.classList.add('hidden'); $('title').classList.remove('hidden');
  titleBest();
}
function titleBest(){ const n = COURSES.filter(c => prog(c.id).cleared).length; $('best').textContent = n ? `クリアしたコース ${n} / ${COURSES.length}` : ''; }
function openPause(){ if (state !== 'play') return; state = 'pause'; $('pause').classList.remove('hidden'); }
function closePause(){ if (state !== 'pause') return; state = 'play'; $('pause').classList.add('hidden'); }
$('btnPause').addEventListener('click', openPause);
$('btnResume').addEventListener('click', closePause);
$('btnPauseClose').addEventListener('click', closePause);
$('btnToTitle').addEventListener('click', () => openStages(course));
$('btnStagesClose').addEventListener('click', openCourses);
$('btnCoursesClose').addEventListener('click', toTitle);
$('btnSound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('magik.sound', soundOn ? 'on' : 'off'); } catch (e) {} $('btnSound').textContent = '音: ' + (soundOn ? 'ON' : 'OFF'); });
$('btnSound').textContent = '音: ' + (soundOn ? 'ON' : 'OFF');
$('btnStart').addEventListener('click', () => { beep('clear'); openCourses(); });

// ---------- loop ----------
let last = performance.now(), acc = 0;
function loop(now){
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state !== 'pause' && state !== 'title'){
    acc += dt; const h = 1 / 120;
    while (acc >= h){ update(h); acc -= h; }
  }
  if (state !== 'title') render();
  requestAnimationFrame(loop);
}
window.addEventListener('resize', () => { if (grid.length) layout(); });

// ---------- boot ----------
loadAssets((d, n) => { $('btnStart').textContent = `よみこみ中… ${Math.round(d / n * 100)}%`; }).then(() => {
  IMG.shadow = tinted(IMG.hero, 'rgba(46,24,72,0.68)');
  ORB_ENEMY = tinted(IMG.orb, 'rgba(255,70,120,0.5)');
  const lu = $('lineup');
  ['hero','apprentice','mushroom','sniper','bomber','stealth','dodger','rapid'].forEach((n, k) => lu.appendChild(rider(n, k)));
  $('btnStart').disabled = false; $('btnStart').textContent = 'スタート';
  titleBest();
  requestAnimationFrame(loop);
}).catch(err => { $('btnStart').textContent = '読み込みに失敗しました'; console.error(err); });

// test hooks (only with ?debug)
if (DEBUG) window.__mk = {
  get state(){ return state; }, set state(v){ state = v; },
  get stage(){ return stageIdx; }, get course(){ return course.id; }, COURSES, botInput: null,
  get score(){ return score; }, get lives(){ return lives; },
  get player(){ return player; }, get wizards(){ return wizards; }, get bullets(){ return bullets; }, get bombs(){ return bombs; }, get grid(){ return grid; },
  invincible: false, TYPES, COLS, ROWS, startCourse, openCourses, openStages: id => openStages(courseById(id)), get save(){ return SAVE; },
  startStage: (i, cid) => { if (cid) course = courseById(cid); startStage(i, true); state = 'play'; hideCard(); },
  update, render, fire: (a) => fire(player, a), placeBomb: () => placeBomb(player), trace,
  killAll: () => { for (const w of wizards) if (w.kind === 'enemy') hitWizard(w, player); },
};
})();
