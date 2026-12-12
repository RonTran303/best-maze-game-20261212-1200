// Tiny WebAudio synth: no assets, no network. Bells, splashes, a low tide drone.
let ctx=null, master=null;
export function ensureAudio(){ if(ctx) { if(ctx.state==='suspended') ctx.resume(); return; }
  try{ ctx=new (window.AudioContext||window.webkitAudioContext)(); master=ctx.createGain(); master.gain.value=0.5; master.connect(ctx.destination); drone(); }catch{} }
function tone(f,dur=0.15,type='sine',vol=0.2,slide=0){ if(!ctx) return; const o=ctx.createOscillator(),g=ctx.createGain();
  o.type=type; o.frequency.value=f; if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),ctx.currentTime+dur);
  g.gain.setValueAtTime(vol,ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+dur);
  o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime+dur); }
function drone(){ const o=ctx.createOscillator(),g=ctx.createGain(),lfo=ctx.createOscillator(),lg=ctx.createGain();
  o.type='sine'; o.frequency.value=55; g.gain.value=0.035; lfo.frequency.value=0.08; lg.gain.value=0.02;
  lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(master); o.start(); lfo.start(); }
export const sfx={
  step:()=>tone(180+Math.random()*60,0.06,'triangle',0.05,-60),
  gem:()=>{ tone(880,0.12,'sine',0.16); setTimeout(()=>tone(1320,0.16,'sine',0.14),60); },
  key:()=>{ [523,659,784].forEach((f,i)=>setTimeout(()=>tone(f,0.22,'triangle',0.18),i*90)); },
  trap:()=>tone(140,0.3,'sawtooth',0.16,-80),
  portal:()=>tone(300,0.4,'sine',0.16,700),
  flare:()=>tone(1200,0.35,'sine',0.12,-700),
  hurt:()=>tone(220,0.35,'square',0.12,-120),
  gate:()=>{ [392,523,659,784,1046].forEach((f,i)=>setTimeout(()=>tone(f,0.5,'triangle',0.18),i*130)); },
  lose:()=>{ [330,262,196,131].forEach((f,i)=>setTimeout(()=>tone(f,0.5,'triangle',0.18),i*180)); },
};
