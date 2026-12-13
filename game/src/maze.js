// Procedural maze: recursive-backtracker + braid (loops) + farthest-point
// placement for keys/gate, so every vault is solvable and worth exploring.
export function rng(seed){ let a=seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

export function generate(vault){
  const { cols, rows } = vault, rand = rng(vault.seed);
  // grid[y][x] = 1 wall, 0 floor. Odd dimensions => cells on odd coords.
  const g = Array.from({length:rows},()=>Array(cols).fill(1));
  const stack=[[1,1]]; g[1][1]=0;
  const dirs=[[2,0],[-2,0],[0,2],[0,-2]];
  while(stack.length){
    const [x,y]=stack[stack.length-1];
    const opts=dirs.filter(([dx,dy])=>{ const nx=x+dx,ny=y+dy; return nx>0&&ny>0&&nx<cols-1&&ny<rows-1&&g[ny][nx]===1; });
    if(!opts.length){ stack.pop(); continue; }
    const [dx,dy]=opts[Math.floor(rand()*opts.length)];
    g[y+dy/2][x+dx/2]=0; g[y+dy][x+dx]=0; stack.push([x+dx,y+dy]);
  }
  // Braid: knock out ~14% of interior walls that join two floors => loops,
  // escape routes from wardens, and a chart that rewards detours.
  for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
    if(g[y][x]!==1) continue;
    const horiz=g[y][x-1]===0&&g[y][x+1]===0, vert=g[y-1][x]===0&&g[y+1][x]===0;
    if((horiz^vert)&&rand()<0.14) g[y][x]=0;
  }
  const floors=[]; for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) if(g[y][x]===0) floors.push([x,y]);
  const dist=bfs(g,cols,rows,1,1);
  const byFar=[...floors].sort((a,b)=>(dist[b[1]][b[0]]??0)-(dist[a[1]][a[0]]??0));
  const taken=new Set(['1,1']); const take=(list)=>{ for(const [x,y] of list){ const k=x+','+y; if(!taken.has(k)){ taken.add(k); return [x,y]; } } return [1,1]; };
  const gate=take(byFar);
  // Keys spread across distance bands so the route zig-zags the whole vault.
  const keys=[]; for(let i=0;i<vault.keys;i++){
    const band=byFar.slice(Math.floor(byFar.length*(0.15+0.25*i)), Math.floor(byFar.length*(0.4+0.25*i)));
    keys.push(take(band.length?band:byFar));
  }
  const shuffled=[...floors].sort(()=>rand()-0.5);
  const gems=Array.from({length:vault.gems},()=>take(shuffled));
  const traps=Array.from({length:vault.traps},()=>take(shuffled));
  const portals=[]; for(let i=0;i<vault.portals;i++) portals.push([take(shuffled),take(shuffled)]);
  const wardens=Array.from({length:vault.guardians},(_,i)=>take(byFar.slice(Math.floor(byFar.length*0.3)+i*7)));
  // v2: air vents (+time), current tiles (push in a fixed direction) and one
  // hidden relic per vault, all on real floor tiles away from the start.
  const vents=Array.from({length:vault.vents||0},()=>take(shuffled));
  const currents=Array.from({length:vault.currents||0},()=>{ const [x,y]=take(shuffled);
    const open=dirs.filter(([dx,dy])=>g[y+dy]?.[x+dx]===0);
    const [dx,dy]=open.length?open[Math.floor(rand()*open.length)]:[1,0];
    return { x, y, dx, dy }; });
  const relic=take(byFar.slice(Math.floor(byFar.length*0.55),Math.floor(byFar.length*0.85)));
  return { g, cols, rows, start:[1,1], gate, keys, gems, traps, portals, wardens, vents, currents, relic, dist };
}
export function bfs(g,cols,rows,sx,sy){
  const d=Array.from({length:rows},()=>Array(cols).fill(-1)); const q=[[sx,sy]]; d[sy][sx]=0;
  for(let i=0;i<q.length;i++){ const [x,y]=q[i];
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=x+dx,ny=y+dy;
      if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&g[ny][nx]===0&&d[ny][nx]<0){ d[ny][nx]=d[y][x]+1; q.push([nx,ny]); } } }
  return d;
}
export function pathTo(g,cols,rows,sx,sy,tx,ty){
  const d=bfs(g,cols,rows,tx,ty); if(d[sy]?.[sx]<0) return [];
  const path=[]; let x=sx,y=sy;
  while(!(x===tx&&y===ty)){ path.push([x,y]); let best=null,bd=d[y][x];
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const nx=x+dx,ny=y+dy;
      if(d[ny]?.[nx]>=0&&d[ny][nx]<bd){ bd=d[ny][nx]; best=[nx,ny]; } }
    if(!best) break; [x,y]=best; }
  path.push([tx,ty]); return path;
}
