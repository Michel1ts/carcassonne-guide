#!/usr/bin/env python3
"""Офлайн-мапа міста з Overture Maps (відкриті дані на основі OpenStreetMap): src/<id>.json (bbox, origin) -> cities/<id>/map.json
Потрібно: pip install pyarrow shapely.  Запуск: python3 tools/map.py <id> [випуск, напр. 2026-12-16.0]"""
import json,sys,os,math,re,pathlib
import pyarrow.fs as fs,pyarrow.dataset as ds,pyarrow.compute as pc
from shapely import from_wkb
from shapely.ops import transform,unary_union
from shapely.geometry import box
R=pathlib.Path(__file__).resolve().parent.parent;C=json.loads((R/'src'/f'{sys.argv[1]}.json').read_text('utf-8'))
x0,y0,x1,y1=C['bbox'];O=C['origin'];kx=111320*math.cos(math.radians(O[0]));ky=110574;B='overturemaps-us-west-2/release/'
S3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or None)
rel=sys.argv[2] if len(sys.argv)>2 else sorted(i.base_name for i in S3.get_file_info(fs.FileSelector(B.rstrip('/'))) if i.type==fs.FileType.Directory)[-1]
F=(pc.field('bbox','xmin')<x1)&(pc.field('bbox','xmax')>x0)&(pc.field('bbox','ymin')<y1)&(pc.field('bbox','ymax')>y0)
def L(theme,t):
    d=ds.dataset(f'{B}{rel}/theme={theme}/type={t}',filesystem=S3,format='parquet')
    for r in d.to_table(columns=[c for c in('geometry','names','class','subtype') if c in d.schema.names],filter=F).to_pylist():
        yield dict(n=(r.get('names') or {}).get('primary'),c=r.get('class'),s=r.get('subtype')),from_wkb(r['geometry'])
def loc(g,tol):return transform(lambda x,y,z=None:((x-O[1])*kx,-(y-O[0])*ky),g).simplify(tol)
def rings(g):
    if hasattr(g,'geoms'):return [r for q in g.geoms for r in rings(q)]
    if g.geom_type=='Polygon':return [list(g.exterior.coords)]+[list(i.coords) for i in g.interiors]
    return [list(g.coords)] if g.geom_type=='LineString' else []
flat=lambda g:[[round(v,1) if abs(v)<600 else round(v) for p in r for v in p[:2]] for r in rings(g)]
M={k:[] for k in('roads','paths','buildings','walls','towers','lices','water','river','green','names')};seen=set();mid=lambda g:[round(v) for v in loc(g,1).centroid.coords[0]]
for x,g in L('transportation','segment'):
    if x['s']!='road':continue
    big=x['c'] in('residential','secondary','tertiary','primary','unclassified','living_street','pedestrian')
    if x['c'] in('service','unknown') and g.length<.0004:continue
    M['roads' if big else 'paths']+=flat(loc(g,1))
    if x['n'] and x['n'] not in seen and big and g.length>.0004:
        seen.add(x['n']);p=loc(g,1).interpolate(.5,normalized=True);M['names'].append([round(p.x),round(p.y),x['n']])
for x,g in L('buildings','building'):
    l=loc(g,1.2)
    if l.area>45:M['buildings']+=flat(l)
for x,g in L('base','infrastructure'):
    if x['c'] in('city_wall','defensive') and g.geom_type!='Point':
        # замкнений мур із порожниною всередині малюємо контуром
        if x['c']=='city_wall' and g.geom_type=='Polygon':M['lices']+=flat(loc(g,.4));continue
        M['towers' if 'Polygon' in g.geom_type else 'walls']+=flat(loc(g,.4))
        if x['n']:M['names'].insert(0,mid(g)+[x['n']])
    if x['c']=='toilets':M['names'].insert(0,mid(g)+['WC'])
    if x['c']=='parking' and x['n']:M['names'].append(mid(g)+['P '+x['n']])
# Полігони води накладаються (порт і море), а застосунок заливає за парністю: об'єднуємо, інакше спільна частина зникає
W=[];cut=box(x0-.01,y0-.01,x1+.01,y1+.01)
for x,g in L('base','water'):
    if x['c']=='swimming_pool':continue
    if 'Polygon' in g.geom_type:W.append(g.buffer(0).intersection(cut))
    elif x['c'] in('canal','river'):M['river']+=flat(loc(g,2))
if W:M['water']=flat(loc(unary_union(W),2))
for x,g in L('base','land_use'):
    if x['c'] in('grass','park','garden','meadow','vineyard','cemetery') and 'Polygon' in g.geom_type:M['green']+=flat(loc(g,2))
D=R/'cities'/C['id'];D.mkdir(parents=True,exist_ok=True);(D/'map.json').write_text(json.dumps(M,ensure_ascii=False,separators=(',',':')),encoding='utf-8',newline='\n')
print(rel,{k:len(v) for k,v in M.items()})
