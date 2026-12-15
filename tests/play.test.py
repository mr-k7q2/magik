import sys, json, time
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/?debug'
fails=[]
def ok(c,m):
    if not c: fails.append(m); print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch()
    # ---- desktop ----
    pg=b.new_page(viewport={'width':1280,'height':800})
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL); pg.wait_for_function("!document.getElementById('btnStart').disabled",timeout=15000)
    pg.screenshot(path='/tmp/shot_title_desktop.png')
    pg.click('#btnStart'); pg.wait_for_selector('#courses:not(.hidden)')
    ok(pg.locator('#courseGrid .course').count()==6, 'course select shows 6 courses')
    pg.screenshot(path='/tmp/shot_courses_desktop.png')
    pg.click('#courseGrid .course >> nth=0'); pg.wait_for_selector('#stages:not(.hidden)')
    ok(pg.locator('#stageGrid .stg').count()==5 and pg.locator('#stageGrid .stg.locked').count()==4, 'forest: 5 stages, only stage 1 open on a fresh device')
    pg.screenshot(path='/tmp/shot_stages_desktop.png')
    lk=pg.evaluate("[...document.querySelectorAll('#stageGrid .stg.locked')].map(b=>[b.textContent.trim(), b.disabled])")
    ok(all(x==['？',True] for x in lk), f'locked stages show only ？ and cannot be pressed {lk}')
    pg.click('#stageGrid .stg >> nth=0'); pg.wait_for_function("window.__mk.state==='play'",timeout=5000)
    ok(pg.evaluate("window.__mk.course")=='forest','first card starts the forest course')
    pg.wait_for_timeout(1500)
    pg.screenshot(path='/tmp/shot_play_desktop.png')
    # simulate every stage headlessly with invincible player
    res=pg.evaluate("""() => {
      const mk=window.__mk; mk.invincible=true; const out=[];
      for(const c of mk.COURSES) for(let i=0;i<c.stages.length;i++){
        mk.startStage(i, c.id);
        const start=mk.wizards.filter(w=>w.kind==='enemy').map(w=>[w.x,w.y]);
        let shots=0, maxB=0; const seenB=new Set(); const maxD=start.map(()=>0);
        const floors=[]; for(let y=1;y<mk.ROWS-1;y++)for(let x=1;x<mk.COLS-1;x++) if(!mk.grid[y][x]) floors.push([x+.5,y+.5]);
        for(let f=0;f<120*15;f++){ if(f%360===0 && f>0){ const c=floors[(f*7919)%floors.length]; mk.player.x=c[0]; mk.player.y=c[1]; } mk.update(1/120); mk.wizards.filter(w=>w.kind==='enemy').forEach((w,k)=>{maxD[k]=Math.max(maxD[k],Math.hypot(w.x-start[k][0],w.y-start[k][1]));}); for(const b of mk.bullets){ if(!seenB.has(b)){seenB.add(b); if(b.enemy) shots++;} } }
        const en=mk.wizards.filter(w=>w.kind==='enemy');
        const moved=en.map((w,k)=>maxD[k]>0.5 || w.def.speed===0).filter(Boolean).length;
        const inWall=mk.wizards.filter(w=>w.alive && mk.grid[Math.floor(w.y)][Math.floor(w.x)]>0).length;
        out.push({c:c.id, i, enemies:en.length, shots, moved, inWall});
      }
      return out;}""")
    print('roam test stages:', len(res))
    for r in res:
        tag=f"{r['c']} {r['i']+1}"
        ok(r['shots']>0, f"{tag} enemies never fired")
        ok(r['inWall']==0, f"{tag} wizard stuck in wall")
        ok(r['moved']==r['enemies'], f"{tag} some mobile enemy never moved")
    # bombs: player places bomb next to breakable wall and it explodes + breaks
    r=pg.evaluate("""() => { const mk=window.__mk; mk.invincible=true; mk.startStage(1,'forest');
      // put the player on a floor cell next to a breakable wall
      const G=mk.grid; let spot=null;
      for(let y=1;y<mk.ROWS-1 && !spot;y++) for(let x=1;x<mk.COLS-1 && !spot;x++) if(G[y][x]===2) for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]) if(!spot && G[y+dy][x+dx]===0) spot=[x+dx+.5,y+dy+.5];
      const p=mk.player; p.x=spot[0]; p.y=spot[1]; const before=mk.grid.flat().filter(v=>v===2).length;
      for (const w of mk.wizards) if (w.kind==='enemy') w.cd=999;
      mk.placeBomb(); for(let f=0;f<120*9;f++) mk.update(1/120);
      return {before, after: mk.grid.flat().filter(v=>v===2).length}; }""")
    print('bomb',r); ok(r['after']<r['before'],'bomb broke no amber wall')
    # self-destruct: bomb kills player when not invincible
    r=pg.evaluate("""() => { const mk=window.__mk; mk.invincible=false; mk.startStage(0,'forest');
      for (const w of mk.wizards) if (w.kind==='enemy') w.cd=999;
      mk.placeBomb(); for(let f=0;f<120*9;f++) mk.update(1/120); return mk.player.alive; }""")
    ok(r is False,'own bomb should kill player (self-destruct)')
    # bullet bounces exactly once then dies
    r=pg.evaluate("""() => { const mk=window.__mk; mk.invincible=true; mk.startStage(0,'forest');
      for (const w of mk.wizards) if (w.kind==='enemy') { w.cd=999; w.x=1.5; w.y=1.5; }
      const p=mk.player; p.x=6.5; p.y=13.5; mk.fire(0); const b=mk.bullets[0]; let bounces=0, lastVx=b.vx, life=0;
      for(let f=0;f<120*6 && b.alive;f++){ mk.update(1/120); if(Math.sign(b.vx)!==Math.sign(lastVx)){bounces++; lastVx=b.vx;} life++; }
      return {bounces, alive:b.alive}; }""")
    print('bounce',r); ok(r['bounces']==1 and not r['alive'],'bullet should bounce once then vanish')
    # bullets start at the rider's hand: on the side it fires toward, within the sprite
    r=pg.evaluate("""() => { const mk=window.__mk; mk.invincible=true; mk.startStage(0,'forest'); const p=mk.player; p.x=p.rx=6.5; p.y=p.ry=7.5;
      for (const w of mk.wizards) if (w.kind==='enemy') w.cd=999;
      mk.fire(0); const a=mk.bullets[mk.bullets.length-1]; for(let f=0;f<30;f++) mk.update(1/120);
      mk.fire(Math.PI); const b=mk.bullets[mk.bullets.length-1];
      return {right:a.hx-p.rx, left:b.hx-p.rx, hh:a.hh}; }""")
    print('tip',r); ok(0<r['right']<0.8 and -0.8<r['left']<0 and r['hh']>1.0, 'orb starts at the wand tip (raised, on the firing side)')
    # progress is saved per course and offered as "continue"
    pg.evaluate("localStorage.removeItem('magik.courses')")
    pg.evaluate("window.__mk.startCourse('cave',0)"); pg.wait_for_timeout(1900)
    pg.evaluate("(()=>{const mk=window.__mk; mk.invincible=true; mk.killAll(); for(let f=0;f<120*2;f++) mk.update(1/120);})()")
    sv=pg.evaluate("JSON.parse(localStorage.getItem('magik.courses')||'{}')")
    print('save',sv); ok(sv.get('cave',{}).get('reached')==1,'cave progress saved after clearing stage 1')
    pg.evaluate("window.__mk.openCourses()")
    info=pg.locator('#courseGrid .course[data-course=cave] .cinfo').inner_text(); ok(info.startswith('1 / 7'), f'cave card shows progress ({info})')
    pg.click('#courseGrid .course[data-course=cave]'); pg.wait_for_selector('#stages:not(.hidden)')
    st=pg.evaluate("[...document.querySelectorAll('#stageGrid .stg')].map(b=>b.className)")
    ok('done' in st[0] and 'locked' not in st[1] and 'locked' in st[2], f'stage 1 cleared, stage 2 unlocked, stage 3 locked {st[:3]}')
    pg.click('#stageGrid .stg >> nth=1'); pg.wait_for_timeout(300)
    ok(pg.evaluate("window.__mk.course")=='cave' and pg.evaluate("window.__mk.stage")==1, 'unlocked stage 2 starts')
    # unlock state survives a reload
    pg.reload(); pg.wait_for_function("!document.getElementById('btnStart').disabled")
    pg.evaluate("window.__mk.openStages('cave')")
    ok(pg.evaluate("document.querySelectorAll('#stageGrid .stg:not(.locked)').length")==2, 'unlocks kept after reload')
    ok(pg.evaluate("document.getElementById('title').classList.contains('hidden')"), 'title hidden behind stage select')
    pg.evaluate("localStorage.removeItem('magik.courses')")
    ok(not errs, 'desktop errors: '+'; '.join(errs[:5]))
    pg.close()
    # ---- mobile ----
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function("!document.getElementById('btnStart').disabled",timeout=15000)
    pg.screenshot(path='/tmp/shot_title_mobile.png')
    sw=pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok(sw[0]<=sw[1],'title horizontal scroll')
    pg.tap('#btnStart'); pg.wait_for_selector('#courses:not(.hidden)')
    sw=pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok(sw[0]<=sw[1],'course select horizontal scroll')
    pg.screenshot(path='/tmp/shot_courses_mobile.png')
    pg.tap('#courseGrid .course >> nth=0'); pg.wait_for_selector('#stages:not(.hidden)')
    sw=pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok(sw[0]<=sw[1],'stage select horizontal scroll')
    pg.screenshot(path='/tmp/shot_stages_mobile.png')
    pg.tap('#stageGrid .stg >> nth=0'); pg.wait_for_function("window.__mk.state==='play'",timeout=5000)
    pg.evaluate("window.__mk.invincible=true")
    pg.wait_for_timeout(800)
    n0=pg.evaluate("window.__mk.player.bulletsOut")
    pg.touchscreen.tap(195,200); pg.wait_for_timeout(80)
    n1=pg.evaluate("window.__mk.player.bulletsOut"); ok(n1>n0,'tap should fire')
    # drag to move via CDP touch
    cdp=ctx.new_cdp_session(pg); x0=pg.evaluate("window.__mk.player.x")
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':200,'y':600}]})
    for i in range(1,15):
        cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':200+i*5,'y':600}]}); pg.wait_for_timeout(30)
    pg.wait_for_timeout(400)
    x1=pg.evaluate("window.__mk.player.x")
    pg.screenshot(path='/tmp/shot_drag_mobile.png')
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    ok(x1>x0+0.3,f'drag should move player right ({x0:.2f}->{x1:.2f})')
    nb=pg.evaluate("window.__mk.bombs.length"); pg.tap('#btnBomb'); pg.wait_for_timeout(50)
    ok(pg.evaluate("window.__mk.bombs.length")>nb,'bomb button should place bomb')
    sw=pg.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok(sw[0]<=sw[1],'play horizontal scroll')
    box=pg.evaluate("(()=>{const b=document.getElementById('btnBomb').getBoundingClientRect();return [b.right,b.bottom,innerWidth,innerHeight]})()")
    ok(box[0]<=box[2] and box[1]<=box[3],'bomb button on screen')
    pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/shot_play_mobile.png')
    # top bar must fit on a phone even with 8 enemies
    pg.evaluate("window.__mk.startCourse('space',19)"); pg.wait_for_timeout(300)
    hb=pg.evaluate("(()=>{const r=document.getElementById('btnPause').getBoundingClientRect(), s=document.getElementById('hudStage').getBoundingClientRect(); return [s.left, r.right, innerWidth]})()")
    ok(hb[0]>=0 and hb[1]<=hb[2], f'HUD fits the phone width {hb}')
    ok(not errs,'mobile errors: '+'; '.join(errs[:5]))
    b.close()
print('FAILS:',len(fails)); sys.exit(1 if fails else 0)
