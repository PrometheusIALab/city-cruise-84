/* node tests/browser.mjs. Node 22+ and local Chrome/Edge; no dependencies.
   Browser uses an isolated temporary profile; no user data or public server. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {setTimeout as sleep} from 'node:timers/promises';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const chrome=[process.env.CITY_CHROME,
 'C:/Program Files/Google/Chrome/Application/chrome.exe',
 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/lib/chromium/chromium','/usr/bin/google-chrome']
 .find(f=>f&&fs.existsSync(f));
if(!chrome)throw Error('Set CITY_CHROME to the Chrome/Edge executable');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'city-cruise-browser-'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.png':'image/png','.ttf':'font/ttf','.css':'text/css','.txt':'text/plain; charset=utf-8'};
const hits=[];
const server=createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'); hits.push(u.pathname);
 const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port+'/';
const flags=['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run',
 '--disable-background-networking','--disable-component-update','--disable-sync','--disable-gpu','about:blank'];
const proc=spawn(chrome,flags,{stdio:'ignore',windowsHide:true});
let socket;
async function wait(fn,label){
 for(let i=0;i<180;i++){
   const x=await fn();if(x)return x;
   await sleep(100);
 }
 throw Error('Timed out: '+label);
}
try{
 const portFile=path.join(profile,'DevToolsActivePort');
 const port=await wait(()=>fs.existsSync(portFile)&&fs.readFileSync(portFile,'utf8').split('\n')[0],'browser port');
 const pgs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
 socket=new WebSocket(pgs.find(p=>p.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 let id=0;const pending=new Map(), errors=[], outbound=new Set();
 socket.addEventListener('message',ev=>{
   const m=JSON.parse(ev.data);
   if(m.id&&pending.has(m.id)){
     const [ok,fail]=pending.get(m.id);pending.delete(m.id);m.error?fail(m.error):ok(m.result);return;
   }
   if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);
   if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push(m.params.args.map(a=>a.description||a.value));
   if(m.method==='Network.requestWillBeSent'&&!m.params.request.url.startsWith(base)&&!m.params.request.url.startsWith('data:'))outbound.add(m.params.request.url);
 });
 const call=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,[resolve,reject]);socket.send(JSON.stringify({id:key,method,params}));});
 const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result?.value;
 const state=()=>ev('typeof cityCruiseTest==="function" ? cityCruiseTest() : null');
 const untilCity=(name)=>wait(async()=>{const s=await state();return s?.city===name&&s;},'city '+name);
 const navigate=(q)=>call('Page.navigate',{url:base+q});
 const click=(sel)=>ev('document.querySelector('+JSON.stringify(sel)+').click()');
 const press=(type,key,code,vk)=>call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
 const drive=async ms=>{await press('keyDown','ArrowUp','ArrowUp',38);await sleep(ms);await press('keyUp','ArrowUp','ArrowUp',38);};
 const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const offline=flag=>call('Network.emulateNetworkConditions',{offline:flag,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await call('Page.enable');await call('Runtime.enable');await call('Network.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await navigate('?test=1');await untilCity(true);
 assert.match(await ev('document.title'),/Tucumán/);
 await click('#goFree');const a=await state();await drive(1500);
 const b=await state();assert(delta(a,b)>16,JSON.stringify({a,b}));assert(b.street);
 await sleep(850);
 await wait(()=>ev('!!navigator.serviceWorker.controller'),'offline cache');
 await offline(true);await call('Page.reload');
 await wait(async()=>{const s=await state();return s?.city&&!s.started&&s;},'offline reload');
 assert(delta(a,await state())>10);
 await click('#goTaxi');const t=await state();assert(t.taxi&&t.pick&&t.state==='wait');
 await offline(false);
 await navigate('?mapa=clasico&test=1');await untilCity(false);
 await click('#goFree');const oa=await state();await drive(950);assert(delta(oa,await state())>8);
 await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 await navigate('?test=1');await untilCity(true);
 await click('#goFree');const c=await state();
 const at=await ev('(()=>{const r=document.querySelector("#shifter").getBoundingClientRect();return {x:r.x+r.width*.25,y:r.y+r.height*40/140};})()');
 await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await sleep(1250);const d=await state();assert.equal(d.gear,'1');assert(delta(c,d)>12,JSON.stringify({c,d}));
 assert.equal(await ev('document.querySelector("#map-attribution").hidden'),false);
 const fps=await ev('new Promise(r=>{let n=0,s=performance.now();function f(t){if(++n>=75)r(Math.round(n*1000/(t-s)));else requestAnimationFrame(f);}requestAnimationFrame(f);})');
 if(process.env.CITY_SCREENSHOT){const img=await call('Page.captureScreenshot',{format:'png'});fs.writeFileSync(process.env.CITY_SCREENSHOT,Buffer.from(img.data,'base64'));}
 assert.deepEqual(errors,[]);assert.deepEqual([...outbound],[]);
 console.log(JSON.stringify({pcPx:Math.round(delta(a,b)),street:b.street,phonePx:Math.round(delta(c,d)),phoneGear:d.gear,
  mobileEmulationFPS:fps,offlineReload:true,taxiPickup:true,classic:true,externalRequests:outbound.size},null,2));
} finally {
 socket?.close();proc.kill();server.close();
 try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:250});}catch{}
}
