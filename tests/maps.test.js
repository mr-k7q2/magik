// static checks for course stages: counts, size, one player, enemies, connectivity
global.window = {}; require(__dirname + '/../docs/stages.js'); const S = window.MAGIK_STAGES;
let fail = 0; const ok = (c, msg) => { if (!c){ fail++; console.log('FAIL', msg); } };
const want = {forest:5, cave:7, desert:10, glacier:15, volcano:20, space:20};
for (const [k, n] of Object.entries(want)) ok(S[k] && S[k].length === n, `${k} has ${n} stages`);
ok(Object.values(S).reduce((a, v) => a + v.length, 0) === 77, '77 stages total');
const used = new Set(); let prevAvg = 0;
for (const [cid, list] of Object.entries(S)){
  let sum = 0;
  list.forEach((s, i) => {
    const tag = `${cid} ${i + 1}`;
    ok(s.length === 15, `${tag} rows`); s.forEach((r, y) => ok(r.length === 11, `${tag} row ${y}`));
    const flat = s.join(''); ok((flat.match(/P/g) || []).length === 1, `${tag} one P`);
    const en = flat.match(/[1-8]/g) || []; ok(en.length >= 1, `${tag} enemies`); en.forEach(e => used.add(e)); sum += en.length;
    ok(/^[.XoP1-8]+$/.test(flat), `${tag} chars`);
    let p; s.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'P') p = [x, y]; }));
    const seen = new Set([p + '']), q = [p];
    while (q.length){ const [x, y] = q.pop(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= 11 || ny >= 15 || s[ny][nx] === 'X') continue; const k = [nx, ny] + ''; if (!seen.has(k)){ seen.add(k); q.push([nx, ny]); } } }
    s.forEach((r, y) => [...r].forEach((c, x) => { if (c !== 'X') ok(seen.has([x, y] + ''), `${tag} cell ${x},${y} unreachable`); }));
  });
  const avg = sum / list.length; ok(avg >= prevAvg, `${cid} average enemy count should not drop (${avg.toFixed(1)} < ${prevAvg.toFixed(1)})`); prevAvg = avg;
}
ok(used.size === 8, 'all 8 enemy types used: ' + [...used].sort().join(''));
console.log(fail ? `${fail} failures` : 'maps OK (77 stages)');
process.exit(fail ? 1 : 0);
