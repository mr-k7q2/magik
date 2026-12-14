# Every stage: an invincible bot player must clear it, and no wizard may ever sit inside a wall.
import sys, time
from playwright.sync_api import sync_playwright
BOT = r"""
(args) => {
  const [cid, si, maxSec] = args; const mk = window.__mk;
  mk.invincible = true; mk.startStage(si, cid);
  const P = mk.player, G = mk.grid, R = mk.ROWS, C = mk.COLS, dt = 1 / 60;
  let t = 0, think = 0, path = [], inWall = 0, shots = 0;
  const pass = (x, y) => x >= 0 && y >= 0 && x < C && y < R && G[y][x] !== 1;
  function plan(target){
    const sx = Math.floor(P.x), sy = Math.floor(P.y), prev = new Map([[sx + ',' + sy, null]]), q = [[sx, sy]];
    const tk = Math.floor(target.x) + ',' + Math.floor(target.y);
    for (let h = 0; h < q.length; h++){ const [x, y] = q[h]; if (x + ',' + y === tk) break;
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (!pass(nx, ny) || prev.has(k)) continue; prev.set(k, x + ',' + y); q.push([nx, ny]); } }
    const out = []; let k = tk; while (k && prev.has(k) && prev.get(k) !== null){ const [x, y] = k.split(',').map(Number); out.push({x: x + 0.5, y: y + 0.5}); k = prev.get(k); }
    return out.reverse();
  }
  while (t < maxSec){
    const en = mk.wizards.filter(w => w.kind === 'enemy' && w.alive);
    if (!en.length){ mk.botInput = null; return {ok: true, t: Math.round(t), shots, inWall}; }
    for (const w of mk.wizards) if (w.alive && G[Math.floor(w.y)][Math.floor(w.x)] > 0) inWall++;
    think -= dt;
    if (think <= 0){
      think = 0.1;
      if (P.bulletsOut < 5){
        let best = null; const angs = en.map(e => Math.atan2(e.y - P.y, e.x - P.x));
        for (let k = 0; k < 48; k++) angs.push(k / 48 * Math.PI * 2);
        for (const a of angs){ const r = mk.trace(P.x, P.y, a, 1, P); if (r && r.hit.kind === 'enemy' && (!best || r.dist < best.d)) best = {a, d: r.dist}; }
        if (best){ mk.fire(best.a); shots++; }
      }
      const near = en.slice().sort((a, b) => Math.hypot(a.x - P.x, a.y - P.y) - Math.hypot(b.x - P.x, b.y - P.y))[0];
      path = plan(near);
    }
    let mx = 0, my = 0;
    if (path.length){
      const n = path[0], cx = Math.floor(n.x), cy = Math.floor(n.y);
      if (G[cy][cx] === 2){ if (mk.placeBomb()){ const b = mk.bombs[mk.bombs.length - 1]; b.fuse = b.t + 0.5; } }
      else { const dx = n.x - P.x, dy = n.y - P.y, d = Math.hypot(dx, dy); if (d < 0.15) path.shift(); else { mx = dx / d; my = dy / d; } }
    }
    mk.botInput = {mx, my};
    mk.update(dt); t += dt;
  }
  mk.botInput = null;
  return {ok: false, t: Math.round(t), left: mk.wizards.filter(w => w.kind === 'enemy' && w.alive).length, shots, inWall};
}
"""
fails = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 800, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/?debug'); pg.wait_for_function("!document.getElementById('btnStart').disabled", timeout=20000)
    courses = pg.evaluate("window.__mk.COURSES.map(c => [c.id, c.stages.length])")
    t0 = time.time(); total = 0
    for cid, n in courses:
        times = []
        for si in range(n):
            r = pg.evaluate(BOT, [cid, si, 240])
            total += 1; times.append(r['t'])
            if not r['ok']: fails.append(f"{cid} {si+1}: not cleared in 240s ({r.get('left')} left)")
            if r['inWall']: fails.append(f"{cid} {si+1}: wizard inside a wall ({r['inWall']} frames)")
        print(f"{cid:8s} {n:2d} stages  bot clear time (s): {times}")
    print(f"{total} stages in {time.time()-t0:.0f}s real time")
    if errs: fails.append('page errors: ' + '; '.join(errs[:3]))
    b.close()
for f in fails: print('FAIL', f)
print('FAILS:', len(fails)); sys.exit(1 if fails else 0)
