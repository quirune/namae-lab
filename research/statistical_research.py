"""Non-phonetic five-question research model using held-out Wikidata aggregate data.
No person IDs or full names are stored. Test fold is excluded from all fitted probabilities.
The existing candidate dictionary is used only as an inventory, not for frequency weights.
"""
from __future__ import annotations
import argparse, collections, csv, gzip, hashlib, json, math, re, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from common import ROOT, RAW, DERIVED, ERAS, normalize, valid
from orthography import spelling_features
NS='{http://www.w3.org/2005/sparql-results#}'
YEARS=[1960,1970,1980,1990,2000,2005,2010,2015,2020]
GENDERS={'Q6581097':0,'Q6581072':1}
WRITING=['かなのみ','漢字1文字','漢字2文字','漢字3文字以上','漢字とかな']
THEME=['自然・季節','人柄・願い','両方','その他・特になし']
def parse(path):
    with open(path,'rb') as f: start=f.read(150)
    if start.lstrip().startswith(b'<?xml') or start.lstrip().startswith(b'<sparql'):
        for _,el in ET.iterparse(path,events=('end',)):
            if el.tag==NS+'result':
                yield {b.attrib['name']:list(b)[0].text for b in el};el.clear()
    else:
        with open(path,encoding='utf-8') as f:
            reader=csv.DictReader(f)
            if not reader.fieldnames or not {'yearband','gender','reading','month','fold','count'}.issubset(reader.fieldnames):raise ValueError('Unexpected or failed query response: '+str(path))
            yield from reader
def get_context(r):
    try:
        y=int(float(r['yearband']));g=GENDERS[r['gender'].split('/')[-1]];m=int(r['month'])-1
        n=normalize(r['reading']);c=int(r['count'])
        if not valid(n) or m not in range(12) or c<=0:return None
        return min(YEARS.index(y),8) if y in YEARS else 8,g,m,n,c,r['fold']
    except (KeyError,ValueError,TypeError):return None
def spelling_profile(s):
    f=spelling_features(s,{})
    k=f['kanji_count'];sc=f['script']
    w=0 if k=='0文字' else 4 if sc=='漢字とかな' else 1 if k=='1文字' else 2 if k=='2文字' else 3
    t=2 if f['nature']=='ある' and f['virtue']=='ある' else 0 if f['nature']=='ある' else 1 if f['virtue']=='ある' else 3
    return w,t
def load_model(key):
    docs=ROOT.parent/'docs';raw=docs/(key+'.json')
    if raw.exists():return json.loads(raw.read_text())
    manifest=json.loads((docs/'data/manifest.json').read_text())
    return json.loads(gzip.decompress(b''.join((docs/p).read_bytes() for p in manifest[key])))
def inventory():return load_model('model')['names']
def read_month(path,names):
    ix={n:i for i,n in enumerate(names)};arr=np.zeros((9,2,12,len(names)),np.float32);tests=collections.Counter();audit=collections.Counter()
    for r in parse(path):
        ctx=get_context(r)
        if ctx is None:continue
        e,g,m,n,c,fold=ctx;audit[fold]+=c;audit[fold+'_cells']+=1
        if fold=='train':
            if n in ix:arr[e,g,m,ix[n]]+=c
        elif fold=='test':tests[e,g,m,n]+=c
    return arr,tests,audit
def read_spell(path,names):
    ix={n:i for i,n in enumerate(names)};joint=np.zeros((2,len(names),len(WRITING),len(THEME)),np.float32);tests=collections.Counter();audit=collections.Counter()
    for r in parse(path):
        ctx=get_context(r)
        if ctx is None or not r.get('spelling'):continue
        e,g,m,n,c,fold=ctx;w,t=spelling_profile(r['spelling']);audit[fold]+=c;audit[fold+'_cells']+=1
        if fold=='train':
            if n in ix:joint[g,ix[n],w,t]+=c
        elif fold=='test':tests[e,g,m,n,w,t]+=c
    return joint,tests,audit
def prior(train):
    # Hierarchical cohort model: nearby cohorts, same-gender overall, and non-zero floor.
    cohorts=train.sum(axis=2); result=np.empty_like(cohorts)
    for e,y in enumerate(YEARS):
        for g in range(2):
            local=cohorts[e,g];total=local.sum();global_=cohorts[:,g].sum(axis=0);global_/=max(global_.sum(),1)
            weights=np.exp(-.5*((np.array(YEARS)-y)/10)**2);weights[e]=0
            normal=cohorts[:,g].sum(axis=1)
            near=(cohorts[:,g]*(weights*np.minimum(1,normal/300)/np.maximum(normal,1))[:,None]).sum(axis=0)
            near=near/max(near.sum(),1e-8)
            # shrink amount set in advance; sparse modern cohorts borrow from adjacent cohorts
            n0=1200
            result[e,g]=(local+n0*(.85*near+.14*global_+.01/len(local)))/(total+n0)
    return result
def month_factor(train,mode):
    e,g,m,n=train.shape;out=np.ones_like(train)
    if mode=='none':return out
    for ei,y in enumerate(YEARS):
        for gi in range(2):
            local=train[ei,gi];bg=train[:,gi].sum(axis=(0,2));bg=(bg+1)/(bg.sum()+12)
            w=np.exp(-.5*((np.array(YEARS)-y)/18)**2);w[ei]=0
            pool=(train[:,gi]*w[:,None,None]).sum(axis=0)
            # Hierarchical shrinkage: small cell counts imply little evidence.
            if mode=='pooled':pool=train[:,gi].sum(axis=0);local=pool*0
            pooled=(pool+36*bg[:,None])/(pool.sum(axis=0)+36)
            prob=(local+24*pooled)/(local.sum(axis=0)+24)
            # Weakening seasonal evidence helps when the Wikidata proxy is biased.
            temper={'pooled':.75,'local':1.,'tempered':.5}[mode]
            out[ei,gi]=(prob/bg[:,None])**temper
    return out
def spell_probs(names,observed):
    # Independent dictionary feature probabilities used only as a sparse-name fallback.
    o=load_model('orthography')['distribution']
    prior=np.zeros_like(observed)
    for i,n in enumerate(names):
        d=o.get(n)
        if not d:
            p=np.ones((5,4),dtype=np.float32)/20
        else:
            script=dict(d[0]);cnt=dict(d[1]);pn=dict(d[4]).get('ある',0);pv=dict(d[5]).get('ある',0)
            mix=script.get('漢字とかな',0);kana=cnt.get('0文字',0)
            w=np.array([kana,cnt.get('1文字',0),cnt.get('2文字',0),cnt.get('3文字',0)+cnt.get('4文字以上',0),0.])
            w[1:4]*=max(0,1-kana-mix)/max(w[1:4].sum(),1e-8);w[4]=mix
            t=np.array([pn*(1-pv),(1-pn)*pv,pn*pv,(1-pn)*(1-pv)])
            p=np.outer(w,t);p[0,:]=0;p[0,3]=kana
            p/=max(p.sum(),1e-8)
        prior[:,i]=.9*p+.1/20
    return (observed+8*prior)/(observed.sum(axis=(2,3),keepdims=True)+8)
def score(tests,names,probs,rare,profile=None,steps=3):
    grouped=collections.defaultdict(collections.Counter)
    for key,c in tests.items():
        e,g,m,n,*rest=key
        group=(e,g,m if steps>=3 else -1,*rest[:max(0,steps-3)])
        grouped[group][n]+=c
    stats=collections.Counter()
    by_era=collections.defaultdict(collections.Counter)
    for group,counts in grouped.items():
        e,g,m,*rest=group
        p=probs[e,g] if m<0 else probs[e,g,m]
        if rest and profile is not None:
            w=rest[0]
            p=p*(profile[g,:,w].sum(axis=1) if len(rest)==1 else profile[g,:,w,rest[1]])
        idx=np.argpartition(p,-5)[-5:]
        idx=idx[np.argsort(-p[idx],kind='stable')]
        top=[names[i] for i in idx]
        for n,c in counts.items():
            for s in (stats,by_era[e]):
                s['total']+=c;s['top1']+=c*(n==top[0]);s['top5']+=c*(n in top)
                if rare.get(n,0)<=5:s['rareTotal']+=c;s['rareTop1']+=c*(n==top[0]);s['rareTop5']+=c*(n in top)
    return {**stats,'byEra':{str(k):dict(v) for k,v in by_era.items()}}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--month',required=True);ap.add_argument('--spelling');args=ap.parse_args()
    names=[n for n,w in inventory()]
    train,tests,audit=read_month(args.month,names);print('month',dict(audit),flush=True)
    freq=dict(zip(names,train.sum(axis=(0,1,2))))
    pri=prior(train);report={'source':'Wikidata CC0; observed month precision >=10, Japanese nationality, Japanese kana, gender; entity QID ending 8/9 test; observations not unique-person counts','audit':dict(audit),'candidates':len(names),'all_month':{},'paired':{}}
    for mode in ['none','pooled','local','tempered']:
        probs=pri[:,:,None,:]*month_factor(train,mode)
        report['all_month'][mode]=score(tests,names,probs,freq,steps=3)
        print('month',mode,{k:v for k,v in report['all_month'][mode].items() if k!='byEra'},flush=True)
    if args.spelling:
        joint,paired,sa=read_spell(args.spelling,names);print('spelling',dict(sa),flush=True)
        report['paired_audit']=dict(sa);profile=spell_probs(names,joint)
        for mode in ['none','tempered','local']:
            probs=pri[:,:,None,:]*month_factor(train,mode)
            for step in [3,4,5]:
                key=f'{mode}_{step}';report['paired'][key]=score(paired,names,probs,freq,profile,step)
                print('paired',key,{k:v for k,v in report['paired'][key].items() if k!='byEra'},flush=True)
    DERIVED.mkdir(exist_ok=True,parents=True)
    (DERIVED/'statistical_benchmark.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
