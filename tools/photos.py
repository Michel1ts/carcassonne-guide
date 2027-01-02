#!/usr/bin/env python3
"""Фото з Wikimedia Commons: src/<id>.photos.json -> cities/<id>/photos/*.jpg і cities/<id>/photos.json
Запуск: python3 tools/photos.py <id> [тека-з-уже-завантаженими] [--have]     --have: нічого не завантажувати, зібрати лише готові
У src/<id>.photos.json для кожної зупинки: file (назва на Commons), c (підпис), a (автор), l (ліцензія), за потреби crop (частки: ліво, верх, право, низ).
Автора й ліцензію беріть із картки файлу, не з низу сторінки."""
import json,sys,re,time,io,hashlib,subprocess,pathlib,urllib.parse
from PIL import Image
from turn import turn
R=pathlib.Path(__file__).resolve().parent.parent;have='--have' in sys.argv;A=[a for a in sys.argv[1:] if a!='--have'];cid=A[0];old=pathlib.Path(A[1]) if len(A)>1 else None
def fetch(name):
    """Пряма адреса мініатюри: один запит замість кількох переспрямувань. На 429 чекаємо дедалі довше й пробуємо ще."""
    n=name.replace(' ','_');h=hashlib.md5(n.encode()).hexdigest();q=urllib.parse.quote(n);B='https://upload.wikimedia.org/wikipedia/commons/'
    U=[f'{B}thumb/{h[0]}/{h[:2]}/{q}/960px-{q}',f'{B}{h[0]}/{h[:2]}/{q}']   # друге — оригінал, якщо він вужчий за 960
    for w in(1,10,20,40,60,90,0):
        with turn():
            b,_,c=subprocess.run(['curl','-sL','-m','60','-A','audioguide-build/1.0','-w','\n%{http_code}',U[0]],capture_output=True).stdout.rpartition(b'\n');time.sleep(10)   # стільки просить Retry-After
        if c==b'200':return b
        if c in(b'400',b'404') and len(U)>1:U.pop(0);continue
        if c!=b'429':break
        time.sleep(w)
    sys.exit(f'не вдалося {c.decode()} {U[0]}. Запустіть ще раз: готові фото не завантажуються повторно.')
D=R/'cities'/cid;(D/'photos').mkdir(parents=True,exist_ok=True);out={}
for k,l in json.loads((R/'src'/f'{cid}.photos.json').read_text('utf-8')).items():
    out[k]=[]
    for i,p in enumerate(l,1):
        f=f'{k}-{i}.jpg';q=urllib.parse.quote(p['file']);t=D/'photos'/f
        if not t.exists():
            if have:print('ще немає',f);continue
            c=old and old/(re.sub(r'[^A-Za-z0-9]+','_',p['file'])[-90:]+'.jpg')
            if c and c.exists():b=c.read_bytes()
            else:
                b=fetch(p['file'])
            m=Image.open(io.BytesIO(b)).convert('RGB')
            if 'crop' in p:m=m.crop([round(k*(m.width,m.height)[i%2]) for i,k in enumerate(p['crop'])])
            m.thumbnail((960,960));m.save(t,quality=76,optimize=True,progressive=True)
        out[k].append(dict(f=f,c=p['c'],a=p['a'],l=p['l'],u='https://commons.wikimedia.org/wiki/File:'+q))
(D/'photos.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf-8',newline='\n');print(sum(map(len,out.values())),'фото')
