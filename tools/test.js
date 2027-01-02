// Перевірка застосунку на Каркассоні: npm i --no-save playwright && npx playwright install chromium && node tools/test.js
// Знімки екрана: .work/k0.png … k5.png
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),p=require('path');const R=p.join(__dirname,'..'),K=p.join(R,'.work');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.mp3':'audio/mpeg','.png':'image/png','.jpg':'image/jpeg'};
const s=http.createServer((q,r)=>{let u=decodeURI(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';fs.readFile(p.join(R,u),(e,b)=>{r.writeHead(e?404:200,{'content-type':T[p.extname(u)]||'application/json'});r.end(b)})}).listen(8126);
(async()=>{fs.mkdirSync(K,{recursive:true});const b=await chromium.launch(),c=await b.newContext({viewport:{width:390,height:780},geolocation:{latitude:43.2110,longitude:2.3592,accuracy:8},permissions:['geolocation']}),g=await c.newPage();
g.on('pageerror',e=>console.log('ERR',e.message));const U='http://localhost:8126/',W=n=>g.waitForTimeout(n),ev=f=>g.evaluate(f),ok=(n,v)=>console.log(v?'ok  ':'FAIL',n);
await g.goto(U);await W(700);ok('картки міст не обрізані',await ev(()=>{const c=[...document.querySelectorAll('.city')];return c.length>0&&c.every(e=>e.scrollHeight<=e.clientHeight)}));await g.screenshot({path:p.join(K,'k0.png')});
await g.goto(U+'#carcassonne');await W(900);await g.screenshot({path:p.join(K,'k1.png')});
ok('15 мініатюр',await ev(()=>document.querySelectorAll('#stops .th').length)===15);ok('вужче екрана',await ev(()=>document.documentElement.scrollWidth)<=390);
await g.click('#s-theatre [data-k]');ok('пропуск рахується',(await g.textContent('#plan')).includes('14 із 15'));
await g.click('#s-theatre [data-k]');ok('повернення',(await g.textContent('#plan')).includes('15 із 15'));
await g.click('#s-dame [data-ph]');await W(300);const a=await g.getAttribute('#bigi','src');await g.click('#bign');await W(200);ok('перегляд гортається',a!==await g.getAttribute('#bigi','src'));await g.click('#bigx');
await g.click('#s-narb summary');await W(300);await g.screenshot({path:p.join(K,'k2.png')});
await g.click('[data-t=photo]');await W(600);await g.screenshot({path:p.join(K,'k3.png')});ok('8 фототочок',await ev(()=>document.querySelectorAll('#views .card').length)===8);
await g.click('[data-m=v-neuf]');await W(500);await g.screenshot({path:p.join(K,'k4.png')});ok('мапа відкрита',!(await ev(()=>document.body.classList.contains('look'))));
const bx=await g.locator('#map').boundingBox();await g.click('[data-t=route]');await g.mouse.click(bx.x+bx.width/2,bx.y+bx.height/2);await W(300);ok('дотик по синій точці',await g.isVisible('#t-photo'));
await g.click('#gps');await W(900);await g.click('[data-t=route]');ok('поруч місце для фото',/Новий міст/.test(await g.textContent('#near')));await g.screenshot({path:p.join(K,'k5.png')});
await g.click('[data-t=set]');await g.click('#dl [data-get]');await W(3500);ok('завантажено',/Збережено/.test(await g.textContent('#dl')));
await g.click('#lang');await W(900);ok('французька',/Carcassonne/.test(await g.textContent('#title'))&&/étapes sur 15/.test(await g.textContent('#plan')));
ok('французькою без кирилиці',await ev(()=>{const n=[];for(const s of['#stops','#views','#extras','#t-tips','#t-set','nav','#next'])if(/[а-яіїєґ]/i.test(document.querySelector(s).innerHTML))n.push(s);return n.length===0}));
await g.click('[data-t=route]');await g.click('#s-dame .play');ok('французький голос',await g.waitForFunction(()=>{const a=document.getElementById('au');return !a.error&&a.duration>30},null,{timeout:5000}).then(()=>true,()=>false));
await g.click('#lang');await W(900);ok('назад українською',(await g.textContent('#title'))==='Каркассон');
s.close();s.closeAllConnections();await g.reload();await W(1200);await g.click('[data-t=photo]');await W(600);ok('офлайн фото',await ev(()=>{const i=document.querySelector('#views img');return i&&i.naturalWidth>0}));
await b.close();process.exit()})().catch(e=>{console.log(e.message);process.exit(1)})
