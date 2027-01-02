#!/usr/bin/env python3
"""Фото з Wikimedia Commons: src/<id>.photos.json -> cities/<id>/photos/*.jpg і cities/<id>/photos.json
Запуск: python3 tools/photos.py <id> [тека-з-уже-завантаженими]
У src/<id>.photos.json для кожної зупинки: file (назва на Commons), c (підпис), a (автор), l (ліцензія), за потреби crop (частки: ліво, верх, право, низ).
Автора й ліцензію беріть із картки файлу, не з низу сторінки."""
import json,sys,re,time,io,subprocess,pathlib,urllib.parse
from PIL import Image
from turn import turn
R=pathlib.Path(__file__).resolve().parent.parent;cid=sys.argv[1];old=pathlib.Path(sys.argv[2]) if len(sys.argv)>2 else None
D=R/'cities'/cid;(D/'photos').mkdir(parents=True,exist_ok=True);out={}
for k,l in json.loads((R/'src'/f'{cid}.photos.json').read_text('utf-8')).items():
    out[k]=[]
    for i,p in enumerate(l,1):
        f=f'{k}-{i}.jpg';q=urllib.parse.quote(p['file']);t=D/'photos'/f
        if not t.exists():
            c=old and old/(re.sub(r'[^A-Za-z0-9]+','_',p['file'])[-90:]+'.jpg')
            if c and c.exists():b=c.read_bytes()
            else:
                with turn():b=subprocess.run(['curl','-sfL','-m','30','-A','audioguide-build/1.0',f'https://commons.wikimedia.org/wiki/Special:FilePath/{q}?width=960'],capture_output=True,check=True).stdout;time.sleep(1)
            m=Image.open(io.BytesIO(b)).convert('RGB')
            if 'crop' in p:m=m.crop([round(k*(m.width,m.height)[i%2]) for i,k in enumerate(p['crop'])])
            m.thumbnail((960,960));m.save(t,quality=76,optimize=True,progressive=True)
        out[k].append(dict(f=f,c=p['c'],a=p['a'],l=p['l'],u='https://commons.wikimedia.org/wiki/File:'+q))
(D/'photos.json').write_text(json.dumps(out,ensure_ascii=False,indent=1),encoding='utf-8',newline='\n');print(sum(map(len,out.values())),'фото')
