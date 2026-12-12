import { W,H,VAULTS,TIPS } from './config.js';
import { generate,bfs,pathTo,rng } from './maze.js';
import { ensureAudio,sfx } from './audio.js';

const cv=document.getElementById('game'), ctx=cv.getContext('2d');
const params=new URLSearchParams(location.search);
const shot=params.get('shot');
let screen='title', vaultIdx=0, M=null, player=null, wardens=[], seen=null, trail=[];
let keysGot=0,gemsGot=0,steps=0,timeLeft=0,elapsed=0,flares=3,flareT=0,hurtT=0,msg='',msgT=0;
let totalScore=0,cleared=new Set(),particles=[],keysDown=new Set(),last=performance.now(),frame=0;
let gemsLeft=new Set(),trapsSet=new Set(),keysLeft=new Set(),portalMap=new Map(),showMap=true,shake=0;

function startVault(i){
  vaultIdx=i; const v=VAULTS[i]; M=generate(v);
  player={x:M.start[0],y:M.start[1],px:M.start[0],py:M.start[1],dir:1,moveCd:0};
  wardens=M.wardens.map(([x,y],k)=>({x,y,px:x,py:y,cd:0.6+k*0.35,speed:Math.max(0.34,0.52-i*0.012)}));
  seen=Array.from({length:M.rows},()=>Array(M.cols).fill(false)); trail=[];
  keysGot=0;gemsGot=0;steps=0;elapsed=0;timeLeft=v.water;flares=3;flareT=0;hurtT=0;particles=[];
  gemsLeft=new Set(M.gems.map(([x,y])=>x+','+y)); trapsSet=new Set(M.traps.map(([x,y])=>x+','+y));
  keysLeft=new Set(M.keys.map(([x,y])=>x+','+y)); portalMap=new Map();
  M.portals.forEach(([a,b])=>{ portalMap.set(a.join(','),b); portalMap.set(b.join(','),a); });
  reveal(4); screen='play'; say(`${v.name} — find ${v.keys} key${v.keys>1?'s':''}, then the gate. Water: ${v.water}s`);
}
function say(t){ msg=t; msgT=4; }
function reveal(r){ for(let y=0;y<M.rows;y++)for(let x=0;x<M.cols;x++)
  if(Math.hypot(x-player.x,y-player.y)<=r) seen[y][x]=true; }
function burst(x,y,color,n=16){ for(let i=0;i<n;i++){ const a=Math.random()*6.28,s=0.5+Math.random()*2;
  particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.7,color}); } }

function tryMove(dx,dy,dash){
  if(player.moveCd>0) return;
  const nx=player.x+dx, ny=player.y+dy;
  if(M.g[ny]?.[nx]!==0) return;
  player.x=nx; player.y=ny; if(dx) player.dir=dx; steps++; player.moveCd=dash?0.09:0.16;
  trail.push([nx,ny]); if(trail.length>400) trail.shift();
  reveal(flareT>0?7:4); sfx.step();
  const k=nx+','+ny;
  if(gemsLeft.has(k)){ gemsLeft.delete(k); gemsGot++; totalScore+=25; burst(nx,ny,'#7df9ff'); sfx.gem(); }
  if(keysLeft.has(k)){ keysLeft.delete(k); keysGot++; totalScore+=150; burst(nx,ny,'#ffd75e',26); sfx.key();
    say(keysGot>=VAULTS[vaultIdx].keys?'All keys! The gate is open — GO.':`Key ${keysGot}/${VAULTS[vaultIdx].keys}`); }
  if(trapsSet.has(k)&&!dash){ trapsSet.delete(k); timeLeft=Math.max(1,timeLeft-8); hurtT=0.6; shake=8; burst(nx,ny,'#ff6b6b'); sfx.trap(); say('Trap plate! −8s of air.'); }
  else if(trapsSet.has(k)&&dash){ trapsSet.delete(k); say('Dashed clean over a trap plate.'); }
  if(portalMap.has(k)){ const [tx,ty]=portalMap.get(k); burst(nx,ny,'#c39bff',22);
    player.x=tx; player.y=ty; player.px=tx; player.py=ty; reveal(4); sfx.portal(); say('Portal — the chart remembers both ends.'); }
  if(nx===M.gate[0]&&ny===M.gate[1]){
    if(keysGot>=VAULTS[vaultIdx].keys) winVault();
    else say(`The gate needs ${VAULTS[vaultIdx].keys-keysGot} more key(s).`);
  }
}
function winVault(){
  const bonus=Math.round(timeLeft)*5+gemsGot*25; totalScore+=500+bonus; cleared.add(vaultIdx);
  screen='win'; sfx.gate(); burst(player.x,player.y,'#ffe9a3',60);
}
function loseVault(why){ screen='lose'; sfx.lose(); say(why); }

function update(dt){
  frame++;
  particles=particles.filter(p=>(p.life-=dt)>0); particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;});
  if(msgT>0)msgT-=dt; if(shake>0)shake=Math.max(0,shake-dt*22);
  if(screen!=='play') return;
  elapsed+=dt; timeLeft-=dt; if(flareT>0)flareT-=dt; if(hurtT>0)hurtT-=dt;
  if(timeLeft<=0){ timeLeft=0; loseVault('The water closed over the lantern.'); return; }
  player.moveCd-=dt;
  const dash=keysDown.has('ShiftLeft')||keysDown.has('ShiftRight');
  let dx=0,dy=0;
  if(keysDown.has('KeyA')||keysDown.has('ArrowLeft'))dx=-1;
  else if(keysDown.has('KeyD')||keysDown.has('ArrowRight'))dx=1;
  else if(keysDown.has('KeyW')||keysDown.has('ArrowUp'))dy=-1;
  else if(keysDown.has('KeyS')||keysDown.has('ArrowDown'))dy=1;
  if(dx||dy) tryMove(dx,dy,dash);
  player.px+=(player.x-player.px)*Math.min(1,dt*14);
  player.py+=(player.y-player.py)*Math.min(1,dt*14);
  // Wardens pathfind (BFS) toward the player; a flare freezes them.
  for(const w of wardens){
    w.px+=(w.x-w.px)*Math.min(1,dt*8); w.py+=(w.y-w.py)*Math.min(1,dt*8);
    if(flareT>0) continue;
    w.cd-=dt;
    if(w.cd<=0){ w.cd=w.speed;
      const p=pathTo(M.g,M.cols,M.rows,w.x,w.y,player.x,player.y);
      if(p.length>1){ [w.x,w.y]=p[1]; } }
    if(w.x===player.x&&w.y===player.y&&hurtT<=0){
      timeLeft=Math.max(1,timeLeft-12); hurtT=1.2; shake=10; sfx.hurt(); burst(player.x,player.y,'#ff8fa3',24);
      say('A warden dragged you back! −12s. Flare (Space) freezes them.');
      w.x=M.wardens[wardens.indexOf(w)][0]; w.y=M.wardens[wardens.indexOf(w)][1]; w.px=w.x; w.py=w.y;
    }
  }
}

// ---------- drawing ----------
const cellSize=()=>Math.min(880/M.cols,560/M.rows);
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function text(t,x,y,size=20,color='#e8f6ff',align='left',bold=false){ ctx.fillStyle=color;
  ctx.font=`${bold?'700 ':''}${size}px Georgia,serif`; ctx.textAlign=align; ctx.fillText(t,x,y); }

function drawTitle(){
  const grad=ctx.createLinearGradient(0,0,0,H); grad.addColorStop(0,'#0a2e44'); grad.addColorStop(1,'#04121c');
  ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
  // decorative maze backdrop (seeded, same every load)
  const demo=generate(VAULTS[5]), cs=26, ox=W/2-demo.cols*cs/2, oy=96;
  for(let y=0;y<demo.rows;y++)for(let x=0;x<demo.cols;x++){ if(demo.g[y][x]===1){
    ctx.fillStyle=`hsla(200,70%,${18+((x*7+y*13)%10)}%,0.55)`; ctx.fillRect(ox+x*cs,oy+y*cs,cs-2,cs-2); } }
  ctx.fillStyle='rgba(4,18,28,0.72)'; ctx.fillRect(0,0,W,190);
  text('LUMEN DEEP',W/2,84,64,'#ffe9a3','center',true);
  text('12 flooded vaults · every corridor you map stays lit · every second, the water rises',W/2,122,21,'#bfe9ff','center');
  text('Find the keys. Chart the maze. Beat the water to the gate.',W/2,152,19,'#7df9ff','center');
  VAULTS.forEach((v,i)=>{ const cx=70+(i%4)*292, cy=212+Math.floor(i/4)*118;
    rr(cx,cy,272,102,12); ctx.fillStyle=cleared.has(i)?'rgba(24,90,60,0.92)':'rgba(10,46,68,0.94)'; ctx.fill();
    ctx.strokeStyle=`hsl(${v.hue},80%,60%)`; ctx.lineWidth=2; ctx.stroke();
    text(`${i+1}. ${v.name}${cleared.has(i)?'  ✓':''}`,cx+16,cy+32,20,'#fff','left',true);
    text(`${v.cols}×${v.rows} · ${v.guardians} warden${v.guardians>1?'s':''} · ${v.keys} keys · ${v.water}s`,cx+16,cy+58,16,'#bfe9ff');
    text(v.note,cx+16,cy+82,14,'#8fc7de'); });
  text('Click a vault — or press Enter for Vault 1',W/2,592,20,'#ffe9a3','center',true);
  text(TIPS[frame>>8%TIPS.length]||TIPS[0],W/2,626,17,'#9fd3e8','center');
  text(`Score ${totalScore} · Vaults cleared ${cleared.size}/12 · WASD swim · Shift dash · Space flare · M chart`,W/2,668,17,'#e8f6ff','center');
}
function drawPlay(){
  const v=VAULTS[vaultIdx], cs=cellSize(), ox=28+(880-M.cols*cs)/2, oy=104+(560-M.rows*cs)/2;
  ctx.fillStyle='#04121c'; ctx.fillRect(0,0,W,H);
  // HUD
  text(`VAULT ${vaultIdx+1}/12 — ${v.name.toUpperCase()}`,28,42,26,'#ffe9a3','left',true);
  text(`⏱ ${Math.ceil(timeLeft)}s`,470,42,26,timeLeft<20?'#ff8fa3':'#7df9ff','left',true);
  text(`👣 ${steps} steps`,620,42,22,'#e8f6ff');
  text(`🗝 ${keysGot}/${v.keys}`,790,42,22,'#ffd75e');
  text(`◆ ${gemsGot}/${v.gems}`,890,42,22,'#7df9ff');
  text(`✦ flares ${flares}`,990,42,22,'#c39bff');
  text(`SCORE ${totalScore}`,1252,42,22,'#fff','right',true);
  // water bar
  rr(28,56,880,16,8); ctx.fillStyle='#0d3247'; ctx.fill();
  const frac=Math.max(0,timeLeft/v.water); rr(28,56,880*frac,16,8);
  ctx.fillStyle=frac<0.2?'#ff6b6b':'#2fb9e8'; ctx.fill();
  text('WATER',36,69,11,'#04121c','left',true);
  ctx.save(); if(shake) ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  // maze cells: unseen = dark, seen floor = lit chart, walls = stone
  for(let y=0;y<M.rows;y++)for(let x=0;x<M.cols;x++){
    const px=ox+x*cs, py=oy+y*cs, d=Math.hypot(x-player.px,y-player.py);
    if(!seen[y][x]){ ctx.fillStyle='#02090f'; ctx.fillRect(px,py,cs,cs); continue; }
    const lit=Math.max(0.25,1-d/(flareT>0?9:6));
    if(M.g[y][x]===1){ ctx.fillStyle=`hsl(${v.hue},48%,${16+26*lit}%)`; ctx.fillRect(px,py,cs,cs);
      ctx.fillStyle=`hsla(${v.hue},80%,70%,${0.25*lit})`; ctx.fillRect(px,py,cs,Math.max(2,cs*0.14)); }
    else { ctx.fillStyle=`hsl(${v.hue},62%,${6+11*lit}%)`; ctx.fillRect(px,py,cs,cs); }
  }
  // breadcrumb trail on the chart
  ctx.fillStyle='rgba(125,249,255,0.28)';
  for(const [x,y] of trail) ctx.fillRect(ox+x*cs+cs*0.4,oy+y*cs+cs*0.4,cs*0.2,cs*0.2);
  const dot=(x,y,r,color)=>{ ctx.beginPath(); ctx.arc(ox+(x+0.5)*cs,oy+(y+0.5)*cs,r,0,6.29); ctx.fillStyle=color; ctx.fill(); };
  for(const k of gemsLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x]) dot(x,y,cs*0.16,'#7df9ff'); }
  for(const k of trapsSet){ const [x,y]=k.split(',').map(Number); if(seen[y][x]){ ctx.strokeStyle='#ff6b6b'; ctx.lineWidth=2;
    ctx.strokeRect(ox+x*cs+3,oy+y*cs+3,cs-6,cs-6); } }
  M.portals.forEach(([a,b],i)=>{ const c=['#c39bff','#ffb86b','#8dffb0','#ff8fd1','#8fd1ff'][i%5];
    for(const [x,y] of [a,b]) if(seen[y][x]){ ctx.beginPath(); ctx.arc(ox+(x+0.5)*cs,oy+(y+0.5)*cs,cs*0.34,0,6.29);
      ctx.strokeStyle=c; ctx.lineWidth=3; ctx.stroke(); } });
  for(const k of keysLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x]) text('🗝',ox+(x+0.5)*cs,oy+(y+0.72)*cs,cs*0.85,'#ffd75e','center'); }
  // gate
  const [gx,gy]=M.gate, open=keysGot>=v.keys;
  if(seen[gy][gx]){ rr(ox+gx*cs+2,oy+gy*cs+2,cs-4,cs-4,4); ctx.fillStyle=open?'#ffd75e':'#5b4a1f'; ctx.fill();
    text(open?'EXIT':'🔒',ox+(gx+0.5)*cs,oy+(gy+0.68)*cs,Math.max(11,cs*0.42),'#04121c','center',true); }
  // wardens
  for(const w of wardens){ if(!seen[w.y][w.x]) continue;
    dot(w.px,w.py,cs*0.36,flareT>0?'#9db8c8':'#ff5470');
    dot(w.px-0.12,w.py-0.08,cs*0.07,'#fff'); dot(w.px+0.12,w.py-0.08,cs*0.07,'#fff'); }
  // lantern glow + player
  const lx=ox+(player.px+0.5)*cs, ly=oy+(player.py+0.5)*cs;
  const glow=ctx.createRadialGradient(lx,ly,4,lx,ly,cs*(flareT>0?7:4.2));
  glow.addColorStop(0,'rgba(255,233,163,0.5)'); glow.addColorStop(1,'rgba(255,233,163,0)');
  ctx.fillStyle=glow; ctx.fillRect(lx-cs*7,ly-cs*7,cs*14,cs*14);
  dot(player.px,player.py,cs*0.34,hurtT>0?'#ff8fa3':'#ffe9a3');
  dot(player.px+player.dir*0.13,player.py-0.06,cs*0.08,'#04121c');
  for(const p of particles) dot(p.x,p.y,3,p.color);
  ctx.restore();
  drawChart(v);
  if(msgT>0){ rr(28,664,880,42,10); ctx.fillStyle='rgba(10,46,68,0.95)'; ctx.fill();
    ctx.strokeStyle='#2b7ba3'; ctx.stroke(); text(msg,468,691,19,'#e8f6ff','center'); }
}
function drawChart(v){
  const x0=936,y0=104; rr(x0,y0,316,560,14); ctx.fillStyle='#071c2b'; ctx.fill();
  ctx.strokeStyle='#1d5b78'; ctx.lineWidth=2; ctx.stroke();
  text('YOUR CHART',x0+158,y0+34,20,'#ffe9a3','center',true);
  text('fills as you swim — unseen stays dark',x0+158,y0+58,14,'#8fc7de','center');
  if(showMap){ const cs=Math.min(276/M.cols,300/M.rows), ox=x0+158-M.cols*cs/2, oy=y0+76;
    for(let y=0;y<M.rows;y++)for(let x=0;x<M.cols;x++){ if(!seen[y][x]) continue;
      ctx.fillStyle=M.g[y][x]===1?`hsl(${v.hue},50%,34%)`:`hsl(${v.hue},70%,16%)`;
      ctx.fillRect(ox+x*cs,oy+y*cs,Math.max(1,cs-0.5),Math.max(1,cs-0.5)); }
    const mark=(x,y,c,s=5)=>{ ctx.fillStyle=c; ctx.fillRect(ox+x*cs-s/2,oy+y*cs-s/2,s,s); };
    if(seen[M.gate[1]][M.gate[0]]) mark(M.gate[0],M.gate[1],'#ffd75e',8);
    for(const k of keysLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x]) mark(x,y,'#ffd75e',6); }
    for(const w of wardens) if(seen[w.y][w.x]) mark(w.x,w.y,'#ff5470',6);
    mark(player.x,player.y,'#ffffff',7);
    const seenCount=seen.flat().filter(Boolean).length, pct=Math.round(100*seenCount/(M.cols*M.rows));
    text(`charted ${pct}% of the vault`,x0+158,oy+M.rows*cs+30,17,'#7df9ff','center',true);
  } else text('chart hidden — press M',x0+158,y0+200,18,'#8fc7de','center');
  const ly=y0+452;
  text('🗝 key    ◆ gem    □ trap',x0+28,ly,17,'#e8f6ff');
  text('● warden  ◎ portal  EXIT gate',x0+28,ly+30,17,'#e8f6ff');
  text(`run ${elapsed.toFixed(1)}s · ${steps} steps`,x0+28,ly+66,17,'#bfe9ff');
  text(`vaults cleared ${cleared.size}/12`,x0+28,ly+94,17,'#bfe9ff');
}
function drawEnd(win){
  drawPlay(); ctx.fillStyle='rgba(2,10,16,0.78)'; ctx.fillRect(0,0,W,H);
  const v=VAULTS[vaultIdx];
  text(win?'THE GATE OPENS':'THE WATER WINS',W/2,240,58,win?'#ffe9a3':'#ff8fa3','center',true);
  text(win?`You escaped ${v.name} with ${Math.ceil(timeLeft)}s of air to spare.`:(msg||'The lantern went out.'),
    W/2,292,22,'#e8f6ff','center');
  text(`time ${elapsed.toFixed(1)}s · steps ${steps} · gems ${gemsGot}/${v.gems} · keys ${keysGot}/${v.keys}`,W/2,342,21,'#7df9ff','center');
  text(`score ${totalScore} · vaults cleared ${cleared.size}/12`,W/2,380,21,'#fff','center',true);
  text(win?(vaultIdx<11?'Enter — next vault · Esc — vault list':'Enter — vault list (you cleared the Deep!)')
          :'Enter — retry this vault · Esc — vault list',W/2,446,20,'#ffe9a3','center',true);
}
function draw(){
  if(screen==='title') drawTitle();
  else if(screen==='play'||screen==='paused'){ drawPlay();
    if(screen==='paused'){ ctx.fillStyle='rgba(2,10,16,0.7)'; ctx.fillRect(0,0,W,H);
      text('PAUSED — the water waits, this once',W/2,350,40,'#ffe9a3','center',true);
      text('P resume · R restart vault · Esc vault list',W/2,396,20,'#e8f6ff','center'); } }
  else drawEnd(screen==='win');
}
function loop(now){ const dt=Math.min(0.05,(now-last)/1000); last=now; update(dt); draw(); requestAnimationFrame(loop); }

// ---------- input ----------
addEventListener('keydown',e=>{ ensureAudio();
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keysDown.add(e.code);
  if(screen==='title'&&e.code==='Enter') startVault(0);
  else if(screen==='play'){
    if(e.code==='Space'&&flares>0){ flares--; flareT=3; reveal(8); sfx.flare(); say('Lantern flare! Wardens frozen, chart lit wide.'); }
    if(e.code==='KeyM') showMap=!showMap;
    if(e.code==='KeyP') screen='paused';
    if(e.code==='KeyR') startVault(vaultIdx);
    if(e.code==='Escape') screen='title';
  } else if(screen==='paused'){ if(e.code==='KeyP')screen='play'; if(e.code==='KeyR')startVault(vaultIdx); if(e.code==='Escape')screen='title'; }
  else if(screen==='win'&&e.code==='Enter'){ vaultIdx<11?startVault(vaultIdx+1):screen='title'; }
  else if(screen==='lose'&&e.code==='Enter') startVault(vaultIdx);
  if((screen==='win'||screen==='lose')&&e.code==='Escape') screen='title';
});
addEventListener('keyup',e=>keysDown.delete(e.code));
cv.addEventListener('click',e=>{ ensureAudio(); cv.focus(); if(screen!=='title') return;
  const r=cv.getBoundingClientRect(), mx=(e.clientX-r.left)*W/r.width, my=(e.clientY-r.top)*H/r.height;
  VAULTS.forEach((v,i)=>{ const cx=70+(i%4)*292, cy=212+Math.floor(i/4)*118;
    if(mx>=cx&&mx<=cx+272&&my>=cy&&my<=cy+102) startVault(i); }); });

// Screenshot staging (?shot=title|play|deep|win) — real game state, driven
// through the same code paths a player uses (auto-walk along BFS paths).
function autoWalk(targets,frac=1){ let budget=Math.floor(400*frac);
  for(const [tx,ty] of targets){ const p=pathTo(M.g,M.cols,M.rows,player.x,player.y,tx,ty);
    for(const [x,y] of p.slice(1)){ if(budget--<=0) return;
      player.moveCd=0; tryMove(x-player.x,y-player.y,false); if(screen!=='play') return; } } }
if(shot==='play'||shot==='deep'||shot==='win'){
  startVault(shot==='play'?2:shot==='deep'?8:0);
  const keyTargets=[...keysLeft].map(k=>k.split(',').map(Number));
  if(shot==='play'){ autoWalk(keyTargets.slice(0,1)); autoWalk(keyTargets.slice(1,2),0.55); elapsed=38.4; timeLeft=102; }
  if(shot==='deep'){ autoWalk(keyTargets); flareT=2.5; reveal(8); elapsed=64.2; timeLeft=46; }
  if(shot==='win'){ autoWalk([...keyTargets,[M.gate[0],M.gate[1]]]); elapsed=71.8; timeLeft=78; }
  player.px=player.x; player.py=player.y; wardens.forEach(w=>{w.px=w.x;w.py=w.y;});
  msgT=4;
}
window.__lumenDeep=()=>({screen,vault:vaultIdx,steps,keysGot,gemsGot,timeLeft:Math.round(timeLeft),
  player:[player?.x,player?.y],wardens:wardens.map(w=>[w.x,w.y]),score:totalScore,cleared:cleared.size,
  seenPct:M?Math.round(100*seen.flat().filter(Boolean).length/(M.cols*M.rows)):0});
requestAnimationFrame(loop);
