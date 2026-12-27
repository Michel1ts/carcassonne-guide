// Спершу мережа, без неї — збережена копія. Аудіо та мапа працюють офлайн.
const C='carca-1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||r.headers.has('range')||new URL(r.url).origin!==location.origin)return;
const audio=r.url.endsWith('.mp3');
e.respondWith((async()=>{const c=await caches.open(C),hit=await c.match(r,{ignoreSearch:true});if(audio&&hit)return hit;
try{const n=await fetch(r);if(n.status===200)await c.put(r,n.clone());return n}catch(x){if(hit)return hit;throw x}})())});
