import { W,H,VAULTS,TIPS,WARDEN_KINDS } from './config.js';
import { generate,pathTo } from './maze.js';
import { ensureAudio,sfx } from './audio.js';

// LUMEN DEEP v2 — camera-close flooded maze. Chart the vault while the
// waterline rises over it; currents push, air vents refill your clock,
// three warden kinds hunt three different ways, one relic hides per vault.
const cv=document.getElementById('game'), ctx=cv.getContext('2d');
const params=new URLSearchParams(location.search);
const shot=params.get('shot');
const TILE=46;
let screen='title', vaultIdx=0, M=null, player=null, wardens=[], seen=null, trail=[];
let keysGot=0,gemsGot=0,steps=0,timeLeft=0,elapsed=0,flares=3,flareT=0,hurtT=0,msg='',msgT=0;
let totalScore=0,cleared=new Set(),relicsGot=new Set(),particles=[],bubbles=[],keysDown=new Set();
let last=performance.now(),frame=0,shake=0,combo=0,comboT=0,chartMarks=new Set(),relicGot=false;
let gemsLeft=new Set(),trapsSet=new Set(),keysLeft=new Set(),ventsLeft=new Set(),portalMap=new Map(),currentMap=new Map(),showMap=true;
let camX=0,camY=0,currentCd=0,tutStep=0;

const hash=(x,y)=>{ let h=(x*374761393+y*668265263)^vaultIdx*974711; h=(h^(h>>13))*1274126177; return ((h^(h>>16))>>>0)/4294967295; };
function startVault(i){
  vaultIdx=i; const v=VAULTS[i]; M=generate(v);
  player={x:M.start[0],y:M.start[1],px:M.start[0],py:M.start[1],dir:1,face:[1,0],moveCd:0,swim:0};
  wardens=M.wardens.map(([x,y],k)=>({x,y,px:x,py:y,cd:0.6+k*0.35,kind:WARDEN_KINDS[k%3],
    speed:Math.max(0.32,0.5-i*0.012-(k%3===1?0.05:0)),phase:k*1.7,dir:1}));
  seen=Array.from({length:M.rows},()=>Array(M.cols).fill(false)); trail=[];
  keysGot=0;gemsGot=0;steps=0;elapsed=0;timeLeft=v.water;flares=3;flareT=0;hurtT=0;particles=[];bubbles=[];
  combo=0;comboT=0;chartMarks=new Set();relicGot=false;currentCd=0;tutStep=0;
  gemsLeft=new Set(M.gems.map(([x,y])=>x+','+y)); trapsSet=new Set(M.traps.map(([x,y])=>x+','+y));
  keysLeft=new Set(M.keys.map(([x,y])=>x+','+y)); ventsLeft=new Set((M.vents||[]).map(([x,y])=>x+','+y));
  portalMap=new Map(); M.portals.forEach(([a,b])=>{ portalMap.set(a.join(','),b); portalMap.set(b.join(','),a); });
  currentMap=new Map((M.currents||[]).map(c=>[c.x+','+c.y,c]));
  reveal(5); snapCam(); screen='play';
  say(`${v.name} — ${v.keys} key${v.keys>1?'s':''} open the gate. Air ${v.water}s. Find the ${v.relic}.`);
}
function say(t){ msg=t; msgT=4.5; }
function reveal(r){ for(let y=0;y<M.rows;y++)for(let x=0;x<M.cols;x++)
  if(Math.hypot(x-player.x,y-player.y)<=r) seen[y][x]=true; }
function burst(x,y,color,n=16){ for(let i=0;i<n;i++){ const a=Math.random()*6.28,s=0.6+Math.random()*2.2;
  particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-0.6,life:0.8,color,r:2+Math.random()*3}); } }
function snapCam(){ camX=player.px*TILE-W/2; camY=player.py*TILE-H/2; clampCam(); }
function clampCam(){ const mw=M.cols*TILE,mh=M.rows*TILE;
  camX=mw<=W?(mw-W)/2:Math.max(-430,Math.min(mw-W+430,camX));
  camY=mh<=H?(mh-H)/2:Math.max(-230,Math.min(mh-H+230,camY)); }
const chartPct=()=>Math.round(100*seen.flat().filter(Boolean).length/(M.cols*M.rows));

function tryMove(dx,dy,dash,forced=false){
  if(player.moveCd>0&&!forced) return false;
  const nx=player.x+dx, ny=player.y+dy;
  if(M.g[ny]?.[nx]!==0) return false;
  player.x=nx; player.y=ny; player.face=[dx,dy]; if(dx)player.dir=dx;
  steps++; player.moveCd=dash?0.085:0.15; player.swim+=1;
  trail.push([nx,ny]); if(trail.length>500)trail.shift();
  reveal(flareT>0?8:5); if(!forced)sfx.step();
  if(Math.random()<0.5)bubbles.push({x:nx+0.5,y:ny+0.4,r:2+Math.random()*3,vy:0.7+Math.random()});
  const k=nx+','+ny;
  if(gemsLeft.has(k)){ gemsLeft.delete(k); gemsGot++; combo=comboT>0?combo+1:1; comboT=4;
    const pts=25*combo; totalScore+=pts; burst(nx,ny,'#7df9ff',12); sfx.gem();
    if(combo>=3)say(`Gem combo ×${combo} — +${pts}`); }
  if(keysLeft.has(k)){ keysLeft.delete(k); keysGot++; totalScore+=150; burst(nx,ny,'#ffd75e',30); sfx.key();
    say(keysGot>=VAULTS[vaultIdx].keys?'All keys! The gate is open — GO!':`Key ${keysGot}/${VAULTS[vaultIdx].keys} — the gate still holds.`); }
  if(ventsLeft.has(k)){ ventsLeft.delete(k); timeLeft+=7; burst(nx,ny,'#bffcff',26); sfx.portal();
    say('Air vent! +7s of air.'); }
  if(M.relic&&nx===M.relic[0]&&ny===M.relic[1]&&!relicGot){ relicGot=true; relicsGot.add(vaultIdx);
    totalScore+=400; burst(nx,ny,'#ffe9a3',44); sfx.key(); say(`Relic found: ${VAULTS[vaultIdx].relic} (+400)`); }
  if(trapsSet.has(k)&&!dash){ trapsSet.delete(k); timeLeft=Math.max(1,timeLeft-8); hurtT=0.6; shake=9;
    burst(nx,ny,'#ff6b6b',20); sfx.trap(); say('Spike plate! −8s of air. Dash (Shift) crosses clean.'); }
  else if(trapsSet.has(k)&&dash){ trapsSet.delete(k); say('Dashed clean over the spikes.'); }
  if(portalMap.has(k)){ const [tx,ty]=portalMap.get(k); burst(nx,ny,'#c39bff',26);
    player.x=tx; player.y=ty; player.px=tx; player.py=ty; reveal(5); snapCam(); sfx.portal();
    say('Portal — the chart remembers both ends.'); }
  const pct=chartPct();
  for(const mark of [25,50,75,90]) if(pct>=mark&&!chartMarks.has(mark)){ chartMarks.add(mark);
    totalScore+=100; say(`Chart ${mark}% drawn — +100. The water is still rising.`); }
  if(player.x===M.gate[0]&&player.y===M.gate[1]){
    if(keysGot>=VAULTS[vaultIdx].keys) winVault();
    else say(`The gate needs ${VAULTS[vaultIdx].keys-keysGot} more key(s).`); }
  return true;
}
function winVault(){ const bonus=Math.round(timeLeft)*5+gemsGot*25+(relicGot?200:0);
  totalScore+=500+bonus; cleared.add(vaultIdx); screen='win'; sfx.gate();
  burst(player.x,player.y,'#ffe9a3',70); }
function loseVault(why){ screen='lose'; sfx.lose(); say(why); }

const TUT=['WASD / arrows swim. Your lantern draws the chart (right) as you go.',
  'Golden keys open the gate. Cyan gems chain into combos.',
  'Bubbling vents give +7s air. Arrow currents push you — ride or dash.',
  'Space = lantern flare: freezes wardens. Shift = dash over spikes.'];
function update(dt){
  frame++;
  particles=particles.filter(p=>(p.life-=dt)>0); particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=dt*1.2;});
  bubbles=bubbles.filter(b=>(b.y-=b.vy*dt)>-1);
  if(msgT>0)msgT-=dt; if(shake>0)shake=Math.max(0,shake-dt*24);
  if(screen!=='play')return;
  elapsed+=dt; timeLeft-=dt; if(flareT>0)flareT-=dt; if(hurtT>0)hurtT-=dt;
  if(comboT>0){ comboT-=dt; if(comboT<=0)combo=0; }
  if(timeLeft<=0){ timeLeft=0; loseVault('The waterline reached the top. The lantern went out.'); return; }
  if(vaultIdx===0&&tutStep<TUT.length&&elapsed>2+tutStep*6){ say(TUT[tutStep]); tutStep++; }
  player.moveCd-=dt;
  const dash=keysDown.has('ShiftLeft')||keysDown.has('ShiftRight');
  let dx=0,dy=0;
  if(keysDown.has('KeyA')||keysDown.has('ArrowLeft'))dx=-1;
  else if(keysDown.has('KeyD')||keysDown.has('ArrowRight'))dx=1;
  else if(keysDown.has('KeyW')||keysDown.has('ArrowUp'))dy=-1;
  else if(keysDown.has('KeyS')||keysDown.has('ArrowDown'))dy=1;
  if(dx||dy)tryMove(dx,dy,dash);
  // currents shove you along their arrows unless you dash against them
  currentCd-=dt;
  const cur=currentMap.get(player.x+','+player.y);
  if(cur&&currentCd<=0){ currentCd=0.45;
    if(tryMove(cur.dx,cur.dy,false,true)){ say('The current takes you…'); burst(player.x,player.y,'#8fd1ff',8); } }
  player.px+=(player.x-player.px)*Math.min(1,dt*13);
  player.py+=(player.y-player.py)*Math.min(1,dt*13);
  camX+=(player.px*TILE-W/2+40-camX)*Math.min(1,dt*5);
  camY+=(player.py*TILE-H/2-camY)*Math.min(1,dt*5); clampCam();
  if(frame%9===0)bubbles.push({x:player.px+Math.random()*14-7,y:player.py+7,r:1.5+Math.random()*3,vy:0.5+Math.random()*0.8});
  for(const w of wardens){
    w.px+=(w.x-w.px)*Math.min(1,dt*8); w.py+=(w.y-w.py)*Math.min(1,dt*8);
    if(flareT>0)continue;
    w.cd-=dt;
    if(w.cd<=0){ w.cd=w.speed;
      // eel: straight chase · shark: faster, cuts to where you face ·
      // octopus: guards the gate until you come close, then lunges.
      let tx=player.x,ty=player.y;
      if(w.kind==='shark'){ const ax=player.x+player.face[0]*3,ay=player.y+player.face[1]*3;
        if(M.g[ay]?.[ax]===0){ tx=ax; ty=ay; } }
      if(w.kind==='octopus'&&Math.hypot(w.x-player.x,w.y-player.y)>6){ tx=M.gate[0]; ty=M.gate[1]; }
      const p=pathTo(M.g,M.cols,M.rows,w.x,w.y,tx,ty);
      if(p.length>1){ w.dir=p[1][0]>w.x?1:p[1][0]<w.x?-1:w.dir; [w.x,w.y]=p[1]; } }
    if(w.x===player.x&&w.y===player.y&&hurtT<=0){
      timeLeft=Math.max(1,timeLeft-12); hurtT=1.2; shake=11; combo=0; sfx.hurt();
      burst(player.x,player.y,'#ff8fa3',28);
      say(`The ${w.kind} dragged you back! −12s. Flare (Space) freezes wardens.`);
      const home=M.wardens[wardens.indexOf(w)]; w.x=home[0]; w.y=home[1]; w.px=w.x; w.py=w.y; }
  }
}

// ---------- drawing helpers ----------
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function text(t,x,y,size=20,color='#e8f6ff',align='left',bold=false){ ctx.fillStyle=color;
  ctx.font=`${bold?'700 ':''}${size}px Georgia,serif`; ctx.textAlign=align; ctx.fillText(t,x,y); }
function circle(x,y,r,color){ ctx.beginPath(); ctx.arc(x,y,r,0,6.29); ctx.fillStyle=color; ctx.fill(); }
const SX=x=>(x+0.5)*TILE-camX, SY=y=>(y+0.5)*TILE-camY;

// prop that grows on a wall/floor tile, seeded per tile — each biome reads
// differently at a glance (kelp, coral crystal, brass, bone, gears…).
function drawProp(prop,x,y,lit){
  const h=hash(x,y), cx=SX(x), cy=SY(y), t=frame/28+h*6.28;
  ctx.save(); ctx.globalAlpha=0.35+0.65*lit;
  if(prop==='kelp'){ ctx.strokeStyle='#2fae6e'; ctx.lineWidth=4; ctx.lineCap='round';
    for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(cx+i*9,cy+20);
      ctx.quadraticCurveTo(cx+i*9+Math.sin(t+i)*7,cy,cx+i*9+Math.sin(t*1.3+i)*11,cy-20-h*8); ctx.stroke(); }
    circle(cx+Math.sin(t*1.3)*11,cy-22-h*8,4,'#7be495'); }
  else if(prop==='crystal'||prop==='glass'||prop==='lumen'){
    const c=prop==='glass'?'#ff9ad5':prop==='lumen'?'#aef3ff':'#c39bff';
    ctx.fillStyle=c; for(const [ox,hh] of [[-10,20],[0,30],[11,16]]){ ctx.beginPath();
      ctx.moveTo(cx+ox-6,cy+18); ctx.lineTo(cx+ox,cy+18-hh-h*8); ctx.lineTo(cx+ox+6,cy+18); ctx.fill(); }
    circle(cx,cy-14,3+Math.sin(t*2)*1,'#ffffff'); }
  else if(prop==='coin'||prop==='brass'||prop==='gear'){
    ctx.strokeStyle=prop==='gear'?'#d8a24a':'#ffd75e'; ctx.lineWidth=4;
    ctx.beginPath(); ctx.arc(cx,cy,11+h*5,0,6.29); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx,cy,4,0,6.29); ctx.stroke();
    if(prop==='gear')for(let i=0;i<6;i++){ const a=t*0.25+i*1.047;
      ctx.beginPath(); ctx.moveTo(cx+Math.cos(a)*13,cy+Math.sin(a)*13);
      ctx.lineTo(cx+Math.cos(a)*19,cy+Math.sin(a)*19); ctx.stroke(); } }
  else if(prop==='bone'){ ctx.strokeStyle='#e8e2d0'; ctx.lineWidth=5; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(cx-14,cy+14); ctx.quadraticCurveTo(cx,cy-16,cx+15,cy+12); ctx.stroke();
    circle(cx-14,cy+14,5,'#e8e2d0'); circle(cx+15,cy+12,5,'#e8e2d0'); }
  else if(prop==='shell'){ ctx.fillStyle='#ffb3c8'; ctx.beginPath();
    ctx.arc(cx,cy+8,15,Math.PI,0); ctx.fill(); ctx.strokeStyle='#e06a92'; ctx.lineWidth=2;
    for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.moveTo(cx,cy+8); ctx.lineTo(cx+i*7,cy-8); ctx.stroke(); }
    circle(cx,cy+2,4,'#fff2f6'); }
  else if(prop==='shelf'){ const cols=['#b5524a','#4a7ab5','#57a773','#c9a24a','#7a5aa8'];
    for(let i=0;i<4;i++){ ctx.fillStyle=cols[Math.floor(hash(x+i,y)*5)];
      ctx.fillRect(cx-16+i*8,cy-12+hash(x,y+i)*5,6,26); }
    ctx.fillStyle='#6b4a2c'; ctx.fillRect(cx-19,cy+14,38,4); }
  else { ctx.strokeStyle='#c96f4a'; ctx.lineWidth=5; ctx.lineCap='round'; // rust pipes
    ctx.beginPath(); ctx.moveTo(cx-18,cy+16); ctx.lineTo(cx-18,cy-6); ctx.lineTo(cx+14,cy-6); ctx.stroke();
    circle(cx+14,cy-6,6,'#8a4a30'); circle(cx-18,cy+16,5,'#8a4a30'); }
  ctx.restore();
}
function drawDiver(){
  const x=SX(player.px),y=SY(player.py),d=player.dir,sw=Math.sin(frame/7)*4;
  ctx.save(); ctx.translate(x,y); ctx.scale(d,1);
  // flippers + legs
  ctx.fillStyle='#f2b138';
  ctx.beginPath(); ctx.moveTo(-6,8); ctx.lineTo(-20,14+sw); ctx.lineTo(-8,17); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4,12); ctx.lineTo(-18,22-sw); ctx.lineTo(-5,20); ctx.fill();
  // suit body + air tank
  ctx.fillStyle=hurtT>0?'#c94a5e':'#1f7a8c'; rr(-13,-9,26,22,10); ctx.fill();
  ctx.fillStyle='#c8d6dd'; rr(-16,-13,9,20,4); ctx.fill();
  ctx.fillStyle='#8fa8b3'; ctx.fillRect(-16,-4,9,3);
  // brass helmet with glass porthole
  circle(7,-9,12,'#c9973f'); circle(7,-9,12,'rgba(0,0,0,0)');
  ctx.strokeStyle='#8a6420'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(7,-9,12,0,6.29); ctx.stroke();
  circle(10,-9,7,'#bfefff'); circle(8,-12,2.4,'#ffffff');
  circle(13,-7,1.8,'#12303c');
  // arm + lantern
  ctx.strokeStyle='#1f7a8c'; ctx.lineWidth=6; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(6,2); ctx.lineTo(17,9+sw*0.4); ctx.stroke();
  const ly=14+sw*0.4; ctx.fillStyle='#5b4a1f'; rr(14,ly-3,10,13,3); ctx.fill();
  circle(19,ly+3,4,'#ffe9a3');
  ctx.restore();
}
function drawWarden(w){
  const x=SX(w.px),y=SY(w.py),frozen=flareT>0,t=frame/9+w.phase;
  ctx.save(); ctx.translate(x,y); ctx.scale(w.dir,1);
  if(w.kind==='eel'){ ctx.strokeStyle=frozen?'#9db8c8':'#37c978'; ctx.lineWidth=10; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-26,Math.sin(t)*6);
    ctx.quadraticCurveTo(-8,Math.sin(t+1.6)*9,8,Math.sin(t+3)*5); ctx.stroke();
    circle(13,Math.sin(t+3)*5-2,8,frozen?'#b8ccd8':'#2fae6e');
    circle(16,Math.sin(t+3)*5-5,2.6,'#fff'); circle(17,Math.sin(t+3)*5-5,1.3,'#0a1c26');
    ctx.fillStyle='#eafff2'; for(let i=0;i<3;i++){ ctx.beginPath();
      ctx.moveTo(13+i*4,Math.sin(t+3)*5+3); ctx.lineTo(15+i*4,Math.sin(t+3)*5+8); ctx.lineTo(17+i*4,Math.sin(t+3)*5+3); ctx.fill(); } }
  else if(w.kind==='shark'){ ctx.fillStyle=frozen?'#9db8c8':'#5b7f99';
    ctx.beginPath(); ctx.ellipse(0,0,24,11,0,0,6.29); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-20,0); ctx.lineTo(-34,-13+Math.sin(t)*3); ctx.lineTo(-32,4); ctx.lineTo(-34,14-Math.sin(t)*3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2,-9); ctx.lineTo(5,-22); ctx.lineTo(11,-8); ctx.fill();
    ctx.fillStyle='#e8f2f7'; ctx.beginPath(); ctx.ellipse(7,5,15,6,0,0,Math.PI); ctx.fill();
    circle(15,-3,2.8,'#0a1c26');
    ctx.fillStyle='#fff'; for(let i=0;i<4;i++){ ctx.beginPath();
      ctx.moveTo(10+i*5,5); ctx.lineTo(12+i*5,11); ctx.lineTo(15+i*5,5); ctx.fill(); } }
  else { ctx.fillStyle=frozen?'#b8a8c8':'#a855c9';
    ctx.beginPath(); ctx.arc(0,-4,14,Math.PI,0); ctx.quadraticCurveTo(14,8,0,8); ctx.quadraticCurveTo(-14,8,-14,-4); ctx.fill();
    ctx.strokeStyle=frozen?'#b8a8c8':'#a855c9'; ctx.lineWidth=5; ctx.lineCap='round';
    for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.moveTo(i*6,7);
      ctx.quadraticCurveTo(i*8,16,i*8+Math.sin(t+i)*6,22); ctx.stroke(); }
    circle(-5,-6,3.4,'#fff'); circle(6,-6,3.4,'#fff');
    circle(-4,-6,1.7,'#1c0a26'); circle(7,-6,1.7,'#1c0a26'); }
  ctx.restore();
  text(w.kind,x,y-30,11,frozen?'#b8ccd8':'#ffb3c0','center',true);
}
function drawKey(x,y){ const cx=SX(x),cy=SY(y)+Math.sin(frame/11+x)*3;
  ctx.save(); ctx.shadowColor='#ffd75e'; ctx.shadowBlur=16;
  ctx.strokeStyle='#ffd75e'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.arc(cx-7,cy-4,7,0,6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx-2,cy+1); ctx.lineTo(cx+13,cy+13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx+8,cy+8); ctx.lineTo(cx+13,cy+4); ctx.moveTo(cx+12,cy+12); ctx.lineTo(cx+17,cy+8); ctx.stroke();
  ctx.restore(); }
function drawGem(x,y){ const cx=SX(x),cy=SY(y)+Math.sin(frame/13+x*2)*2.5;
  ctx.save(); ctx.shadowColor='#7df9ff'; ctx.shadowBlur=12; ctx.fillStyle='#54e0f0';
  ctx.beginPath(); ctx.moveTo(cx,cy-11); ctx.lineTo(cx+8,cy-2); ctx.lineTo(cx,cy+12); ctx.lineTo(cx-8,cy-2); ctx.fill();
  ctx.fillStyle='#d8fbff'; ctx.beginPath(); ctx.moveTo(cx,cy-11); ctx.lineTo(cx+8,cy-2); ctx.lineTo(cx-8,cy-2); ctx.fill();
  ctx.restore(); }

function drawPlay(){
  const v=VAULTS[vaultIdx];
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,`hsl(${v.hue},62%,15%)`); grad.addColorStop(1,`hsl(${v.hue},70%,6%)`);
  ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
  ctx.save(); if(shake)ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
  const x0=Math.max(0,Math.floor(camX/TILE)-1),x1=Math.min(M.cols-1,Math.ceil((camX+W)/TILE)+1);
  const y0=Math.max(0,Math.floor(camY/TILE)-1),y1=Math.min(M.rows-1,Math.ceil((camY+H)/TILE)+1);
  // floor: sand tiles + caustic light; unseen = faint chart silhouette
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const px=x*TILE-camX,py=y*TILE-camY,d=Math.hypot(x-player.px,y-player.py);
    const lit=seen[y][x]?Math.max(0.34,1-d/(flareT>0?11:7.5)):0.1;
    if(M.g[y][x]===0){
      ctx.fillStyle=`hsl(${v.hue},52%,${4+10*lit+((x+y)%2)*1.5}%)`; ctx.fillRect(px,py,TILE,TILE);
      ctx.strokeStyle=`hsla(${v.hue},80%,75%,${0.16*lit})`; ctx.lineWidth=1.5;
      ctx.beginPath(); ctx.arc(px+TILE/2,py+TILE/2,TILE*0.32,frame/40+h2(x,y),frame/40+h2(x,y)+2.2); ctx.stroke();
      if(seen[y][x]&&hash(x+40,y)>0.78)drawProp(v.prop,x,y,lit);
    } else {
      // stone wall block: body, lit top edge, dark base, seeded cracks
      ctx.fillStyle=`hsl(${v.hue},38%,${20+30*lit}%)`; rr(px+1,py+1,TILE-2,TILE-2,6); ctx.fill();
      ctx.strokeStyle=`rgba(2,12,20,${0.55*lit})`; ctx.lineWidth=2; rr(px+1,py+1,TILE-2,TILE-2,6); ctx.stroke();
      ctx.fillStyle=`hsla(${v.hue},85%,78%,${0.4*lit})`; rr(px+1,py+1,TILE-2,7,4); ctx.fill();
      ctx.fillStyle=`rgba(2,10,16,${0.35*lit})`; ctx.fillRect(px+2,py+TILE-8,TILE-4,6);
      if(hash(x,y+9)>0.55){ ctx.strokeStyle=`rgba(2,10,16,${0.4*lit})`; ctx.lineWidth=1.5;
        ctx.beginPath(); ctx.moveTo(px+8+hash(x,y)*24,py+10);
        ctx.lineTo(px+14+hash(y,x)*18,py+24); ctx.lineTo(px+8+hash(x+3,y)*22,py+38); ctx.stroke(); }
      if(seen[y][x]&&hash(x,y+80)>0.68)drawProp(v.prop,x,y,lit);
    }
  }
  function h2(x,y){ return hash(x*3,y*5)*6.28; }
  // glowing breadcrumb trail — the chart you are drawing, on the floor
  ctx.strokeStyle='rgba(125,249,255,0.5)'; ctx.lineWidth=5; ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.beginPath(); trail.forEach(([x,y],i)=>{ const px=SX(x),py=SY(y); i?ctx.lineTo(px,py):ctx.moveTo(px,py); }); ctx.stroke();
  // currents: animated chevrons
  for(const c of currentMap.values()){ if(!seen[c.y][c.x])continue;
    const cx=SX(c.x),cy=SY(c.y),a=Math.atan2(c.dy,c.dx);
    ctx.save(); ctx.translate(cx,cy); ctx.rotate(a);
    ctx.strokeStyle='#8fd1ff'; ctx.lineWidth=4; ctx.lineCap='round';
    for(let i=0;i<2;i++){ const ox=-10+i*14+((frame/6)%7);
      ctx.beginPath(); ctx.moveTo(ox-6,-9); ctx.lineTo(ox+4,0); ctx.lineTo(ox-6,9); ctx.stroke(); }
    ctx.restore(); }
  for(const k of ventsLeft){ const [x,y]=k.split(',').map(Number); if(!seen[y][x])continue;
    const cx=SX(x),cy=SY(y); ctx.fillStyle='#3d5a66'; rr(cx-14,cy+8,28,10,4); ctx.fill();
    for(let i=0;i<4;i++){ const ph=(frame/16+i*0.27)%1;
      circle(cx+Math.sin(ph*9+i)*7,cy+6-ph*34,2.5+ph*3.5,`rgba(191,252,255,${0.9-ph*0.6})`); }
    text('+7s',cx,cy-24,12,'#bffcff','center',true); }
  for(const k of trapsSet){ const [x,y]=k.split(',').map(Number); if(!seen[y][x])continue;
    const cx=SX(x),cy=SY(y); ctx.fillStyle='#4a2430'; rr(cx-17,cy+6,34,12,3); ctx.fill();
    ctx.fillStyle='#d8dde2'; for(let i=0;i<4;i++){ ctx.beginPath();
      ctx.moveTo(cx-15+i*9,cy+7); ctx.lineTo(cx-11+i*9,cy-8); ctx.lineTo(cx-7+i*9,cy+7); ctx.fill(); } }
  M.portals.forEach(([a,b],i)=>{ const c=['#c39bff','#ffb86b','#8dffb0','#ff8fd1','#8fd1ff'][i%5];
    for(const [x,y] of [a,b]){ if(!seen[y][x])continue; const cx=SX(x),cy=SY(y);
      ctx.save(); ctx.shadowColor=c; ctx.shadowBlur=14;
      for(let rI=0;rI<3;rI++){ ctx.strokeStyle=c; ctx.lineWidth=3.5;
        ctx.beginPath(); ctx.arc(cx,cy,16-rI*5,frame/14+rI*2,frame/14+rI*2+4.4); ctx.stroke(); }
      ctx.restore(); } });
  for(const k of gemsLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x])drawGem(x,y); }
  for(const k of keysLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x])drawKey(x,y); }
  if(M.relic&&!relicGot&&seen[M.relic[1]][M.relic[0]]){
    const cx=SX(M.relic[0]),cy=SY(M.relic[1])+Math.sin(frame/12)*3;
    ctx.save(); ctx.shadowColor='#ffe9a3'; ctx.shadowBlur=20;
    ctx.fillStyle='#8a6420'; rr(cx-15,cy-4,30,17,4); ctx.fill();
    ctx.fillStyle='#c9973f'; rr(cx-15,cy-12,30,11,5); ctx.fill();
    circle(cx,cy-1,4.5,'#ffe9a3'); ctx.restore();
    text('RELIC',cx,cy-22,11,'#ffe9a3','center',true); }
  // gate: stone arch, bars until every key, golden light when open
  const [gx,gy]=M.gate,open=keysGot>=v.keys;
  if(seen[gy][gx]){ const cx=SX(gx),cy=SY(gy);
    ctx.save(); if(open){ ctx.shadowColor='#ffd75e'; ctx.shadowBlur=26; }
    ctx.fillStyle=open?'#ffd75e':'#6b5a34'; rr(cx-20,cy-24,40,46,16); ctx.fill(); ctx.restore();
    ctx.fillStyle=open?'#fff3c4':'#2c2412'; rr(cx-13,cy-17,26,39,11); ctx.fill();
    if(!open){ ctx.strokeStyle='#c8b280'; ctx.lineWidth=3;
      for(let i=-1;i<=1;i++){ ctx.beginPath(); ctx.moveTo(cx+i*8,cy-15); ctx.lineTo(cx+i*8,cy+20); ctx.stroke(); } }
    text(open?'EXIT':'LOCKED',cx,cy-32,13,open?'#ffd75e':'#c8b280','center',true); }
  for(const w of wardens) if(seen[w.y][w.x])drawWarden(w);
  // lantern glow + light cone, then the diver
  const lx=SX(player.px),ly=SY(player.py);
  const glow=ctx.createRadialGradient(lx,ly,6,lx,ly,TILE*(flareT>0?8:5));
  glow.addColorStop(0,'rgba(255,233,163,0.42)'); glow.addColorStop(1,'rgba(255,233,163,0)');
  ctx.fillStyle=glow; ctx.fillRect(lx-TILE*8,ly-TILE*8,TILE*16,TILE*16);
  drawDiver();
  for(const p of particles)circle(SX(p.x),SY(p.y),p.r,p.color);
  for(const b of bubbles){ ctx.strokeStyle='rgba(191,252,255,0.55)'; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.arc(SX(b.x-0.5),SY(b.y-0.5),b.r,0,6.29); ctx.stroke(); }
  ctx.restore();
  // THE WATERLINE — your clock, rising over the whole screen
  const frac=Math.max(0,timeLeft/v.water), wy=H-(1-frac)*(H-70);
  ctx.fillStyle='rgba(24,130,190,0.20)'; ctx.beginPath(); ctx.moveTo(0,H); ctx.lineTo(0,wy);
  for(let x=0;x<=W;x+=24)ctx.lineTo(x,wy+Math.sin(x/46+frame/13)*5);
  ctx.lineTo(W,H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='rgba(150,225,255,0.75)'; ctx.lineWidth=2.5; ctx.beginPath();
  for(let x=0;x<=W;x+=24){ const yy=wy+Math.sin(x/46+frame/13)*5; x?ctx.lineTo(x,yy):ctx.moveTo(x,yy); } ctx.stroke();
  for(let i=0;i<26;i++){ const fx=(hash(i,7)*W+frame*0.4)%W;
    circle(fx,wy+Math.sin(fx/46+frame/13)*5-2,2.2,'rgba(230,250,255,0.8)'); }
  if(frac<0.25)text('⚠ WATERLINE RISING — FIND AIR OR THE GATE',W/2,wy-14,17,'#ffb3c0','center',true);
  drawHUD(v,frac); drawChart(v);
  if(msgT>0){ rr(24,H-58,760,42,11); ctx.fillStyle='rgba(6,32,48,0.94)'; ctx.fill();
    ctx.strokeStyle='#2b7ba3'; ctx.lineWidth=1.5; ctx.stroke();
    text(msg,404,H-31,18,'#e8f6ff','center'); }
}
function drawHUD(v,frac){
  ctx.fillStyle='rgba(4,20,32,0.88)'; ctx.fillRect(0,0,W,64);
  ctx.fillStyle='#2b7ba3'; ctx.fillRect(0,64,W,2);
  text(`VAULT ${vaultIdx+1}/12 · ${v.name.toUpperCase()}`,22,30,23,'#ffe9a3','left',true);
  text(`chart ${chartPct()}% · relic ${relicGot?'✓':'?' }`,22,54,15,'#8fc7de');
  const items=[[440,`⏱ ${Math.ceil(timeLeft)}s air`,timeLeft<20?'#ff8fa3':'#7df9ff'],
    [580,`🗝 ${keysGot}/${v.keys}`,'#ffd75e'],[665,`◆ ${gemsGot}/${v.gems}${combo>1?' ×'+combo:''}`,'#7df9ff'],
    [790,`✦ flares ${flares}`,'#c39bff'],[905,`👣 ${steps}`,'#e8f6ff']];
  for(const [x,t,c] of items)text(t,x,38,21,c,'left',true);
  text(`SCORE ${totalScore}`,1256,38,22,'#fff','right',true);
  rr(440,46,465,9,5); ctx.fillStyle='#0d3247'; ctx.fill();
  rr(440,46,465*frac,9,5); ctx.fillStyle=frac<0.2?'#ff6b6b':'#2fb9e8'; ctx.fill();
}
function drawChart(v){
  const x0=968,y0=80,w=288;
  rr(x0,y0,w,470,14); ctx.fillStyle='rgba(5,26,40,0.92)'; ctx.fill();
  ctx.strokeStyle='#2b7ba3'; ctx.lineWidth=2; ctx.stroke();
  text('YOUR CHART',x0+w/2,y0+30,19,'#ffe9a3','center',true);
  text('drawn by your lantern — dark = unswum',x0+w/2,y0+52,13,'#8fc7de','center');
  if(showMap){ const cs=Math.min(248/M.cols,252/M.rows),ox=x0+w/2-M.cols*cs/2,oy=y0+64;
    for(let y=0;y<M.rows;y++)for(let x=0;x<M.cols;x++){ if(!seen[y][x])continue;
      ctx.fillStyle=M.g[y][x]===1?`hsl(${v.hue},55%,42%)`:`hsl(${v.hue},75%,20%)`;
      ctx.fillRect(ox+x*cs,oy+y*cs,Math.max(1,cs-0.4),Math.max(1,cs-0.4)); }
    const mark=(x,y,c,s=6)=>{ ctx.fillStyle=c; ctx.fillRect(ox+(x+0.5)*cs-s/2,oy+(y+0.5)*cs-s/2,s,s); };
    if(seen[M.gate[1]][M.gate[0]])mark(M.gate[0],M.gate[1],'#ffd75e',9);
    for(const k of keysLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x])mark(x,y,'#ffd75e',7); }
    for(const k of ventsLeft){ const [x,y]=k.split(',').map(Number); if(seen[y][x])mark(x,y,'#bffcff',6); }
    for(const w of wardens)if(seen[w.y][w.x])mark(w.x,w.y,'#ff5470',7);
    mark(player.x,player.y,'#ffffff',8);
    text(`charted ${chartPct()}% · ${cleared.size}/12 vaults · ${relicsGot.size}/12 relics`,
      x0+w/2,oy+M.rows*cs+26,15,'#7df9ff','center',true);
  } else text('chart hidden — press M',x0+w/2,y0+200,17,'#8fc7de','center');
  const ly=y0+372;
  text('🗝 key   ◆ gem   ◎ portal',x0+24,ly,16,'#e8f6ff');
  text('eel chases · shark cuts you off',x0+24,ly+26,15,'#ffb3c0');
  text('octopus guards the gate',x0+24,ly+50,15,'#e0b3ff');
  text('WASD swim · Shift dash · Space flare',x0+24,ly+78,14,'#8fc7de');
}

function drawTitle(){
  const grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,'#0d3d5c'); grad.addColorStop(0.55,'#072a42'); grad.addColorStop(1,'#03141f');
  ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
  // god rays + distant maze silhouette
  ctx.fillStyle='rgba(160,225,255,0.06)';
  for(let i=0;i<5;i++){ ctx.beginPath(); ctx.moveTo(180+i*230,0); ctx.lineTo(320+i*230,0);
    ctx.lineTo(180+i*230,H); ctx.lineTo(40+i*230,H); ctx.fill(); }
  const demo=generate(VAULTS[5]),cs=24,ox=W/2-demo.cols*cs/2,oy=118;
  for(let y=0;y<demo.rows;y++)for(let x=0;x<demo.cols;x++)if(demo.g[y][x]===1){
    ctx.fillStyle=`hsla(200,70%,${20+((x*7+y*13)%12)}%,0.4)`;
    rr(ox+x*cs,oy+y*cs,cs-3,cs-3,4); ctx.fill(); }
  // lighthouse on its rock, beam sweeping the vaults
  ctx.fillStyle='#12242f'; ctx.beginPath(); ctx.moveTo(38,318); ctx.lineTo(96,238);
  ctx.lineTo(158,318); ctx.fill();
  for(let i=0;i<4;i++){ ctx.fillStyle=i%2?'#e8e2d0':'#c94a4a';
    ctx.fillRect(84-i*2,150+i*24,28+i*4,24); }
  ctx.fillStyle='#22343f'; ctx.fillRect(80,132,36,18);
  const beamA=Math.sin(frame/90)*0.35;
  const bg=ctx.createLinearGradient(98,140,760,140+beamA*520);
  bg.addColorStop(0,'rgba(255,233,163,0.5)'); bg.addColorStop(1,'rgba(255,233,163,0)');
  ctx.fillStyle=bg; ctx.beginPath(); ctx.moveTo(98,132);
  ctx.lineTo(780,86+beamA*520); ctx.lineTo(780,196+beamA*520); ctx.lineTo(98,150); ctx.fill();
  circle(98,141,9,'#ffe9a3');
  // waves
  ctx.strokeStyle='rgba(150,225,255,0.5)'; ctx.lineWidth=2.5;
  for(let rI=0;rI<3;rI++){ ctx.beginPath();
    for(let x=0;x<=W;x+=20){ const yy=322+rI*13+Math.sin(x/52+frame/16+rI)*4;
      x?ctx.lineTo(x,yy):ctx.moveTo(x,yy); } ctx.stroke(); }
  text('LUMEN DEEP',W/2+70,92,72,'#ffe9a3','center',true);
  text('12 flooded vaults · chart the maze while the waterline rises over it',W/2+70,128,22,'#bfe9ff','center');
  text('3 warden kinds · currents · air vents · portals · 12 hidden relics',W/2+70,156,18,'#7df9ff','center');
  // how-to strip: the whole game in four pictures
  const how=[['🗝','GET THE KEYS','they unbar the EXIT gate'],['◎','DRAW THE CHART','your lantern maps as you swim'],
    ['🫧','BREATHE + RIDE','vents +7s · currents push you'],['🦈','DODGE WARDENS','eel · shark · octopus — flare freezes']];
  how.forEach(([icon,t1,t2],i)=>{ const cx=52+i*302;
    rr(cx,372,282,74,12); ctx.fillStyle='rgba(8,42,62,0.94)'; ctx.fill();
    ctx.strokeStyle='#2b7ba3'; ctx.lineWidth=1.5; ctx.stroke();
    text(icon,cx+34,420,30,'#fff','center');
    text(t1,cx+64,404,17,'#ffe9a3','left',true); text(t2,cx+64,428,14,'#9fd3e8'); });
  VAULTS.forEach((v,i)=>{ const cx=52+(i%4)*302,cy=462+Math.floor(i/4)*62;
    rr(cx,cy,282,52,10); ctx.fillStyle=cleared.has(i)?'rgba(20,84,54,0.94)':'rgba(8,38,58,0.94)'; ctx.fill();
    ctx.strokeStyle=`hsl(${v.hue},80%,60%)`; ctx.lineWidth=1.8; ctx.stroke();
    text(`${i+1}. ${v.name}${cleared.has(i)?' ✓':''}${relicsGot.has(i)?' ✦':''}`,cx+14,cy+23,16,'#fff','left',true);
    text(`${v.cols}×${v.rows} · ${v.guardians} wardens · ${v.keys} keys · ${v.water}s air`,cx+14,cy+42,13,'#9fd3e8'); });
  text('Click a vault — or press Enter for Vault 1',W/2,678,20,'#ffe9a3','center',true);
  text(`Score ${totalScore} · vaults ${cleared.size}/12 · relics ${relicsGot.size}/12 · WASD swim · Shift dash · Space flare · M chart`,
    W/2,704,16,'#bfe9ff','center');
}
function drawEnd(win){
  drawPlay(); ctx.fillStyle='rgba(2,12,20,0.62)'; ctx.fillRect(0,0,W,H);
  const v=VAULTS[vaultIdx];
  rr(340,150,600,400,20); ctx.fillStyle='rgba(6,36,54,0.97)'; ctx.fill();
  ctx.strokeStyle=win?'#ffd75e':'#ff8fa3'; ctx.lineWidth=3; ctx.stroke();
  text(win?'THE GATE OPENS':'THE WATER WINS',W/2,228,50,win?'#ffe9a3':'#ff8fa3','center',true);
  if(win){ const stars=1+(timeLeft>v.water*0.3?1:0)+(relicGot?1:0);
    text('★★★'.slice(0,stars)+'☆☆☆'.slice(0,3-stars),W/2,272,36,'#ffd75e','center',true); }
  text(win?`You escaped ${v.name} with ${Math.ceil(timeLeft)}s of air to spare.`:(msg||'The lantern went out.'),
    W/2,312,20,'#e8f6ff','center');
  text(`time ${elapsed.toFixed(1)}s · steps ${steps} · gems ${gemsGot}/${v.gems} · keys ${keysGot}/${v.keys}`,W/2,352,20,'#7df9ff','center');
  text(`chart ${chartPct()}% · relic ${relicGot?v.relic+' ✓':'left behind'}`,W/2,384,19,'#ffe9a3','center');
  text(`score ${totalScore} · vaults cleared ${cleared.size}/12 · relics ${relicsGot.size}/12`,W/2,420,20,'#fff','center',true);
  text(win?(vaultIdx<11?'Enter — next vault · Esc — vault list':'Enter — vault list (you cleared the Deep!)')
          :'Enter — retry this vault · Esc — vault list',W/2,478,20,'#ffe9a3','center',true);
}
function draw(){
  if(screen==='title')drawTitle();
  else if(screen==='play'||screen==='paused'){ drawPlay();
    if(screen==='paused'){ ctx.fillStyle='rgba(2,12,20,0.68)'; ctx.fillRect(0,0,W,H);
      text('PAUSED — the water waits, this once',W/2,350,40,'#ffe9a3','center',true);
      text('P resume · R restart vault · Esc vault list',W/2,396,20,'#e8f6ff','center'); } }
  else drawEnd(screen==='win');
}
function loop(now){ const dt=Math.min(0.05,(now-last)/1000); last=now; update(dt); draw(); requestAnimationFrame(loop); }

// ---------- input ----------
addEventListener('keydown',e=>{ ensureAudio();
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  keysDown.add(e.code);
  if(screen==='title'&&e.code==='Enter')startVault(0);
  else if(screen==='play'){
    if(e.code==='Space'&&flares>0){ flares--; flareT=3; reveal(9); sfx.flare();
      say('Lantern flare! Wardens frozen, chart lit wide.'); }
    if(e.code==='KeyM')showMap=!showMap;
    if(e.code==='KeyP')screen='paused';
    if(e.code==='KeyR')startVault(vaultIdx);
    if(e.code==='Escape')screen='title';
  } else if(screen==='paused'){ if(e.code==='KeyP')screen='play';
    if(e.code==='KeyR')startVault(vaultIdx); if(e.code==='Escape')screen='title'; }
  else if(screen==='win'&&e.code==='Enter'){ vaultIdx<11?startVault(vaultIdx+1):screen='title'; }
  else if(screen==='lose'&&e.code==='Enter')startVault(vaultIdx);
  if((screen==='win'||screen==='lose')&&e.code==='Escape')screen='title';
});
addEventListener('keyup',e=>keysDown.delete(e.code));
cv.addEventListener('click',e=>{ ensureAudio(); cv.focus(); if(screen!=='title')return;
  const r=cv.getBoundingClientRect(),mx=(e.clientX-r.left)*W/r.width,my=(e.clientY-r.top)*H/r.height;
  VAULTS.forEach((v,i)=>{ const cx=52+(i%4)*302,cy=462+Math.floor(i/4)*62;
    if(mx>=cx&&mx<=cx+282&&my>=cy&&my<=cy+52)startVault(i); }); });

// Screenshot staging (?shot=play|deep|win) — real state, auto-walked along
// BFS paths through the same tryMove a player uses; wardens are then placed
// on nearby floor tiles so the chase reads in a still frame.
function autoWalk(targets,frac=1){ let budget=Math.floor(500*frac);
  for(const [tx,ty] of targets){ const p=pathTo(M.g,M.cols,M.rows,player.x,player.y,tx,ty);
    for(const [x,y] of p.slice(1)){ if(budget--<=0)return;
      player.moveCd=0; tryMove(x-player.x,y-player.y,false); if(screen!=='play')return; } } }
function stageWardensNear(){ wardens.forEach((w,i)=>{
    outer: for(let r=3+i;r<9;r++)for(let y=player.y-r;y<=player.y+r;y++)for(let x=player.x-r;x<=player.x+r;x++)
      if(M.g[y]?.[x]===0&&Math.abs(x-player.x)+Math.abs(y-player.y)===r&&seen[y][x]){
        w.x=x;w.y=y;w.px=x;w.py=y;w.dir=player.x>=x?1:-1; break outer; } }); }
if(shot==='play'||shot==='deep'||shot==='win'){
  startVault(shot==='play'?2:shot==='deep'?8:0);
  const keyTargets=[...keysLeft].map(k=>k.split(',').map(Number));
  if(shot==='play'){ autoWalk(keyTargets.slice(0,1)); autoWalk(keyTargets.slice(1,2),0.5);
    elapsed=44; timeLeft=74; flareT=2.6; reveal(9); stageWardensNear();
    say('Flare lit — eel and shark frozen. Both keys got: the gate is open!'); }
  if(shot==='deep'){ autoWalk(keyTargets); autoWalk([[M.gate[0],M.gate[1]]],0.07);
    elapsed=72; timeLeft=31; flareT=2.6; reveal(9); stageWardensNear();
    say('All keys! Waterline high — ride the current to the gate.'); }
  if(shot==='win'){ autoWalk([...keyTargets,[M.gate[0],M.gate[1]]]); elapsed=58.4; timeLeft=92; }
  player.px=player.x; player.py=player.y; snapCam(); msgT=4.5;
}
window.__lumenDeep=()=>({screen,vault:vaultIdx,steps,keysGot,gemsGot,timeLeft:Math.round(timeLeft),
  player:[player?.x,player?.y],wardens:wardens.map(w=>[w.x,w.y,w.kind]),score:totalScore,
  cleared:cleared.size,relic:relicGot,combo,
  seenPct:M?chartPct():0});
requestAnimationFrame(loop);
