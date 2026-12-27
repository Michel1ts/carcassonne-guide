{
const $=i=>document.getElementById(i),{stops,extras,map}=window.GUIDE,all=[...stops,...extras],au=$('au');
let S={mode:'auto',wake:true,done:[],rate:1};
try{S={...S,...JSON.parse(localStorage.getItem('carca')||'{}')}}catch{}
const save=()=>{try{localStorage.setItem('carca',JSON.stringify(S))}catch{}};
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const mins=s=>`${Math.floor(s/60)}:${String(Math.round(s)%60).padStart(2,'0')}`;
// Локальні метри від центру мапи
const [lat0,lon0]=map.origin,KX=111320*Math.cos(lat0*Math.PI/180),KY=110574;
const xy=(la,lo)=>[(lo-lon0)*KX,-(la-lat0)*KY];
stops.forEach((s,i)=>{s.p=xy(s.lat,s.lon);s.i=i+1});
let me=null,watch=null,cur=null,queue=null,asking=null,seen=new Set(),lock=null,follow=false,zoomed=false;
const isDone=s=>S.done.includes(s.id),dist=s=>me?Math.hypot(s.p[0]-me.p[0],s.p[1]-me.p[1]):null;
const nextStop=()=>stops.find(s=>!isDone(s)&&s!==cur)||null;
const say=t=>$('status').textContent=t;

// ---------- Аудіо
const blobs={};
const site=window.top===window.self&&'serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost');
async function preload(){let n=0,store=null;if(site)try{store=await caches.open('carca-1');await store.addAll(['./','index.html','app.js','data.js','icon.png','manifest.webmanifest','audio/hello.mp3'])}catch{}
for(const s of all){try{const u=`audio/${s.id}.mp3`,r=await fetch(u);if(!r.ok)throw 0;const b=new Blob([await r.arrayBuffer()],{type:'audio/mpeg'});blobs[s.id]=URL.createObjectURL(b);store?.put(u,new Response(b)).catch(()=>{});n++}catch{}
$('cache').textContent=n===all.length?site?'Усі історії завантажено. Гід працює без інтернету.':'Усі історії завантажено. Не закривайте сторінку, і інтернет не знадобиться.':`Завантажено історій: ${n} з ${all.length}.`}}
function play(id){const s=all.find(x=>x.id===id);if(!s)return;hideAsk();queue=null;
if(cur!==s){cur=s;au.src=blobs[id]||`audio/${id}.mp3`}
seen.add(id);au.playbackRate=S.rate;$('pt').textContent=s.n;
au.play().catch(()=>say('Телефон не дозволив автозапуск. Натисніть ▶ унизу.'));
if('mediaSession'in navigator&&window.MediaMetadata)navigator.mediaSession.metadata=new MediaMetadata({title:s.n,artist:'Аудіогід Каркассоном'});
render()}
function toggle(){if(!cur){const n=nextStop()||stops[0];play(n.id)}else if(au.paused)au.play().catch(()=>{});else au.pause()}
if('mediaSession'in navigator)for(const [a,f]of[['play',()=>au.play()],['pause',()=>au.pause()],['seekbackward',()=>au.currentTime-=15],['seekforward',()=>au.currentTime+=15]])try{navigator.mediaSession.setActionHandler(a,f)}catch{}
const icons=()=>{$('pp').textContent=au.paused?'▶':'❚❚';$('pp').setAttribute('aria-label',au.paused?'Слухати':'Пауза');render()};
au.onplay=au.onpause=icons;
au.ontimeupdate=()=>{if(au.duration)$('seek').value=au.currentTime/au.duration*1000};
au.onended=()=>{const s=cur;if(s&&s.p&&!isDone(s)){S.done.push(s.id);save()}cur=null;$('seek').value=0;$('pt').textContent=s?`Прослухано: ${s.n}`:'';icons();
if(s?.nxt)say('Далі: '+s.nxt);
if(queue){const q=queue;queue=null;arrive(q)}};
$('pp').onclick=toggle;$('back').onclick=()=>au.currentTime-=15;$('fwd').onclick=()=>au.currentTime+=15;
$('seek').oninput=e=>{if(au.duration)au.currentTime=e.target.value/1000*au.duration};
const rt=()=>$('rate').textContent=String(S.rate).replace('.',',')+'×';
$('rate').onclick=()=>{S.rate={1:1.15,1.15:1.3,1.3:.9,.9:1}[S.rate]||1;au.playbackRate=S.rate;save();rt()};

// ---------- Прибуття
function arrive(s){if(S.mode==='off'||isDone(s))return;
if(cur&&!au.paused){queue=s;seen.add(s.id);say(`Ви біля місця «${s.n}». Увімкнемо після цієї історії.`);return}
seen.add(s.id);navigator.vibrate?.([200,100,200]);
if(S.mode==='auto')play(s.id);else{asking=s;$('askt').textContent=`Ви біля місця: ${s.n}. Розповісти?`;$('ask').hidden=false}}
function hideAsk(){asking=null;$('ask').hidden=true}
$('asky').onclick=()=>asking&&play(asking.id);$('askn').onclick=hideAsk;
function onPos(g){const c=g.coords;me={p:xy(c.latitude,c.longitude),acc:c.accuracy,h:c.heading};
const near=stops.map(s=>[dist(s),s]).sort((a,b)=>a[0]-b[0]);
if(near[0][0]>5000)say(`Ви за ${Math.round(near[0][0]/1000)} км від маршруту. Історії можна слухати вручну.`);
else if(c.accuracy>70)say(`Сигнал GPS слабкий, похибка ${Math.round(c.accuracy)} м. Автозапуск зачекає.`);
else{say(`GPS працює, похибка близько ${Math.round(c.accuracy)} м.`);
const slack=Math.min(c.accuracy*.4,15);
const hit=near.find(([d,s])=>d<=s.r+slack&&!isDone(s)&&!seen.has(s.id));
if(hit&&!asking&&!queue)arrive(hit[1]);
for(const [d,s] of near)if(d>s.r*3&&s!==cur&&s!==queue&&s!==asking)seen.delete(s.id)}
if(follow){if(near[0][0]<5000){if(!zoomed){zoomed=true;z=Math.max(z,1.3)}center(me.p)}else follow=false}draw();nextCard()}
function start(){
if(watch!==null){navigator.geolocation.clearWatch(watch);watch=null;me=null;follow=false;lock?.release?.();lock=null;$('gps').textContent='Почати';$('gps').className='';say('Геолокацію вимкнено.');draw();return}
// iOS дозволяє подальший автозапуск, лише якщо цей самий <audio> уже грав після дотику
if(!cur){au.src='audio/hello.mp3';$('pt').textContent='Вітання';au.play().catch(()=>{})}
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
const cv=$('map'),cx=cv.getContext('2d');let W=0,H=0,z=.5,ox=0,oy=0;
const center=p=>{ox=W/2-p[0]*z;oy=H/2-p[1]*z};
function fit(list){const X=list.map(s=>s.p[0]),Y=list.map(s=>s.p[1]),a=Math.min(...X),b=Math.max(...X),c=Math.min(...Y),d=Math.max(...Y);z=Math.min((W-90)/(b-a||1),(H-90)/(d-c||1));z=Math.min(z,3);center([(a+b)/2,(c+d)/2])}
const css=n=>{const e=document.createElement('i');e.style.color=`var(--${n})`;document.body.append(e);const c=getComputedStyle(e).color;e.remove();return c};
let C={};const colors=()=>{for(const n of['bg','ink','red','m-bg','m-road','m-bld','m-wall','m-water','m-green'])C[n]=css(n);draw()};
const path=(l,close)=>{cx.beginPath();for(const g of l){for(let i=0;i<g.length;i+=2){const x=g[i]*z+ox,y=g[i+1]*z+oy;i?cx.lineTo(x,y):cx.moveTo(x,y)}if(close)cx.closePath()}};
let raf=0;function draw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint()})}
function paint(){if(!W||!C.bg)return;const d=devicePixelRatio||1;cx.setTransform(d,0,0,d,0,0);cx.fillStyle=C['m-bg'];cx.fillRect(0,0,W,H);cx.lineJoin=cx.lineCap='round';
const fill=(l,c)=>{path(l,true);cx.fillStyle=c;cx.fill('evenodd')},line=(l,c,w)=>{path(l);cx.strokeStyle=c;cx.lineWidth=w;cx.stroke()};
fill(map.green,C['m-green']);fill(map.lices,C['m-road']);fill(map.water,C['m-water']);line(map.river,C['m-water'],Math.max(2,10*z));
line(map.roads,C['m-road'],Math.max(1.2,7*z));line(map.paths,C['m-road'],Math.max(.8,3.5*z));
if(z>.35)fill(map.buildings,C['m-bld']);path(map.lices,true);cx.strokeStyle=C['m-wall'];cx.lineWidth=Math.max(2,3.5*z);cx.stroke();line(map.walls,C['m-wall'],Math.max(1.5,3*z));fill(map.towers,C['m-wall']);
if(z>1.1){cx.font='500 13px "Golos Text",sans-serif';cx.fillStyle=C.ink;cx.textAlign='center';const used=[];for(const [x,y,t]of map.names){const X=x*z+ox,Y=y*z+oy,w=cx.measureText(t).width;if(X<0||X>W||Y<0||Y>H||used.some(u=>Math.abs(u[0]-X)<(u[2]+w)/2+6&&Math.abs(u[1]-Y)<18))continue;used.push([X,Y,w]);cx.lineWidth=3;cx.strokeStyle=C['m-bg'];cx.strokeText(t,X,Y);cx.fillText(t,X,Y)}}
const n=nextStop();
for(const s of stops){const x=s.p[0]*z+ox,y=s.p[1]*z+oy,r=s.r*z;if(!isDone(s)&&r>16)for(const k of[1,.72,.44]){cx.beginPath();cx.arc(x,y,r*k,0,7);cx.strokeStyle='#ffd21f';cx.lineWidth=Math.max(2,r*.09);cx.globalAlpha=.75;cx.stroke();cx.globalAlpha=1}}
if(me&&n){cx.setLineDash([3,8]);line([[...me.p,...n.p]],C.red,3);cx.setLineDash([])}
for(const s of [...stops].reverse()){const x=s.p[0]*z+ox,y=s.p[1]*z+oy,q=s===n||s===cur?16:z>.35?13:10;cx.beginPath();cx.arc(x,y,q,0,7);cx.fillStyle=isDone(s)?'#8a919b':s===cur?'#b3261e':s===n?'#171b21':'#ffd21f';cx.fill();cx.lineWidth=2;cx.strokeStyle='#fff';cx.stroke();cx.fillStyle=(s===cur||s===n)?'#fff':'#171b21';cx.font=`700 ${q>11?13:11}px "Golos Text",sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.fillText(s.i,x,y+.5);cx.textBaseline='alphabetic'}
if(me){const x=me.p[0]*z+ox,y=me.p[1]*z+oy;cx.beginPath();cx.arc(x,y,Math.min(me.acc*z,300),0,7);cx.fillStyle='#1769ff22';cx.fill();cx.beginPath();cx.arc(x,y,9,0,7);cx.fillStyle='#1769ff';cx.fill();cx.lineWidth=3;cx.strokeStyle='#fff';cx.stroke()}}
const zoom=(k,x=W/2,y=H/2)=>{const nz=Math.max(.08,Math.min(8,z*k));k=nz/z;ox=x-(x-ox)*k;oy=y-(y-oy)*k;z=nz;draw()};
const pt=new Map();let moved=0;
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.offsetX,e.offsetY]);if(pt.size===1)moved=0};
cv.onpointermove=e=>{const o=pt.get(e.pointerId);if(!o)return;const n=[e.offsetX,e.offsetY];
if(pt.size===1){ox+=n[0]-o[0];oy+=n[1]-o[1];moved+=Math.hypot(n[0]-o[0],n[1]-o[1]);if(moved>8)follow=false}
else{const q=[...pt].find(([k])=>k!==e.pointerId)[1];moved=99;follow=false;zoom(Math.hypot(n[0]-q[0],n[1]-q[1])/Math.max(1,Math.hypot(o[0]-q[0],o[1]-q[1])),(n[0]+q[0])/2,(n[1]+q[1])/2)}
pt.set(e.pointerId,n);draw()};
cv.onpointerup=e=>{pt.delete(e.pointerId);if(moved<8&&!pt.size){const h=stops.map(s=>[Math.hypot(s.p[0]*z+ox-e.offsetX,s.p[1]*z+oy-e.offsetY),s]).sort((a,b)=>a[0]-b[0])[0];if(h[0]<26)open(h[1].id)}};
cv.onpointercancel=e=>pt.delete(e.pointerId);
cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),e.offsetX,e.offsetY)},{passive:false});
$('zin').onclick=()=>zoom(1.5);$('zout').onclick=()=>zoom(1/1.5);
$('me').onclick=()=>{if(me){follow=true;if(z<1)z=1.4;center(me.p)}else{fit(stops)}draw()};
let first=true;const ro=new ResizeObserver(()=>{const c=[(W/2-ox)/z,(H/2-oy)/z],b=cv.parentElement.getBoundingClientRect(),d=devicePixelRatio||1;W=b.width;H=b.height;cv.width=W*d;cv.height=H*d;if(first&&W){first=false;fit(stops.slice(0,10))}else center(c);draw()});ro.observe(cv.parentElement);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',colors);new MutationObserver(colors).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

// ---------- Списки
const nav=s=>`https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${s.lat},${s.lon}`;
const paras=t=>t.split('\n').map(p=>`<p>${esc(p)}</p>`).join('');
const item=s=>`<li class="stop" id="s-${s.id}"><div class="h"><span class="num">${s.i||'♪'}</span><div><b>${esc(s.n)}</b><span class="m">${esc(s.fr)}, ${mins(s.dur)}</span></div><button class="play" data-p="${s.id}" aria-label="Слухати: ${esc(s.n)}">▶</button></div><details><summary>${s.tip?'Порада, текст і дорога':'Текст історії'}</summary>${s.tip?`<p><b>Порада.</b> ${esc(s.tip)}</p>`:''}${paras(s.t)}${s.nxt?`<p><b>Далі.</b> ${esc(s.nxt)}</p>`:''}${s.p?`<div class="row"><a class="btn" href="${nav(s)}" target="_blank" rel="noopener">Google Maps</a><button data-d="${s.id}"></button></div>`:''}</details></li>`;
$('stops').innerHTML=stops.map(item).join('');$('extras').innerHTML=extras.map(item).join('');
function nextCard(){const n=nextStop(),d=n&&dist(n);$('next').innerHTML=n?`<span class="m">Наступна зупинка${d==null?'':d>=1000?`, ${(d/1000).toFixed(1).replace('.',',')} км по прямій`:`, ${Math.round(d/5)*5} м по прямій`}</span><h2>${n.i}. ${esc(n.n)}</h2><div class="row"><button class="main" data-p="${n.id}">Ми тут, розповідай</button><a class="btn" href="${nav(n)}" target="_blank" rel="noopener">Провести</a><button data-d="${n.id}">Пропустити</button></div>`:'<h2>Маршрут пройдено</h2><p>Усі зупинки позначено. Історії можна переслухати.</p>'}
function render(){nextCard();for(const s of all){const e=$('s-'+s.id);e.classList.toggle('done',isDone(s));e.querySelector('.play').textContent=cur===s&&!au.paused?'❚❚':'▶';const b=e.querySelector('[data-d]');if(b)b.textContent=isDone(s)?'Повернути в маршрут':'Позначити пройденим'}draw()}
function tab(t){for(const b of document.querySelectorAll('nav button')){const on=b.dataset.t===t;b.setAttribute('aria-selected',on);$('t-'+b.dataset.t).hidden=!on}document.querySelector('main').scrollTop=0}
function open(id){tab('route');const e=$('s-'+id);e.querySelector('details').open=true;e.scrollIntoView({block:'start'});document.querySelector('main').scrollTop-=70}
document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
if(b.dataset.t)tab(b.dataset.t);
else if(b.dataset.p)cur?.id===b.dataset.p?toggle():play(b.dataset.p);
else if(b.dataset.d){const i=S.done.indexOf(b.dataset.d);i<0?S.done.push(b.dataset.d):S.done.splice(i,1);seen.delete(b.dataset.d);save();render()}});
for(const r of document.querySelectorAll('[name=mode]')){r.checked=r.value===S.mode;r.onchange=()=>{S.mode=r.value;save()}}
$('wake').checked=S.wake;$('wake').onchange=e=>{S.wake=e.target.checked;save();S.wake?wake():(lock?.release?.(),lock=null)};
$('reset').onclick=()=>{S.done=[];seen.clear();save();render();say('Маршрут почато заново.')};
tab('route');rt();colors();render();
if(site)navigator.serviceWorker.register('sw.js').catch(()=>{});
preload();
}
