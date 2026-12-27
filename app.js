{
const $=i=>document.getElementById(i),au=$('au');
let city=null,stops=[],views=[],extras=[],all=[],map=null,index=[];
// Налаштування спільні, пройдене й пропущене — окремо для кожного міста
let S={mode:'auto',wake:true,rate:1,c:{}};
try{const old=JSON.parse(localStorage.getItem('carca')||'null');if(old)S={...S,mode:old.mode||'auto',wake:old.wake!==false,rate:old.rate||1,c:{carcassonne:{done:old.done||[],skip:[]}}};
S={...S,...JSON.parse(localStorage.getItem('guide')||'{}')}}catch{}
const save=()=>{try{localStorage.setItem('guide',JSON.stringify(S))}catch{}};
const P=()=>S.c[city.id]||(S.c[city.id]={done:[],skip:[]});
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mins=s=>`${Math.floor(s/60)}:${String(Math.round(s)%60).padStart(2,'0')}`;
// Локальні метри від центру мапи
const xy=(la,lo)=>{const [a,o]=city.origin;return[(lo-o)*111320*Math.cos(a*Math.PI/180),-(la-a)*110574]};
let me=null,watch=null,cur=null,queue=null,asking=null,seen=new Set(),lock=null,follow=false,zoomed=false;
const isDone=s=>P().done.includes(s.id),isSkip=s=>P().skip.includes(s.id),off=s=>isDone(s)||isSkip(s),dist=s=>me?Math.hypot(s.p[0]-me.p[0],s.p[1]-me.p[1]):null;
const nextStop=()=>stops.find(s=>!off(s)&&s!==cur)||null;
const say=t=>$('status').textContent=t;

// ---------- Міста: перегляд онлайн, завантаження лише на вимогу
const site=window.top===window.self&&'serviceWorker'in navigator&&'caches'in window&&(location.protocol==='https:'||location.hostname==='localhost');
const dir=id=>`cities/${id}/`,cn=id=>`city-${id}`,mb=b=>`${Math.max(1,Math.round(b/1048576))} МБ`,busy={},fail={};
const json=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);return r.json()};
// Версія завантаженого міста або null. Позначку пишемо останньою, тож обірване завантаження не рахується.
async function local(id){if(!site)return null;try{if(!await caches.has(cn(id)))return null;const m=await(await caches.open(cn(id))).match(dir(id)+'__ok');return m?(await m.json()).version:null}catch{return null}}
const redraw=()=>{homeView();dlView()};
async function download(id){if(busy[id])return;busy[id]={got:0,total:1};redraw();
try{navigator.storage?.persist?.();const man=await json(dir(id)+'files.json?'+Date.now()),c=await caches.open(cn(id));
// Кожен файл має відбиток: оновлення докачує лише змінене
const had=await c.match(dir(id)+'__files'),old=had?await had.json():{},now={...old},q=[...man.files];busy[id].total=man.bytes;
const work=async()=>{for(let f;!busy[id].stop&&(f=q.shift());){const u=dir(id)+f.p;if(old[f.p]!==f.h||!await c.match(u)){const r=await fetch(u,{cache:'reload'});if(!r.ok)throw Error(f.p);await c.put(u,r);now[f.p]=f.h}busy[id].got+=f.b;bars(id)}};
try{await Promise.all([1,2,3,4].map(work))}catch(e){busy[id].stop=1;throw e}finally{await c.put(dir(id)+'__files',new Response(JSON.stringify(now)))}
const keep=new Set(man.files.map(f=>f.p));for(const p of Object.keys(now))if(!keep.has(p)){await c.delete(dir(id)+p);delete now[p]}
await c.put(dir(id)+'__files',new Response(JSON.stringify(now)));await c.put(dir(id)+'__ok',new Response(JSON.stringify({version:man.version})));
if(city?.id===id)await loadBlobs()}
catch(e){fail[id]=e.name==='QuotaExceededError'?'Не вистачає місця на телефоні.':'Завантаження перервалося. Натисніть ще раз, і воно продовжиться.'}
busy[id]=null;redraw()}
async function removeCity(id){await caches.delete(cn(id));if(city?.id===id)blobs={};redraw()}
const bars=id=>{const k=busy[id];for(const e of document.querySelectorAll(`[data-bar="${id}"]`)){e.style.width=k.got/k.total*100+'%';e.parentElement.nextElementSibling.textContent=`Завантажено ${mb(k.got)} із ${mb(k.total)}`}};
function dlHtml(x,v){if(!site)return'<p class="m">Це версія для перегляду. Завантажити місто на телефон можна на сайті.</p>';
if(busy[x.id])return`<div class="bar"><i data-bar="${x.id}"></i></div><p class="m">Готуємо завантаження…</p>`;
const err=fail[x.id]?`<p class="err">${fail[x.id]}</p>`:'';
if(!v)return`${err}<button data-get="${x.id}">Завантажити на телефон, ${mb(x.bytes)}</button>`;
return`${err}<p class="m">Збережено на телефоні, ${mb(x.bytes)}. Працює без інтернету.</p><div class="row">${v!==x.version?`<button class="main" data-get="${x.id}">Оновити</button>`:''}<button data-del="${x.id}">Видалити з телефону</button></div>`}
async function homeView(){const v=await Promise.all(index.map(x=>local(x.id)));if(city)return;
$('cities').innerHTML=index.map((x,i)=>`<article class="city"><button class="cov" data-open="${x.id}" aria-label="Відкрити: ${esc(x.name)}" style="${x.cover?`background-image:url('${dir(x.id)+x.cover}')`:''}"></button><div class="b"><h2>${esc(x.name)}</h2><p>${esc(x.blurb)}</p><p class="m">${esc(x.region)}. Зупинок: ${x.stops}, до ${x.hours} год.</p><button class="main" data-open="${x.id}">Відкрити</button>${dlHtml(x,v[i])}</div></article>`).join('')||'<p>Не вдалося завантажити список міст. Перевірте інтернет і оновіть сторінку.</p>'}
async function dlView(){if(!city)return;const x=index.find(i=>i.id===city.id);if(x)$('dl').innerHTML=dlHtml(x,await local(x.id))}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
if(d.open)location.hash=d.open;else if(d.get){delete fail[d.get];download(d.get)}
else if(d.del){if(d.sure)removeCity(d.del);else{d.sure=1;b.textContent='Точно видалити?'}}});

// ---------- Аудіо
let blobs={};
// Збережене аудіо тримаємо як blob: Safari просить файл частинами, а сховище віддає його цілим
async function loadBlobs(){const id=city.id;if(!await local(id))return;const c=await caches.open(cn(id)),b={};
for(const s of [...all,{id:'hello'}]){const r=await c.match(`${dir(id)}audio/${s.id}.mp3`);if(r)b[s.id]=URL.createObjectURL(new Blob([await r.arrayBuffer()],{type:'audio/mpeg'}))}
if(city?.id===id)blobs=b}
const src=id=>blobs[id]||`${dir(city.id)}audio/${id}.mp3`;
function play(id){const s=all.find(x=>x.id===id);if(!s)return;hideAsk();queue=null;
if(cur!==s){cur=s;au.src=src(id)}
seen.add(id);au.playbackRate=S.rate;$('pt').textContent=s.n;
au.play().catch(()=>say('Телефон не дозволив автозапуск. Натисніть ▶ унизу.'));
if('mediaSession'in navigator&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:s.n,artist:`Аудіогід: ${city.name}`});
render()}
function toggle(){if(!cur){const n=nextStop()||stops[0];play(n.id)}else if(au.paused)au.play().catch(()=>{});else au.pause()}
if('mediaSession'in navigator)for(const [a,f]of[['play',()=>au.play()],['pause',()=>au.pause()],['seekbackward',()=>au.currentTime-=15],['seekforward',()=>au.currentTime+=15]])try{navigator.mediaSession.setActionHandler(a,f)}catch{}
const icons=()=>{$('pp').textContent=au.paused?'▶':'❚❚';$('pp').setAttribute('aria-label',au.paused?'Слухати':'Пауза');render()};
au.onplay=au.onpause=icons;
au.ontimeupdate=()=>{if(au.duration)$('seek').value=au.currentTime/au.duration*1000};
au.onended=()=>{const s=cur;if(s&&s.p&&!isDone(s)){P().done.push(s.id);save()}cur=null;$('seek').value=0;$('pt').textContent=s?`Прослухано: ${s.n}`:'';icons();
if(s?.p){const n=nextStop();if(n)say('Далі: '+(n.i===s.i+1&&s.nxt?s.nxt:n.n))}
if(queue){const q=queue;queue=null;arrive(q)}};
$('pp').onclick=toggle;$('back').onclick=()=>au.currentTime-=15;$('fwd').onclick=()=>au.currentTime+=15;
$('seek').oninput=e=>{if(au.duration)au.currentTime=e.target.value/1000*au.duration};
const rt=()=>$('rate').textContent=String(S.rate).replace('.',',')+'×';
$('rate').onclick=()=>{S.rate={1:1.15,1.15:1.3,1.3:.9,.9:1}[S.rate]||1;au.playbackRate=S.rate;save();rt()};

// ---------- Прибуття
function arrive(s){if(S.mode==='off'||off(s))return;
if(cur&&!au.paused){queue=s;seen.add(s.id);say(`Ви біля місця «${s.n}». Увімкнемо після цієї історії.`);return}
seen.add(s.id);navigator.vibrate?.([200,100,200]);
if(S.mode==='auto')play(s.id);else{asking=s;$('askt').textContent=`Ви біля місця: ${s.n}. Розповісти?`;$('ask').hidden=false}}
function hideAsk(){asking=null;$('ask').hidden=true}
$('asky').onclick=()=>asking&&play(asking.id);$('askn').onclick=hideAsk;
function onPos(g){if(!city)return;const c=g.coords;me={p:xy(c.latitude,c.longitude),acc:c.accuracy,h:c.heading};
const near=stops.map(s=>[dist(s),s]).sort((a,b)=>a[0]-b[0]);
if(near[0][0]>5000)say(`Ви за ${Math.round(near[0][0]/1000)} км від маршруту. Історії можна слухати вручну.`);
else if(c.accuracy>70)say(`Сигнал GPS слабкий, похибка ${Math.round(c.accuracy)} м. Автозапуск зачекає.`);
else{say(`GPS працює, похибка близько ${Math.round(c.accuracy)} м.`);
const slack=Math.min(c.accuracy*.4,15);
const hit=near.find(([d,s])=>d<=s.r+slack&&!off(s)&&!seen.has(s.id));
if(hit&&!asking&&!queue)arrive(hit[1]);
for(const [d,s] of near)if(d>s.r*3&&s!==cur&&s!==queue&&s!==asking)seen.delete(s.id)}
if(follow){if(near[0][0]<5000){if(!zoomed){zoomed=true;z=Math.max(z,1.3)}center(me.p)}else follow=false}draw();nextCard()}
function stopGps(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;me=null;follow=false;lock?.release?.();lock=null;$('gps').textContent='Почати';$('gps').className=''}
function start(){
if(watch!==null){stopGps();say('Геолокацію вимкнено.');render();return}
bigMap(true);
// iOS дозволяє подальший автозапуск, лише якщо цей самий <audio> уже грав після дотику
if(!cur){au.src=src('hello');$('pt').textContent='Вітання';au.play().catch(()=>{})}
if(!navigator.geolocation){say('Цей браузер не має геолокації. Вмикайте історії вручну.');return}
say('Шукаємо вас. Дозвольте доступ до геопозиції.');follow=true;
watch=navigator.geolocation.watchPosition(onPos,e=>{if(e.code===1){navigator.geolocation.clearWatch(watch);watch=null;follow=false;$('gps').textContent='Почати';$('gps').className='';
say(window.top!==window.self?'Усередині Claude геолокація заблокована. Тут вмикайте історії кнопкою ▶, а автоматичний режим працює у версії на окремому сайті.':'Доступ до геопозиції заборонено. Дозвольте його в налаштуваннях браузера й натисніть «Почати» ще раз.')}
else say('Поки не бачимо GPS. Вийдіть на відкрите місце.')},{enableHighAccuracy:true,maximumAge:3000,timeout:20000});
$('gps').textContent='Зупинити';$('gps').className='on';wake()}
async function wake(){if(S.wake&&watch!==null)try{lock=await navigator.wakeLock.request('screen')}catch{}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()});
$('gps').onclick=start;

// ---------- Мапа
const cv=$('map'),cx=cv.getContext('2d');let first=true,W=0,H=0,z=.5,ox=0,oy=0;
const center=p=>{ox=W/2-p[0]*z;oy=H/2-p[1]*z};
function fit(list){const X=list.map(s=>s.p[0]),Y=list.map(s=>s.p[1]),a=Math.min(...X),b=Math.max(...X),c=Math.min(...Y),d=Math.max(...Y);z=Math.min((W-90)/(b-a||1),(H-90)/(d-c||1));z=Math.min(z,3);center([(a+b)/2,(c+d)/2])}
const css=n=>{const e=document.createElement('i');e.style.color=`var(--${n})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
let C={};const colors=()=>{for(const n of['bg','ink','red','m-bg','m-road','m-bld','m-wall','m-water','m-green'])C[n]=css(n);draw()};
const path=(l,close)=>{cx.beginPath();for(const g of l){for(let i=0;i<g.length;i+=2){const x=g[i]*z+ox,y=g[i+1]*z+oy;i?cx.lineTo(x,y):cx.moveTo(x,y)}if(close)cx.closePath()}};
let raf=0;function draw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint()})}
function paint(){if(!W||!C.bg||!map)return;const d=devicePixelRatio||1;cx.setTransform(d,0,0,d,0,0);cx.fillStyle=C['m-bg'];cx.fillRect(0,0,W,H);cx.lineJoin=cx.lineCap='round';
const fill=(l,c)=>{path(l,true);cx.fillStyle=c;cx.fill('evenodd')},line=(l,c,w)=>{path(l);cx.strokeStyle=c;cx.lineWidth=w;cx.stroke()};
fill(map.green,C['m-green']);fill(map.lices,C['m-road']);fill(map.water,C['m-water']);line(map.river,C['m-water'],Math.max(2,10*z));
line(map.roads,C['m-road'],Math.max(1.2,7*z));line(map.paths,C['m-road'],Math.max(.8,3.5*z));
if(z>.35)fill(map.buildings,C['m-bld']);path(map.lices,true);cx.strokeStyle=C['m-wall'];cx.lineWidth=Math.max(2,3.5*z);cx.stroke();line(map.walls,C['m-wall'],Math.max(1.5,3*z));fill(map.towers,C['m-wall']);
if(z>1.1){cx.font='500 13px "Golos Text",sans-serif';cx.fillStyle=C.ink;cx.textAlign='center';const used=[];for(const [x,y,t]of map.names){const X=x*z+ox,Y=y*z+oy,w=cx.measureText(t).width;if(X<0||X>W||Y<0||Y>H||used.some(u=>Math.abs(u[0]-X)<(u[2]+w)/2+6&&Math.abs(u[1]-Y)<18))continue;used.push([X,Y,w]);cx.lineWidth=3;cx.strokeStyle=C['m-bg'];cx.strokeText(t,X,Y);cx.fillText(t,X,Y)}}
const n=nextStop();
for(const s of stops){const x=s.p[0]*z+ox,y=s.p[1]*z+oy,r=s.r*z;if(!off(s)&&r>16)for(const k of[1,.72,.44]){cx.beginPath();cx.arc(x,y,r*k,0,7);cx.strokeStyle='#ffd21f';cx.lineWidth=Math.max(2,r*.09);cx.globalAlpha=.75;cx.stroke();cx.globalAlpha=1}}
for(const s of views){const x=s.p[0]*z+ox,y=s.p[1]*z+oy,q=z>.35?12:9;cx.beginPath();cx.roundRect(x-q,y-q*.8,q*2,q*1.6,4);cx.fillStyle='#1769ff';cx.fill();cx.lineWidth=2;cx.strokeStyle='#fff';cx.stroke();cx.beginPath();cx.arc(x,y,q*.4,0,7);cx.stroke()}
if(me&&n){cx.setLineDash([3,8]);line([[...me.p,...n.p]],C.red,3);cx.setLineDash([])}
for(const s of [...stops].reverse()){const x=s.p[0]*z+ox,y=s.p[1]*z+oy,q=s===n||s===cur?16:z>.35?13:10;cx.beginPath();cx.arc(x,y,q,0,7);cx.fillStyle=off(s)?'#8a919b':s===cur?'#b3261e':s===n?'#171b21':'#ffd21f';cx.fill();cx.lineWidth=2;cx.strokeStyle='#fff';cx.stroke();cx.fillStyle=(s===cur||s===n)?'#fff':'#171b21';cx.font=`700 ${q>11?13:11}px "Golos Text",sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.fillText(s.i,x,y+.5);cx.textBaseline='alphabetic'}
if(me){const x=me.p[0]*z+ox,y=me.p[1]*z+oy;cx.beginPath();cx.arc(x,y,Math.min(me.acc*z,300),0,7);cx.fillStyle='#1769ff22';cx.fill();cx.beginPath();cx.arc(x,y,9,0,7);cx.fillStyle='#1769ff';cx.fill();cx.lineWidth=3;cx.strokeStyle='#fff';cx.stroke()}}
const zoom=(k,x=W/2,y=H/2)=>{const nz=Math.max(.08,Math.min(8,z*k));k=nz/z;ox=x-(x-ox)*k;oy=y-(y-oy)*k;z=nz;draw()};
const pt=new Map();let moved=0;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.offsetX,e.offsetY]);if(pt.size===1)moved=0};
cv.onpointermove=e=>{const o=pt.get(e.pointerId);if(!o)return;const n=[e.offsetX,e.offsetY];
if(pt.size===1){ox+=n[0]-o[0];oy+=n[1]-o[1];moved+=Math.hypot(n[0]-o[0],n[1]-o[1]);if(moved>8)follow=false}
else{const q=[...pt].find(([k])=>k!==e.pointerId)[1];moved=99;follow=false;zoom(Math.hypot(n[0]-q[0],n[1]-q[1])/Math.max(1,Math.hypot(o[0]-q[0],o[1]-q[1])),(n[0]+q[0])/2,(n[1]+q[1])/2)}
pt.set(e.pointerId,n);draw()};
cv.onpointerup=e=>{pt.delete(e.pointerId);if(moved<8&&!pt.size){const h=[...stops,...views].map(s=>[Math.hypot(s.p[0]*z+ox-e.offsetX,s.p[1]*z+oy-e.offsetY),s]).sort((a,b)=>a[0]-b[0])[0];if(h[0]<26)open(h[1].id)}};
cv.onpointercancel=e=>pt.delete(e.pointerId);
cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.offsetX,e.offsetY)},{passive:false});
$('zin').onclick=()=>zoom(1.5);$('zout').onclick=()=>zoom(1/1.5);
$('me').onclick=()=>{if(me){follow=true;if(z<1)z=1.4;center(me.p)}else{fit(stops)}draw()};
const resize=()=>{const c=[(W/2-ox)/z,(H/2-oy)/z],b=cv.parentElement.getBoundingClientRect(),d=devicePixelRatio||1;if(!map||b.width<2||b.height<2)return;W=b.width;H=b.height;cv.width=W*d;cv.height=H*d;if(first&&W){first=false;fit(stops.slice(0,city.core||stops.length))}else center(c);draw()};const ro=new ResizeObserver(resize);ro.observe(cv.parentElement);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',colors);new MutationObserver(colors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

// ---------- Списки
const nav=s=>`https://www.google.com/maps/dir/?api=1&travelmode=${s.far?'driving':'walking'}&destination=${s.lat},${s.lon}`;
const paras=t=>t.split('\n').map(p=>`<p>${esc(p)}</p>`).join('');
const img=(s,i)=>`<img loading="lazy" src="${dir(city.id)}photos/${s.photos[i].f}" alt="${esc(s.photos[i].c)}">`;
const photos=s=>s.photos?.length?`<div class="ph">${s.photos.map((p,i)=>`<button data-ph="${s.id}:${i}" aria-label="Збільшити фото: ${esc(p.c)}">${img(s,i)}</button>`).join('')}</div>`:'';
const thumb=s=>s.photos?.length?`<button class="th" data-ph="${s.id}:0" aria-label="Фото: ${esc(s.n)}">${img(s,0)}<span class="num">${s.i}</span>${s.photos.length>1?`<span class="cnt">${s.photos.length} фото</span>`:''}</button>`:`<span class="num">${s.i||'♪'}</span>`;
const item=s=>`<li class="stop${s.photos?.length?' pic':''}" id="s-${s.id}"><div class="h">${thumb(s)}<div><b>${esc(s.n)}</b><span class="m">${esc(s.fr)}${s.p?`. Близько ${s.m} хв. ${esc(s.price||'Безкоштовно')}`:''}</span></div><button class="play" data-p="${s.id}" aria-label="Слухати: ${esc(s.n)}, ${mins(s.dur)}">▶</button></div>${s.tease?`<p class="te">${esc(s.tease)}</p>`:''}<details><summary>${s.p?`Фото, порада і текст (${mins(s.dur)})`:`Текст історії (${mins(s.dur)})`}</summary>${photos(s)}${s.tip?`<p><b>Порада.</b> ${esc(s.tip)}</p>`:''}${paras(s.t)}${s.nxt?`<p><b>Далі.</b> ${esc(s.nxt)}</p>`:''}${s.p?`<div class="row"><a class="btn" href="${nav(s)}" target="_blank" rel="noopener">Google Maps</a><button data-d="${s.id}">Позначити пройденим</button></div>`:''}</details>${s.p?`<button class="skipb" data-k="${s.id}"></button>`:''}</li>`;
const view=s=>`<li class="card" id="s-${s.id}">${photos(s)}<h3>${esc(s.n)}</h3><span class="m">${esc(s.fr)}</span><p>${esc(s.see)}</p><p><b>Коли.</b> ${esc(s.when)}</p><p><b>Як дійти.</b> ${esc(s.how)}</p><div class="row">${s.far?'':`<button data-m="${s.id}">Показати на мапі</button>`}<a class="btn" href="${nav(s)}" target="_blank" rel="noopener">Google Maps</a></div></li>`;
const walk=l=>l.slice(1).reduce((a,s,i)=>a+Math.hypot(s.p[0]-l[i].p[0],s.p[1]-l[i].p[1])*1.35/65,0);
function plan(){const l=stops.filter(s=>!isSkip(s)),t=Math.round((l.reduce((a,s)=>a+s.m,0)+walk(l))/10)*10;
$('plan').textContent=l.length?`Обрано ${l.length} із ${stops.length}: приблизно ${t>=60?Math.floor(t/60)+' год ':''}${t%60?t%60+' хв ':''}разом із ходьбою.`:'Нічого не обрано.'}
const mt=d=>d>=1000?`${(d/1000).toFixed(1).replace('.',',')} км`:`${Math.round(d/5)*5} м`;
function nextCard(){const n=nextStop(),d=n&&dist(n),v=me&&views.map(s=>[dist(s),s]).sort((a,b)=>a[0]-b[0])[0];
$('near').innerHTML=v&&v[0]<200?`<button data-v="${v[1].id}">Місце для фото за ${mt(v[0])}: ${esc(v[1].n)}</button>`:'';
$('next').innerHTML=n?`<span class="m">Наступна зупинка${d==null?'':`, ${mt(d)} по прямій`}</span><h2>${n.i}. ${esc(n.n)}</h2><div class="row"><button class="main" data-p="${n.id}">Ми тут, розповідай</button><a class="btn" href="${nav(n)}" target="_blank" rel="noopener">Провести</a><button data-k="${n.id}">Пропустити</button></div>`:'<h2>Маршрут пройдено</h2><p>Усі зупинки позначено. Історії можна переслухати.</p>'}
function render(){if(!city)return;nextCard();plan();for(const s of all){const e=$('s-'+s.id);e.classList.toggle('done',isDone(s));if(s.p){e.classList.toggle('skip',isSkip(s));e.querySelector('[data-k]').textContent=isSkip(s)?'Повернути в маршрут':'Не цікаво';e.querySelector('[data-d]').textContent=isDone(s)?'Ще не пройдено':'Позначити пройденим'}e.querySelector('.play').textContent=cur===s&&!au.paused?'❚❚':'▶'}draw()}
function tab(t){for(const b of document.querySelectorAll('nav button')){const on=b.dataset.t===t;b.setAttribute('aria-selected',on);$('t-'+b.dataset.t).hidden=!on}document.querySelector('main').scrollTop=0}
// Поки обираємо, мапа згорнута; у дорозі розгорнута. На широкому екрані вона видима завжди
function bigMap(on){document.body.classList.toggle('look',!on);$('mapt').textContent=on?'Сховати мапу':'Показати мапу'}
function open(id){const v=views.some(s=>s.id===id);tab(v?'photo':'route');const e=$('s-'+id);if(!v)e.querySelector('details').open=true;e.scrollIntoView({block:'start'});document.querySelector('main').scrollTop-=70}
let bg=null;function big(id,n){const s=[...stops,...views].find(x=>x.id===id),l=s.photos;n=(n+l.length)%l.length;bg=[id,n];const p=l[n];$('bigi').src=`${dir(city.id)}photos/${p.f}`;$('bigi').alt=p.c;$('bigc').innerHTML=`${esc(p.c)}. Фото: ${esc(p.a)}, <a href="${esc(p.u)}" target="_blank" rel="noopener">${esc(p.l)}</a>`;$('bigp').hidden=$('bign').hidden=l.length<2;if(!$('big').open)$('big').showModal()}
$('bigp').onclick=()=>big(bg[0],bg[1]-1);$('bign').onclick=()=>big(bg[0],bg[1]+1);
$('big').onkeydown=e=>{if(e.key==='ArrowLeft')big(bg[0],bg[1]-1);if(e.key==='ArrowRight')big(bg[0],bg[1]+1)};
$('mapt').onclick=()=>bigMap(document.body.classList.contains('look'));
const flip=(l,id)=>{const i=l.indexOf(id);i<0?l.push(id):l.splice(i,1);seen.delete(id);if(asking?.id===id)hideAsk();save();render()};
$('bigx').onclick=()=>$('big').close();$('big').onclick=e=>{if(e.target===$('big'))$('big').close()};
document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.dataset.t)tab(b.dataset.t);
else if(b.dataset.p)cur?.id===b.dataset.p?toggle():play(b.dataset.p);
else if(b.dataset.ph){const [i,n]=b.dataset.ph.split(':');big(i,+n)}
else if(b.dataset.v)open(b.dataset.v);
else if(b.dataset.m){const s=views.find(x=>x.id===b.dataset.m);follow=false;bigMap(true);requestAnimationFrame(()=>{resize();z=Math.max(z,1.2);center(s.p);draw()})}
else if(b.dataset.k)flip(P().skip,b.dataset.k);
else if(b.dataset.d)flip(P().done,b.dataset.d)});
for(const r of document.querySelectorAll('[name=mode]')){r.checked=r.value===S.mode;r.onchange=()=>{S.mode=r.value;save()}}
$('wake').checked=S.wake;$('wake').onchange=e=>{S.wake=e.target.checked;save();S.wake?wake():(lock?.release?.(),lock=null)};
$('reset').onclick=()=>{S.c[city.id]={done:[],skip:[]};seen.clear();save();render();say('Маршрут почато заново.')};
// ---------- Відкрити місто або список
const tips=l=>l.map(x=>`<h3>${esc(x.h)}</h3><p>${esc(x.p)}${x.a?` <a href="${esc(x.a[1])}">${esc(x.a[0])}</a>`:''}</p>`).join('');
async function show(){const id=location.hash.slice(1),x=index.find(i=>i.id===id);
if(city&&city.id===id)return;
stopGps();au.pause();cur=queue=null;hideAsk();seen.clear();blobs={};say('');zoomed=false;
const list=async()=>{city=map=null;document.body.className='home';$('title').textContent='Мої аудіогіди';$('home').hidden=$('gps').hidden=true;await homeView()};
if(!x)return list();
try{const [c,m]=await Promise.all([json(dir(id)+'city.json'),json(dir(id)+'map.json')]);if(location.hash.slice(1)!==id)return;
city=c;map=m;stops=c.stops;extras=c.extras;views=c.views||[];views.forEach(s=>s.p=xy(s.lat,s.lon));all=[...stops,...extras];stops.forEach((s,i)=>{s.p=xy(s.lat,s.lon);s.i=i+1})}
catch{history.replaceState(null,'',location.pathname);await list();$('cities').insertAdjacentHTML('afterbegin','<p class="err" style="grid-column:1/-1">Не вдалося відкрити місто. Немає інтернету, а місто не завантажене на телефон.</p>');return}
document.body.className='';$('title').textContent=x.name;$('home').hidden=$('gps').hidden=false;first=true;
$('views').innerHTML=views.map(view).join('');document.querySelector('nav [data-t=photo]').hidden=!views.length;$('stops').innerHTML=stops.map(item).join('');$('extras').innerHTML=extras.map(item).join('');
$('t-tips').innerHTML=tips(city.tips);$('pt').textContent='Оберіть зупинку або натисніть «Почати»';$('seek').value=0;
tab('route');bigMap(!!P().done.length);resize();render();dlView();loadBlobs()}
$('home').onclick=()=>{location.hash=''};addEventListener('hashchange',show);
rt();colors();
if(site)navigator.serviceWorker.register('sw.js').catch(()=>{});
json('cities/index.json').then(l=>index=l).catch(()=>{}).then(show);
}
