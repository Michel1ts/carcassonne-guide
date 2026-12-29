// Оболонка: спершу мережа, без неї збережена копія. no-cache: GitHub Pages дозволяє браузеру тримати старе 10 хвилин, тому щоразу перепитуємо.
// Файли міста беремо зі сховища, лише якщо людина сама його завантажила. Самі по собі вони не зберігаються.
const SHELL='shell-2';
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['./','index.html','app.js','app.css','icon.png','manifest.webmanifest','cities/index.json'].map(x=>new Request(x,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==SHELL&&!x.startsWith('city-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range'))return;
const m=u.pathname.match(/\/cities\/([^/]+)\//);
if(m){if(u.pathname.endsWith('/files.json'))return;
e.respondWith((async()=>{const n='city-'+m[1];if(r.cache!=='reload'&&await caches.has(n)){const h=await(await caches.open(n)).match(r,{ignoreSearch:true});if(h)return h}return fetch(r)})());return}
e.respondWith((async()=>{const c=await caches.open(SHELL);try{const n=await fetch(r,{cache:'no-cache'});if(n.status===200)await c.put(r,n.clone());return n}catch(x){const h=await c.match(r,{ignoreSearch:true});if(h)return h;throw x}})())});
