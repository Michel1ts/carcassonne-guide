#!/usr/bin/env python3
"""Озвучка міста голосом Piper (офлайн): src/<id>.json -> cities/<id>/audio/*.mp3
З ключем --fr французькою голосом Supertonic: src/<id>.fr.json -> cities/<id>/audio-fr/*.mp3
Французький голос — поле "voice" у src/<id>.fr.json: F1 або M1, по черзі між містами.
Запуск: python3 tools/voice.py <id> [id історій...]     Без списку озвучує все місто.
Голос береться з поля "voice" у src/<id>.json: lada (типово), mykyta, tetiana.
Неправильні наголоси виправляємо в tools/stress.json. Модель (близько 80 МБ) сама завантажиться в .work/."""
import sys,re,unicodedata,json,subprocess,tarfile,urllib.request,pathlib,multiprocessing as mp
import numpy as np,onnxruntime as ort,ukrainian_word_stress as u
from ukrainian_word_stress import stressify_
R=pathlib.Path(__file__).resolve().parent.parent;K=R/'.work';N='vits-piper-uk_UA-ukrainian_tts-medium'
SID=dict(lada=0,mykyta=1,tetiana=2);A='\u0301'
F=u.Stressifier(stress_symbol=A,on_ambiguity='skip',disambiguation='dictionary')
P=lambda w:w.replace('+',A)
X=json.loads((R/'tools/stress.json').read_text('utf-8'));CTX=X['context']
ONE={P(w).replace(A,''):P(w) for w in X['words'].split()}
NAM={P(w).replace(A,''):P(w) for w in X['names'].split()}
def model():
    d=K/N/'uk_UA-ukrainian_tts-medium.onnx'
    if not d.exists():
        K.mkdir(exist_ok=True);z=K/'voice.tar.bz2';print('Завантажую модель голосу…')
        urllib.request.urlretrieve(f'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{N}.tar.bz2',z)
        with tarfile.open(z) as t:t.extractall(K,filter='data')
        z.unlink()
    return d
sess=None
def load():
    global sess,M
    if sess:return
    so=ort.SessionOptions();so.intra_op_num_threads=1;d=model()
    sess=ort.InferenceSession(str(d),so);M=json.loads(pathlib.Path(str(d)+'.json').read_text('utf-8'))['phoneme_id_map']
def stress(t):
    for a,b in CTX: t=t.replace(a,P(b))
    out=[]
    def f(m):
        w=m.group()
        if A in w: return w
        if w in NAM: return NAM[w]
        l=w.lower()
        if l in ONE: return ONE[l]
        r=F(w)
        return r
    return re.sub(r"[^\W\d_]"+f"(?:[^\\W\\d_{A}]|{A})*(?:['’-][^\\W\\d_](?:[^\\W\\d_]|{A})*)*",f,t)
SR=22050;SR_FR=44100
def sent(t,sid,ls=1.08):
    t=unicodedata.normalize('NFD',t.lower().replace('’',"'").replace('«','').replace('»',''))
    t=t.replace('г\u0301','г')
    ids=[1,0]
    for c in t:
        if c in M: ids+=[M[c][0],0]
        else: print('skip',repr(c),file=sys.stderr)
    ids.append(2)
    a=sess.run(None,{'input':np.array([ids],np.int64),'input_lengths':np.array([len(ids)],np.int64),'scales':np.array([.5,ls,.6],np.float32),'sid':np.array([sid],np.int64)})[0].squeeze()
    return a/max(.01,np.abs(a).max())*.85
FV=None
def words_fr(t):
    """Цифри й римські числа словами: так голос не помиляється. Окремі «Le» і «Ce» — слова, не числа."""
    from num2words import num2words as n
    def rom(r):
        x=[dict(I=1,V=5,X=10,L=50,C=100)[c] for c in r]
        return sum(-v if v<w else v for v,w in zip(x,x[1:]+[0]))
    o=lambda k:n(k,lang='fr',to='ordinal')
    t=re.sub(r'\b([IVX]+|[IVXLC]{2,})(er|re|e|ème)\b',lambda m:{'er':'premier','re':'première'}.get(m[2]) or o(rom(m[1])),t)
    t=re.sub(r'(?<=[a-zéè] )([IVX]{2,}|V|X)\b',lambda m:n(rom(m[1]),lang='fr'),t)
    t=re.sub(r'(?<=[a-zéè] )I(?=[ ,.])','premier',t)
    t=re.sub(r'\b(\d+)(er|re|e|ème)\b',lambda m:{'er':'premier','re':'première'}.get(m[2]) or o(int(m[1])),t)
    t=re.sub(r'(\d)[ \u00a0\u202f](?=\d{3}\b)',r'\1',t)
    t=re.sub(r'(?<=[A-Za-z])(?=\d)',' ',t)
    return re.sub(r'\d+(?:,\d+)?',lambda m:n(float(m[0].replace(',','.')) if ',' in m[0] else int(m[0]),lang='fr'),t)
def sent_fr(t,v):
    """Французька: Supertonic 3, голоси F1–F5 жіночі, M1–M5 чоловічі. Модель (близько 400 МБ) завантажиться сама."""
    global FV
    from supertonic import TTS
    if not FV:FV=TTS(model='supertonic-3',auto_download=True,intra_op_num_threads=1)
    w,_=FV.synthesize(words_fr(t),voice_style=FV.get_voice_style(v),lang='fr',speed=1.0)
    a=np.asarray(w,np.float32).squeeze();return a/max(.01,np.abs(a).max())*.85
def speak(t,sid):
    fr=isinstance(sid,str);sr=SR_FR if fr else SR
    if not fr:load()
    out=[np.zeros(sr//4)]
    for par in t.strip().split('\n'):
        for x in re.split(r'(?<=[.!?])\s+(?=[^\s!?:;»])',par.strip()):
            if x: out+=[sent_fr(x,sid) if fr else sent(stress(x),sid),np.zeros(int(sr*(.12 if fr else .38)))]
        out.append(np.zeros(int(sr*.4)))
    return np.concatenate(out).astype(np.float32)
def go(x):
    o,t,sid=x;a=speak(t,sid);sr=SR_FR if isinstance(sid,str) else SR
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af','loudnorm=I=-16:TP=-1.5','-ar',str(sr),'-b:a','56k' if sr>SR else '48k',o],input=a.tobytes(),check=True)
    return pathlib.Path(o).stem,round(len(a)/sr)
if __name__=='__main__':
    fr='--fr' in sys.argv;cid,*only=[a for a in sys.argv[1:] if a!='--fr'];c=json.loads((R/'src'/f'{cid}.json').read_text('utf-8'))
    D=R/'cities'/cid/('audio-fr' if fr else 'audio');D.mkdir(parents=True,exist_ok=True);sid=SID[c.get('voice','lada')];fr or model()
    J=[(s['id'],s['t']) for s in c['stops']+c['extras']]+[('hello',c['hello'])]
    if fr:f=json.loads((R/'src'/f'{cid}.fr.json').read_text('utf-8'));sid=f.get('voice','F1');sent_fr('Bonjour.',sid);J=[(i,x['t']) for k in('stops','extras') for i,x in f[k].items()]+[('hello',f['hello'])]
    J=sorted([(str(D/(i+'.mp3')),t,sid) for i,t in J if not only or i in only],key=lambda x:-len(x[1]))
    with mp.get_context('spawn').Pool(min(4,mp.cpu_count(),len(J))) as p:
        for r in p.imap_unordered(go,J,chunksize=1):print(*r,'с',flush=True)
