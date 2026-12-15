# Enemies should react to orbs like people: not instantly, not perfectly, and differently each time.
# Fires straight shots at a dodger from various distances and measures hit rate and reaction delay.
import sys, json
from playwright.sync_api import sync_playwright
PROBE = r"""
(args) => {
  const [cid, si, dist, trials] = args; const mk = window.__mk; mk.invincible = true;
  let hits = 0, delays = [], paths = [];
  for (let k = 0; k < trials; k++){
    mk.startStage(si, cid);
    const G = mk.grid;
    for (let y = 1; y < mk.ROWS - 1; y++) for (let x = 1; x < mk.COLS - 1; x++) G[y][x] = 0; // open arena for a clean probe
    const e = mk.wizards.find(w => w.kind === 'enemy'); const def = mk.TYPES.dodger;
    for (const w of mk.wizards) if (w.kind === 'enemy' && w !== e){ w.alive = false; }
    e.def = Object.assign({}, def); e.type = 'dodger'; e.cd = 999; e.bombCd = 999; e.def.speed = def.speed;
    e.x = e.rx = e.px = 6.5; e.y = e.ry = 6.5; e.path = []; e.goalTimer = 999;
    const p = mk.player; p.x = p.rx = p.px = 6.5 - dist * Math.cos(0.3); p.y = p.ry = 6.5 + dist * Math.sin(0.3);
    for (let f = 0; f < 20; f++) mk.update(1 / 120);
    e.x = e.rx = 6.5; e.y = e.ry = 6.5; e.path = []; e.goalTimer = 999;
    const ang = Math.atan2(e.y - p.y, e.x - p.x); mk.fire(ang);
    const sx = e.x, sy = e.y; let moved = -1, t = 0;
    for (let f = 0; f < 240 && e.alive; f++){ mk.update(1 / 120); t += 1 / 120; if (moved < 0 && Math.hypot(e.x - sx, e.y - sy) > 0.04) moved = t; e.goalTimer = 999; e.path = []; }
    if (!e.alive) hits++;
    if (moved >= 0) delays.push(moved);
    paths.push([Math.round((e.x - sx) * 10) / 10, Math.round((e.y - sy) * 10) / 10]);
  }
  const uniq = new Set(paths.map(p => p.join(','))).size;
  delays.sort((a, b) => a - b);
  return {hits, trials, medDelay: delays.length ? delays[Math.floor(delays.length / 2)] : null, minDelay: delays[0], reacted: delays.length, uniq};
}
"""
fails = []
def ok(c, m):
    if not c: fails.append(m); print('FAIL', m)
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8765/?debug'); pg.wait_for_function("!document.getElementById('btnStart').disabled")
    res = {}
    for cid, si in [('forest', 0), ('space', 19)]:
        for dist in (2.5, 6):
            r = pg.evaluate(PROBE, [cid, si, dist, 40]); res[(cid, dist)] = r
            print(cid, si + 1, 'dist', dist, r)
    if len(sys.argv) > 1 and sys.argv[1] == 'measure':
        sys.exit(0)
    for (cid, dist), r in res.items():
        ok(r['hits'] > 0, f'{cid} dist {dist}: never hit — too perfect')
        ok(r['hits'] < r['trials'], f'{cid} dist {dist}: always hit — no reaction')
        if r['medDelay'] is not None: ok(r['medDelay'] >= 0.15, f'{cid} dist {dist}: reacts too fast ({r["medDelay"]:.2f}s)')
        ok(r['uniq'] >= 6, f'{cid} dist {dist}: reactions too uniform ({r["uniq"]} distinct)')
    ok(res[('space', 2.5)]['hits'] <= res[('forest', 2.5)]['hits'], 'later courses should dodge at least as well')
    for cid in ('forest','space'):
        ok(res[(cid,6)]['medDelay'] is None or res[(cid,2.5)]['medDelay'] is None or res[(cid,6)]['medDelay'] > res[(cid,2.5)]['medDelay'], f'{cid}: far orbs should be noticed later than near ones')
    ok(not errs, 'errors: ' + '; '.join(errs[:3]))
    b.close()
print('FAILS:', len(fails)); sys.exit(1 if fails else 0)
