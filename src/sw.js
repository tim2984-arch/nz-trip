// __VERSION__ 由 build.py 換成內容雜湊：任何檔案變了，版本就會換，舊快取會清掉
const SHELL='nz-shell-__VERSION__',DATA='nz-data';
const FILES=['./','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('nz-shell-')&&k!=SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));

// 路況先連網；連不上才給上次的，並加標頭讓網頁知道這不是剛抓的
async function roads(req){
 const c=await caches.open(DATA);
 try{const r=await fetch(req);if(!r.ok)throw r.status;await c.put('roads.json',r.clone());return r}
 catch{const r=await c.match('roads.json');if(!r)return Response.error();
  const h=new Headers(r.headers);h.set('x-from-cache','1');return new Response(await r.blob(),{headers:h})}}
async function shell(req){
 const c=await caches.open(SHELL);
 return await c.match(req.mode=='navigate'?'./':req,{ignoreSearch:true})||fetch(req)}
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!='GET'||u.origin!=location.origin)return; // 天氣（Open-Meteo）不攔
 e.respondWith(u.pathname.endsWith('/roads.json')?roads(e.request):shell(e.request))});
