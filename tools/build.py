#!/usr/bin/env python3
"""Збирає місто: src/<id>.json + map.json + photos/ + audio/ -> cities/<id>/{city,files}.json і cities/index.json
Запуск: python3 tools/build.py            (усі міста)"""
import json,hashlib,subprocess,pathlib,sys
R=pathlib.Path(__file__).resolve().parent.parent
def dur(f):return round(float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(f)])))
index,bad=[],[]
for p in sorted(x for x in (R/'src').glob('*.json') if '.photos' not in x.name):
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
    want=['city.json','map.json','audio/hello.mp3']+[f'audio/{i}.mp3' for i in ids]+[f"photos/{q['f']}" for s in c['stops']+vs for q in s['photos']]
    files=[]
    for w in want:
        f=D/w
        if not f.exists():bad.append(f"{c['id']}: немає {w}");continue
        b=f.read_bytes();files.append(dict(p=w,b=len(b),h=hashlib.sha256(b).hexdigest()[:10]))
    ver=hashlib.sha256(''.join(f['p']+f['h'] for f in files).encode()).hexdigest()[:10];size=sum(f['b'] for f in files)
    (D/'files.json').write_text(json.dumps(dict(version=ver,bytes=size,files=files)),encoding='utf-8',newline='\n')
    cov=ph.get(c.get('cover'),[])
    index.append(dict(id=c['id'],name=c['name'],region=c['region'],blurb=c['blurb'],stops=len(c['stops']),hours=c['hours'],cover=f"photos/{cov[0]['f']}" if cov else None,version=ver,bytes=size))
    print(c['name'],f'{size/1048576:.1f} МБ',len(files),'файлів')
(R/'cities/index.json').write_text(json.dumps(index,ensure_ascii=False,indent=1),encoding='utf-8',newline='\n')
print('\n'.join('УВАГА '+b for b in bad))
