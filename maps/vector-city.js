/* Motor reutilizable de mapas vectoriales. PrometheusIALab. */
(function (root) {
  'use strict';
  const ROAD = { motorway:42, trunk:42, primary:42, secondary:38, tertiary:34,
    residential:30, unclassified:30, living_street:28, service:24 };
  const CELL = 80;
  const angle = (dx,dy) => Math.atan2(dx,-dy);
  const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
  const pointIn = (x,y,pts) => {
    let inside=false;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++){
      const [a,b]=pts[i], [c,d]=pts[j];
      if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    return inside;
  };
  function create(data) {
    if(!data || data.nodes.length<2) throw new Error('Mapa sin geometría');
    const [x0,y0,x1,y1]=data.bounds;
    const scale=Math.min(1.7,3400/Math.max(x1-x0,y1-y0)), pad=60;
    const width=Math.ceil((x1-x0)*scale+pad*2), height=Math.ceil((y1-y0)*scale+pad*2);
    const project=([x,y])=>[(x-x0)*scale+pad,(y-y0)*scale+pad];
    const nodes=data.nodes.map(project), parks=(data.parks||[]).map(p=>(p.points||p).map(project));
    const mask=data.boundary?.map(project);
    const blocks=(data.blocks||[]).map(face=>face.map(id=>nodes[id]));
    const allowed=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&(!mask || pointIn(x,y,mask));
    const edges=[], dirs=[], adj=nodes.map(()=>[]), tiles=new Map(), buildings=[], buildingTiles=new Map();
    const key=(x,y)=>y*1000+x;
    function insert(grid,x0,y0,x1,y1,item) {
      for(let y=Math.floor(y0/CELL);y<=Math.floor(y1/CELL);y++) for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++){
        const k=key(x,y); if(!grid.has(k))grid.set(k,[]); grid.get(k).push(item);
      }
    }
    function directed(e,u,v,sign) {
      const d={e,u,v,dx:sign*e.dx,dy:sign*e.dy,a:angle(sign*e.dx,sign*e.dy)};
      adj[u].push(d); dirs.push(d);
    }
    for(const r of data.roads) for(let i=1;i<r.nodes.length;i++){
      const u=r.nodes[i-1],v=r.nodes[i], [x,y]=nodes[u],[xx,yy]=nodes[v];
      const dx=xx-x,dy=yy-y,len=Math.hypot(dx,dy);
      if(len<0.01)continue;
      const half=(ROAD[r.kind.replace(/_link$/,'')]||26)/2;
      const e={u,v,x,y,xx,yy,len,dx:dx/len,dy:dy/len,half,name:r.name||'',kind:r.kind,oneway:r.oneway||0}; edges.push(e);
      if(e.oneway!==-1)directed(e,u,v,1);
      if(e.oneway!==1)directed(e,v,u,-1);
      const q=half+50; insert(tiles,Math.min(x,xx)-q,Math.min(y,yy)-q,Math.max(x,xx)+q,Math.max(y,yy)+q,e);
    }
    function nearest(x,y){
      let hit=null,dist2=Infinity, t0=0;
      for(const e of tiles.get(key(Math.floor(x/CELL),Math.floor(y/CELL)))||[]){
        const t=Math.max(0,Math.min(e.len,(x-e.x)*e.dx+(y-e.y)*e.dy));
        const dx=x-e.x-t*e.dx,dy=y-e.y-t*e.dy,q=dx*dx+dy*dy;
        // Compare distance to the paved edge, rather than just to the axis.
        if(!hit || Math.sqrt(q)-e.half < Math.sqrt(dist2)-hit.half){hit=e;dist2=q;t0=t;}
      }
      return hit&&{e:hit,d:Math.sqrt(dist2),t:t0};
    }
    const lane=(d,t,side=1,offset=d.e.oneway?0:Math.min(8,d.e.half*.46))=>{
      const [x,y]=nodes[d.u];
      return {x:x+d.dx*t-d.dy*side*offset,y:y+d.dy*t+d.dx*side*offset,a:d.a};
    };
    // Restrict persistent destinations to the main strongly connected component.
    const rev=nodes.map(()=>[]); for(const d of dirs)rev[d.v].push(d.u);
    function reachable(root,reverse){
      const visited=new Set([root]), stack=[root];
      while(stack.length){const u=stack.pop(); for(const v of reverse?rev[u]:adj[u].map(d=>d.v)) if(!visited.has(v)){visited.add(v);stack.push(v);}}
      return visited;
    }
    const plaza=parks.flatMap(p=>p.length&&[[p.reduce((s,v)=>s+v[0],0)/p.length,p.reduce((s,v)=>s+v[1],0)/p.length]]);
    const hub=data.parkNames?.indexOf('Plaza Independencia') ?? -1;
    const hint=data.spawn ? project(data.spawn) : (plaza[hub]||[width*.5,height*.5]);
    const ranked=dirs.filter(d=>d.e.name&&d.e.len>38&&adj[d.v].length)
      .sort((a,b)=>Math.hypot(a.e.x-hint[0],a.e.y-hint[1])-Math.hypot(b.e.x-hint[0],b.e.y-hint[1]));
    const core=(ranked.slice(0,20).map(d=>{const a=reachable(d.u,false), b=reachable(d.u,true);
      return {d,ids:new Set([...a].filter(id=>b.has(id)))};}).sort((a,b)=>b.ids.size-a.ids.size)[0]);
    const routes=dirs.filter(d=>core?.ids.has(d.u)&&core.ids.has(d.v));
    const usable=routes.filter(d=>d.e.len>45 && allowed(lane(d,d.e.len*.5).x,lane(d,d.e.len*.5).y));
    if(!usable.length)throw new Error('Mapa sin calles navegables');
    const spawnDir=ranked.find(d=>usable.includes(d)) || usable[0];
    const spawn=lane(spawnDir,spawnDir.e.len*.34);
    const street=(x,y)=>{const r=nearest(x,y);return r&&r.d<r.e.half+18?r.e.name:'';};
    const endSpots=usable.filter(d=>d.e.len>75);
    function isSolid(x,y){
      return (buildingTiles.get(key(Math.floor(x/CELL),Math.floor(y/CELL)))||[])
        .some(b=>x>=b.x&&y>=b.y&&x<=b.x+b.w&&y<=b.y+b.h);
    }
    const nearBorder=(x,y)=>mask && !pointIn(x,y,mask);
    function surface(x,y){
      if(x<0||y<0||x>=width||y>=height||isSolid(x,y))return 3;
      const r=nearest(x,y);
      // The boundary avenues remain driveable along both sides of their axes.
      if(r&&r.d<=r.e.half)return 0;
      if(nearBorder(x,y))return 3;
      if(r&&r.d<=r.e.half+8)return 1;
      // Block interiors stop the vehicle; only mapped parks are rendered as green.
      return 3;
    }
    function suggestedAngle(x,y,a){
      const n=nearest(x,y);
      if(!n||n.d>n.e.half)return a;
      const f=angle(n.e.dx,n.e.dy),b=wrap(f+Math.PI);
      const z=wrap(f-a),t=wrap(b-a); return a+(Math.abs(z)<Math.abs(t)?z:t);
    }
    let rng=19841212;
    const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
    const roofs=['#a35540','#b78352','#777589','#b9906a','#66838d','#7b865d','#94767c'];
    // Scenic blocks are procedural; the map geometry and names are not.
    for(let y=pad+8;y<height-pad-28;y+=43)for(let x=pad+8;x<width-pad-28;x+=43){
      const b={x:x+Math.floor(random()*6),y:y+Math.floor(random()*5),w:22+Math.floor(random()*14),h:19+Math.floor(random()*15),c:roofs[Math.floor(random()*roofs.length)]};
      const cx=b.x+b.w*.5,cy=b.y+b.h*.5,q=nearest(cx,cy),rad=Math.hypot(b.w,b.h)/2+7;
      if(!allowed(cx,cy)||(q&&q.d<q.e.half+rad)||parks.some(p=>pointIn(cx,cy,p)))continue;
      buildings.push(b); insert(buildingTiles,b.x,b.y,b.x+b.w,b.y+b.h,b);
    }
    function paint(g,palette){
      g.fillStyle='#282b37';g.fillRect(0,0,width,height);
      function poly(p){g.beginPath(); p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();}
      g.fillStyle='#aaa296'; if(mask){poly(mask);g.fill();}else g.fillRect(pad,pad,width-pad*2,height-pad*2);
      for(let i=0;i<blocks.length;i++){poly(blocks[i]);g.fillStyle=['#aa9e91','#b6a99a','#a9a398'][i%3];g.fill();}
      for(const p of parks){poly(p);g.fillStyle=palette.grass;g.fill();g.save();g.clip();
        const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);
        for(let y=Math.floor(Math.min(...ys)/13)*13;y<Math.max(...ys);y+=13)
          for(let x=Math.floor(Math.min(...xs)/16)*16;x<Math.max(...xs);x+=16){
            const dx=((x|0)^((y|0)*17))%7;
            g.fillStyle='#286a3b';g.fillRect(x+dx,y,7,6);
            g.fillStyle='#55994a';g.fillRect(x+dx+1,y-2,4,4);
          }
        g.restore();
      }
      for(const b of buildings){
        g.fillStyle='#7b7268';g.fillRect(b.x+4,b.y+4,b.w,b.h);
        g.fillStyle=b.c;g.fillRect(b.x,b.y,b.w,b.h);
        g.fillStyle='#ffffff26';g.fillRect(b.x,b.y,b.w,3);g.fillRect(b.x,b.y,2,b.h);
        g.fillStyle='#22203426';g.fillRect(b.x+3,b.y+b.h-4,b.w-3,4);
        g.fillRect(b.x+b.w-3,b.y+3,3,b.h-3);
      }
      g.lineJoin='round';g.lineCap='round';
      for(const [col,b] of [[palette.curb,8],[palette.side,6],[palette.road,0]])for(const e of edges){
        g.lineWidth=e.half*2+b*2;g.strokeStyle=col;g.beginPath();g.moveTo(e.x,e.y);g.lineTo(e.xx,e.yy);g.stroke();
      }
      g.lineCap='butt';g.lineWidth=1;g.setLineDash([7,8]);g.strokeStyle='#cbb775';
      for(const e of edges)if(!e.oneway&&e.len>40){
        g.beginPath();g.moveTo(e.x+e.dx*12,e.y+e.dy*12);g.lineTo(e.xx-e.dx*12,e.yy-e.dy*12);g.stroke();}
      g.setLineDash([]);
      for(const e of edges)if(e.oneway&&e.len>55){
        g.save();g.translate((e.x+e.xx)*.5,(e.y+e.yy)*.5);g.rotate(angle(e.dx*e.oneway,e.dy*e.oneway));
        g.fillStyle='#b4b6bf'; g.fillRect(-1,-4,2,9);g.fillRect(-2,-3,4,2);g.fillRect(-3,-1,6,1);g.restore();
      }
      g.font='bold 8px ui-monospace,monospace';g.textAlign='center';g.fillStyle='#e8e0cf';
      for(const [i,name] of (data.parkNames||[]).entries())if(name && plaza[i]){
        const [x,y]=plaza[i];g.fillText(name,x,y);
      }
      g.textAlign='left';
    }
    function curb(rand=Math.random){
      const choices=endSpots.length?endSpots:usable;
      const d=choices[Math.floor(rand()*choices.length)], t=d.e.len*(.35+rand()*.3);
      const s=lane(d,t,1,Math.max(4,d.e.half-8)), person=lane(d,t,1,d.e.half+4);
      return {rx:s.x,ry:s.y,px:person.x,py:person.y};
    }
    function trafficAt(i){
      const d=usable[(i*37+7)%usable.length];
      return {d,s:d.e.len*(.3+(i%4)*.1), ...lane(d,d.e.len*(.3+(i%4)*.1))};
    }
    function advance(c,dt,rand=Math.random){
      c.s+=c.base*dt;
      if(c.s>=c.d.e.len){
        const opts=adj[c.d.v].filter(v=>core.ids.has(v.v));
        const onward=opts.filter(d=>d.v!==c.d.u), list=onward.length?onward:opts;
        if(!list.length){Object.assign(c,trafficAt(Math.floor(rand()*usable.length)));return;}
        c.s-=c.d.e.len;c.d=list[Math.floor(rand()*list.length)];
      }
      const p=lane(c.d,c.s);
      const endpoint=Math.min(1,Math.min(c.s,c.d.e.len-c.s)/9);
      const mid=lane(c.d,c.s,1,0);
      c.x=mid.x+(p.x-mid.x)*endpoint;c.y=mid.y+(p.y-mid.y)*endpoint;c.a=p.a;
    }
    return {width,height,edges,dirs,nodes,parks,routes,spawn,surface,nearest,street,suggestedAngle,paint,curb,trafficAt,advance};
  }
  const api={create};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.VectorCity=api;
})(globalThis);
