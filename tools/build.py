#!/usr/bin/env python3
"""Збирає місто: src/<id>.json + map.json + photos/ + audio/ -> cities/<id>/{city,files}.json і cities/index.json
Якщо є src/<id>.fr.json, додає французьку версію: city.fr.json і audio-fr/.
Запуск: python3 tools/build.py            (усі міста)"""
import json,hashlib,subprocess,pathlib,sys,urllib.parse
R=pathlib.Path(__file__).resolve().parent.parent
def dur(f):return round(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(f)])))
index,bad=[],[]
def french(c,out,f,D):
    """Накладає переклад на зібране місто: місця, фото й посилання спільні, тексти французькі."""
    o=json.loads(json.dumps(out));cid=c['id'];o['name']=f['name'];cap=f.get('photos',{})
    def miss(w):bad.append(f'{cid}: немає французькою {w}')
    for part,keys in(('stops',('n','tease','tip','nxt','t','price')),('extras',('n','t')),('views',('n','see','when','how'))):
        for s in o.get(part,[]):
            q=f.get(part,{}).get(s['id'],{})
            for k in keys:
                if k not in s:continue
                if q.get(k):s[k]=q[k]
                else:miss(f"{s['id']}.{k}")
            for p in s.get('photos',[]):
                n=urllib.parse.unquote(p['u'].split('/File:',1)[1])
                if n in cap:p['c']=cap[n]
                else:miss(f'підпису {n}')
            if part!='views':
                s.pop('dur',None);a=D/'audio-fr'/(s['id']+'.mp3')
                if a.exists():s['dur']=dur(a)
                else:miss(f"озвучки {s['id']}")
    if len(f['tips'])!=len(c['tips']):miss('частини порад')
    o['tips']=f['tips'];return o
for p in sorted(x for x in (R/'src').glob('*.json') if x.stem.count('.')==0):
    c=json.loads(p.read_text('utf-8'));D=R/'cities'/c['id'];ph=json.loads((D/'photos.json').read_text('utf-8')) if (D/'photos.json').exists() else {}
    ids=[s['id'] for s in c['stops']+c['extras']]
    if len(set(ids))!=len(ids):bad.append(f"{c['id']}: повторюються id")
    x0,y0,x1,y1=c['bbox']
    for s in c['stops']+c['extras']:
        a=D/'audio'/(s['id']+'.mp3')
        if a.exists():s['dur']=dur(a)
        else:bad.append(f"{c['id']}: немає озвучки {s['id']}")
        if 'lat' in s:
            s['photos']=ph.get(s['id'],[])
            if not s['photos']:bad.append(f"{c['id']}: немає фото {s['id']}")
            if not(x0<s['lon']<x1 and y0<s['lat']<y1):bad.append(f"{c['id']}: {s['id']} поза мапою")
    vs=c.get('views',[])
    if len({s['id'] for s in vs}|set(ids))!=len(vs)+len(ids):bad.append(f"{c['id']}: повторюються id фототочок")
    for s in vs:
        s['photos']=ph.get(s['id'],[])
        if not s['photos']:bad.append(f"{c['id']}: немає фото {s['id']}")
        if not s.get('far') and not(x0<s['lon']<x1 and y0<s['lat']<y1):bad.append(f"{c['id']}: фототочка {s['id']} поза мапою, додайте far")
    out={k:c[k] for k in('id','name','core','origin','stops','views','extras','tips') if k in c}
    (D/'city.json').write_text(json.dumps(out,ensure_ascii=False,indent=0),encoding='utf-8',newline='\n')
    fp=R/'src'/f"{c['id']}.fr.json";fr=json.loads(fp.read_text('utf-8')) if fp.exists() else None
    if fr:(D/'city.fr.json').write_text(json.dumps(french(c,out,fr,D),ensure_ascii=False,indent=0),encoding='utf-8',newline='\n')
    else:bad.append(f"{c['id']}: немає французького перекладу")
    want=['city.json','map.json','audio/hello.mp3']+[f'audio/{i}.mp3' for i in ids]+[f"photos/{q['f']}" for s in c['stops']+vs for q in s['photos']]+(['city.fr.json','audio-fr/hello.mp3']+[f'audio-fr/{i}.mp3' for i in ids] if fr else [])
    files=[]
    for w in want:
        f=D/w
        if not f.exists():bad.append(f"{c['id']}: немає {w}");continue
        b=f.read_bytes();files.append(dict(p=w,b=len(b),h=hashlib.sha256(b).hexdigest()[:10]))
    ver=hashlib.sha256(''.join(f['p']+f['h'] for f in files).encode()).hexdigest()[:10];size=sum(f['b'] for f in files)
    (D/'files.json').write_text(json.dumps(dict(version=ver,bytes=size,files=files)),encoding='utf-8',newline='\n')
    cov=ph.get(c.get('cover'),[]) or next((l for l in ph.values() if l),[])
    index.append(dict(id=c['id'],name=c['name'],region=c['region'],blurb=c['blurb'],stops=len(c['stops']),hours=c['hours'],cover=f"photos/{cov[0]['f']}" if cov else None,version=ver,bytes=size,**({'fr':{k:fr[k] for k in('name','region','blurb')}} if fr else {})))
    print(c['name'],f'{size/1048576:.1f} МБ',len(files),'файлів')
(R/'cities/index.json').write_text(json.dumps(index,ensure_ascii=False,indent=1),encoding='utf-8',newline='\n')
print('\n'.join('УВАГА '+b for b in bad))
