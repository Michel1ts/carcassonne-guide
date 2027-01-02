#!/usr/bin/env python3
"""Пошук фото на Wikimedia Commons. Збирає аркуш мініатюр і картки: автор, ліцензія, координати зйомки.
Запуск: python3 tools/find.py "Category:Views of Carcassonne" ["File:Назва.jpg" ...] [--max 24] [--out find]
Результат: .work/find.jpg (номери на фото) і .work/find.json; --out міняє назву, щоб шукати для кількох міст одночасно. Commons обмежує частоту, тому працюємо повільно."""
import sys,re,html,json,time,io,subprocess,pathlib,urllib.parse
from PIL import Image,ImageDraw
from turn import turn
R=pathlib.Path(__file__).resolve().parent.parent;K=R/'.work';K.mkdir(exist_ok=True)
a=sys.argv[1:];mx=24;name='find'
if '--out' in a:i=a.index('--out');name=a[i+1];del a[i:i+2]
if '--max' in a:i=a.index('--max');mx=int(a[i+1]);del a[i:i+2]
def get(u):
    for k in range(3):
        with turn():b,_,c=subprocess.run(['curl','-sL','-m','25','-A','audioguide-build/1.0','-w','\n%{http_code}',u],capture_output=True).stdout.rpartition(b'\n')
        if c==b'200':return b
        time.sleep(8)
    print('не вдалося',c.decode(),u,file=sys.stderr);return b''
page=lambda n:html.unescape(get('https://commons.wikimedia.org/wiki/'+urllib.parse.quote(n)).decode('utf-8','replace'))
tx=lambda s:re.sub(r'\s+',' ',re.sub('<[^>]+>',' ',s)).strip()
F=[]
for n in a:
    if n.startswith('Category:'):
        b=page(n);F+=[urllib.parse.unquote(x).replace(' ','_') for x in re.findall(r'File:([^"&?#<>]+?\.jpe?g)"',b,re.I)]
        print(n,'підкатегорії:',sorted({urllib.parse.unquote(x) for x in re.findall(r'href="/wiki/Category:([^"]+)"',b)})[:30])
    else:F.append(n.removeprefix('File:').replace(' ','_'))
F=list(dict.fromkeys(F));print('усього фото:',len(F),'беремо:',min(mx,len(F)));F=F[:mx];O=[];W=Image.new('RGB',(1800,215*((len(F)+5)//6)));d=ImageDraw.Draw(W)
for i,n in enumerate(F):
    b=re.sub(r'(?s)<style.*?</style>','',page('File:'+n));cell=lambda k:(lambda m:tx(m[1]) if m else '')(re.search(rf'(?s)id="fileinfotpl_{k}".*?</td>\s*<td[^>]*>(.*?)</td>',b))
    g=re.search(r'params=([\d.]+)_([NS])_0*([\d.]+)_([EW])',b)
    r=dict(i=i,file=n,a=cell('aut')[:70],l=' / '.join(dict.fromkeys(tx(x) for x in re.findall(r'(?s)class="licensetpl_short"[^>]*>(.*?)</span>',b))),d=cell('desc')[:160],geo=[float(g[1])*(1 if g[2]=='N' else -1),float(g[3])*(1 if g[4]=='E' else -1)] if g else None)
    O.append(r);print(i,n,'|',r['a'],'|',r['l'],'|',r['geo'],'|',r['d'][:80],flush=True)
    q=get('https://commons.wikimedia.org/wiki/Special:FilePath/'+urllib.parse.quote(n)+'?width=330')
    try:m=Image.open(io.BytesIO(q)).convert('RGB');m.thumbnail((296,211));W.paste(m,(i%6*300,i//6*215))
    except Exception:pass
    d.rectangle((i%6*300,i//6*215,i%6*300+26,i//6*215+16),fill='yellow');d.text((i%6*300+5,i//6*215+3),str(i),fill='black');time.sleep(1.5)
W.save(K/f'{name}.jpg',quality=85);(K/f'{name}.json').write_text(json.dumps(O,ensure_ascii=False,indent=1),encoding='utf-8')
