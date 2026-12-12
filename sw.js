/* Caché aislada por ámbito. No tocar otras aplicaciones de este origen. */
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'city-cruise-tucuman::' + SCOPE.pathname + '::';
const CACHE = PREFIX + 'v9';
const PATHS = ['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png',
  './maps/vector-city.js','./maps/tucuman-data.js','./maps/font.css','./maps/font.ttf','./maps/OFL-PressStart2P.txt',
  './maps/tucuman.json','./maps/casa-gobierno.png', './maps/catedral.png', './maps/san-francisco.png', './maps/casa-historica.png', './maps/teatro-san-martin.png', './maps/plaza-independencia.png', './maps/estatua.png', './maps/colectivo.png', './maps/portada.jpg','./maps/ODbL.txt','./maps/ODbL-1.0.txt'].map(p=>new URL(p,SCOPE).href);
const ASSETS = new Set(PATHS);
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS.map(p=>new Request(p,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), nav = e.request.mode === 'navigate';
  if(e.request.method!=='GET'||u.origin!==SCOPE.origin||
      (!ASSETS.has(u.href) && !(nav&&(u.pathname===SCOPE.pathname||u.pathname===SCOPE.pathname+'index.html'))))return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE), key=nav?SCOPE.href:u.href;   // './' y no './index.html': Pages redirige index.html y una respuesta redirigida no abre como página
    // A release activates as a set: HTML, renderer and database always match.
    return await c.match(key) || fetch(e.request);
  })());
});
