/* node --test tests/vector.test.js */
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const {create}=require('../maps/vector-city.js');
const nodes=Array.from({length:25},(_,i)=>[100+(i%5)*150,100+Math.floor(i/5)*150]);
const roads=Array.from({length:10},(_,i)=>({
  name:'Calle de prueba '+i,kind:i%2?'primary':'residential',oneway:i===2?1:i===6?-1:0,
  nodes:i<5?Array.from({length:5},(_,j)=>i*5+j):Array.from({length:5},(_,j)=>i-5+j*5)
}));
test('calles, colisiones, cruce y asas para la física',()=>{
  const m=create({bounds:[0,0,800,800],nodes,roads,parks:[]});
  assert(m.street(m.spawn.x,m.spawn.y));
  assert.equal(m.surface(m.spawn.x,m.spawn.y),0);
  assert.equal(m.surface(-1,0),3);
  const [x,y]=m.nodes[12]; assert.equal(m.surface(x,y),0);
  for(const a of [0,Math.PI/4,Math.PI/2]){
    for(const [px,py] of [[-4,-7],[4,-7],[-4,7],[4,7],[0,8],[0,-8]])
      assert.notEqual(m.surface(x+px*Math.cos(a)-py*Math.sin(a),y+px*Math.sin(a)+py*Math.cos(a)),3);
  }
  const [u,v]=m.nodes[0];assert.equal(m.surface(u+100,v+100),3);
  assert(m.dirs.some(d=>d.e===m.edges.find(e=>e.oneway===1)&&d.u===d.e.u));
  assert(!m.dirs.some(d=>d.e.oneway===1&&d.u===d.e.v || d.e.oneway===-1&&d.u===d.e.u));
});
test('tráfico queda sobre la calzada y destinos de taxi son alcanzables',()=>{
  const m=create({bounds:[0,0,800,800],nodes,roads,parks:[]});
  let seed=.13; const rnd=()=>{seed=(seed*19.313+0.315)%1;return seed;};
  for(let i=0;i<20;i++){
    const t={...m.trafficAt(i),base:34};
    for(let j=0;j<1800;j++){
      m.advance(t,.05,rnd);assert.notEqual(m.surface(t.x,t.y),3);
    }
    const s=m.curb(rnd);assert.equal(m.surface(s.rx,s.ry),0);
  }
});
test('si está incluido el recorte OSM, arranca y mantiene una red conectada',{skip:!fs.existsSync('maps/tucuman-data.js')},()=>{
  const {window}=vm.runInNewContext(fs.readFileSync('maps/tucuman-data.js','utf8')+';({window})',{window:{}});
  const d=window.TUCUMAN_MAP,m=create(d);
  assert(d.roads.length>=100);assert(d.parks.length>0);assert(m.routes.length>=100);
  assert.equal(m.surface(m.spawn.x,m.spawn.y),0);
  for(let i=0;i<100;i++){
    const q=m.curb(()=>i/101); assert.equal(m.surface(q.rx,q.ry),0);
  }
  for(let i=0;i<30;i++){
    const t={...m.trafficAt(i),base:40};
    for(let j=0;j<1800;j++){m.advance(t,.05,()=>.42);assert.notEqual(m.surface(t.x,t.y),3);}
  }
  console.log(JSON.stringify({stats:d.stats,usableDirections:m.routes.length,width:m.width,height:m.height,spawn:m.street(m.spawn.x,m.spawn.y)}));
});
