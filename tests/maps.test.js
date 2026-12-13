// static checks for stages: size, one player, enemies, connectivity
const fs=require('fs'); const src=fs.readFileSync(__dirname+'/../docs/game.js','utf8');
const m=src.match(/const STAGES = (\[[\s\S]*?\n\]);/); const STAGES=eval(m[1]);
let fail=0; const ok=(c,msg)=>{ if(!c){fail++;console.log('FAIL',msg);} };
ok(STAGES.length===12,'12 stages');
const used=new Set();
STAGES.forEach((s,i)=>{
  ok(s.length===15,`stage ${i+1} rows ${s.length}`);
  s.forEach((r,y)=>ok(r.length===11,`stage ${i+1} row ${y} len ${r.length}`));
  const flat=s.join(''); ok((flat.match(/P/g)||[]).length===1,`stage ${i+1} one P`);
  const enemies=(flat.match(/[1-8]/g)||[]); ok(enemies.length>=1,`stage ${i+1} enemies`); enemies.forEach(e=>used.add(e));
  ok(/^[.XoP1-8]+$/.test(flat),`stage ${i+1} chars`);
  // connectivity: treat o as passable (can be bombed); every non-X cell reachable from P
  const W=11,H=15,seen=new Set(); let p; s.forEach((r,y)=>[...r].forEach((c,x)=>{if(c==='P')p=[x,y];}));
  const q=[p]; seen.add(p+'');
  while(q.length){const [x,y]=q.pop(); for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy; if(nx<0||ny<0||nx>=W||ny>=H)continue; if(s[ny][nx]==='X')continue; const k=[nx,ny]+''; if(!seen.has(k)){seen.add(k);q.push([nx,ny]);}}}
  s.forEach((r,y)=>[...r].forEach((c,x)=>{ if(c!=='X') ok(seen.has([x,y]+''),`stage ${i+1} cell ${x},${y} unreachable`); }));
});
ok(used.size===8,'all 8 enemy types used: '+[...used].sort().join(''));
console.log(fail?`${fail} failures`:'maps OK');
process.exit(fail?1:0);
