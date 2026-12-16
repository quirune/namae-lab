"""Seven-question prototype, with joint spelling detail. No evaluation data exported."""
from __future__ import annotations
import argparse, collections, gzip, json, math, random
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from common import RAW, ERAS, ROOT
from orthography import spelling_forms, unpack
from statistical_research import spelling_profile
from joint_inference import MORE_THEMES, raw_eval, open_table
from monthly_rank_probe import extract
M=4096; W=5*M
SETS=[set(s) for _,s in MORE_THEMES]
def basekey(s):
    return spelling_profile(s)[0]*M+sum(1<<i for i,z in enumerate(SETS) if any(c in z for c in s))
def kanji_data():
    return {x['literal']:x['misc'] for x in unpack(RAW/'kanjidic2.tgz')['characters']}
def details(s,kd):
    chars=[c for c in s if '\u3400'<=c<='\u9fff' or '\U00020000'<=c<='\U000323af' or c in '々〆']
    if not chars:return 0,0
    # Classification is a proxy for easy subjective answers, NOT measured user judgments.
    a=[(kd.get(c,{}).get('strokeCounts') or [10])[0]>10 for c in chars]
    b=[(kd.get(c,{}).get('frequency') or 3000)>1500 for c in chars]
    def cat(z):return 1 if not any(z) else 3 if all(z) else 2
    return cat(a),cat(b)
def new_key(s,kd):
    a,b=details(s,kd);return basekey(s)+W*(a+4*b)
def packed(docs,key):
    man=json.loads((docs/'data/manifest.json').read_text())
    return json.loads(gzip.decompress(b''.join((docs/p).read_bytes() for p in man[key])))
def build(docs):
    names=[n for n,_ in packed(docs,'model')['names']]
    rows=open_table();forms,counts=spelling_forms();kd=kanji_data()
    extra=collections.defaultdict(collections.Counter)
    for y,g,n,s,c,p in rows:forms[n].add(s);extra[n][s]+=c
    profiles={}
    for n in names:
        dist=collections.Counter()
        for s in forms.get(n,set()):
            w=1+min(20,math.sqrt(counts[n][s]))+3*math.sqrt(extra[n][s])
            dist[new_key(s,kd)]+=w
        if n not in forms.get(n,set()):dist[0]+=.12
        if not dist:dist[0]=1
        total=sum(dist.values());profiles[n]=[[k,round(v/total,8)] for k,v in sorted(dist.items())]
    by=collections.defaultdict(collections.Counter)
    for y,g,n,s,c,share in rows:by[y,g][n,new_key(s,kd)]+=share
    boost=collections.defaultdict(dict)
    for e,(_,_,center) in enumerate(ERAS):
        for g in range(2):
            ww=[(y,math.exp(-.5*((y-center)/3.5)**2)) for y in range(2004,2019) if (y,g) in by]
            total=sum(w for y,w in ww);joint=collections.Counter()
            st=math.exp(-.5*(max(2004-center,center-2018,0)/7)**2)
            for y,w in ww:
                for nk,v in by[y,g].items():joint[nk]+=v*w/total*st
            mass=sum(joint.values());scale=min(2,.45/max(mass,1e-10))
            # Match existing model's total prior mass exactly, within rounding.
            oldmass=packed_joint['prior_mass'][e*2+g]
            scale=oldmass/mass if mass else 0
            for (n,k),v in joint.items():
                if v>1e-12:boost[n].setdefault(str(e*2+g),[]).append([k,round(v*scale,10)])
    return names,kd,{'profiles':profiles,'joint_boost':dict(boost),'features':['complexity','kanji_familiarity'],'source':'KANJIDIC2 strokeCounts and frequency; derived joint aggregates from same sources as joint model.'}
def sparse(names,by):
    indptr=[0];inds=[];vals=[]
    for n in names:
        for k,v in by.get(n,[]):inds.append(k);vals.append(v)
        indptr.append(len(inds))
    return csr_matrix((np.array(vals,np.float32),np.array(inds,np.int32),np.array(indptr,np.int32)),shape=(len(names),W*16))
def context(docs,names,detail):
    model=packed(docs,'model');seasonal=packed(docs,'seasonal')
    ct=np.array([seasonal['rows'].get(n,[[0]*18,[0]*24])[0] for n in names],np.float64).T.reshape(9,2,-1)
    mt=np.array([seasonal['rows'].get(n,[[0]*18,[0]*24])[1] for n in names],np.float64).T.reshape(2,12,-1)
    old=np.array([x[1] for x in model['names']],np.float64).T.reshape(9,2,-1)
    from statistical_research import prior
    train=ct[:,:,None,:];base=prior(train);tail=packed_joint['tail'];alpha=packed_joint['alpha']
    base=np.maximum(1e-15,(1-tail)*base+tail*old)**alpha;base/=base.sum(axis=2,keepdims=True);base*=1-np.array(packed_joint['prior_mass']).reshape(9,2,1)
    bg=(mt.sum(axis=2)+1);bg/=bg.sum(axis=1,keepdims=True)
    season=((mt+36*bg[:,:,None])/(mt.sum(axis=1,keepdims=True)+36)/bg[:,:,None])**.75
    matrix=sparse(names,detail['profiles'])
    js={i:sparse(names,{n:v.get(str(i),[]) for n,v in detail['joint_boost'].items()}) for i in range(18)}
    totals={i:np.asarray(j.sum(axis=1)).ravel() for i,j in js.items()}
    return base,season,matrix,js,totals
def test(rows,names,kd,ctx,freq,config):
    base,season,matrix,js,totals=ctx
    variant,err,*rare_mode=config
    grouped=collections.defaultdict(collections.Counter)
    for e,g,m,s,n,c in rows:
        w,t=divmod(basekey(s),M);a,b=details(s,kd)
        if variant=='complexity':b=-1
        elif variant=='familiarity':a=-1
        elif variant=='baseline':a=b=-1
        grouped[e,g,m,w,t,a,b][n]+=c
    noise=packed_joint['noise'];masks=np.arange(M);bits=np.array([x.bit_count() for x in range(M)])
    u=((1-noise)**(12-bits)*noise**bits).astype(np.float32)
    out=collections.Counter()
    for (e,g,m,w,t,a,b),ns in grouped.items():
        v=np.zeros(W*16,np.float32)
        for z in range(16):
            aa,bb=z%4,z//4
            factor=(1 if a<0 else 1-err if a==aa else err/3)*(1 if b<0 else 1-err if b==bb else err/3)
            v[z*W+w*M:z*W+(w+1)*M]=u[masks^t]*factor
        floor=.06/W/(4**((a>=0)+(b>=0)))
        i=e*2+g
        score=base[e,g]*(.94*(matrix@v)+floor)+.94*(js[i]@v)+floor*totals[i]
        if m is not None:score*=season[g,m]
        if rare_mode:score/=1+rare_mode[0]*(base[e,g]+totals[i])
        ix=np.argpartition(score,-5)[-5:];top=[names[j] for j in ix[np.argsort(-score[ix])]]
        for n,c in ns.items():
            out['total']+=c;out['top1']+=c*(top[0]==n);out['top5']+=c*(n in top)
            if freq.get(n,0)<=5:out['rareTotal']+=c;out['rareTop1']+=c*(top[0]==n);out['rareTop5']+=c*(n in top)
    return dict(out)
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--docs',required=True);ap.add_argument('--export',action='store_true');args=ap.parse_args()
    docs=Path(args.docs).resolve();packed_joint=packed(docs,'joint')
    names,kd,detail=build(docs);print('packed detail pairs',sum(map(len,detail['profiles'].values())),flush=True)
    ctx=context(docs,names,detail);groups,freq=raw_eval()
    groups['2026_popular']=[(8,g,m-1,s,n,1) for y,m,g,s,n,r in extract() if y==2026]
    report={'validation':{},'holdout':{},'2025_popular':{},'2026_popular':{},'caveat':'Synthetic spelling-derived answers, not observed user answers. Birth month missing in broad-name evaluation (4 vs 6 answered questions).'}
    configs=[('baseline',.15),('complexity',.15),('familiarity',.15),('both',.15),('both',.25)]
    for cfg in configs:
        k='|'.join(map(str,cfg));r=test(groups['validation'],names,kd,ctx,freq,cfg);report['validation'][k]=r;print(k,r,flush=True)
    candidates=[c for c in configs if c[0]=='both']
    chosen=max(candidates,key=lambda c:sum(report['validation']['|'.join(map(str,c))].get(x,0)*w for x,w in [('top1',1),('top5',.35),('rareTop5',.75)]))
    report['selected']=list(chosen)
    for section in ('holdout','2025_popular','2026_popular'):
        for cfg in [configs[0],chosen]:
            k='|'.join(map(str,cfg));r=test(groups[section],names,kd,ctx,freq,cfg);report[section][k]=r;print(section,k,r,flush=True)
    (ROOT/'results/seven_benchmark.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    # Rare-mode is evaluated as a conditional scenario: the user actively requests
    # rare-name reranking. Do not infer this answer from the evaluation corpus.
    report['rare_mode_validation']={}
    for weight in [300,1000,3000,10000]:
        cfg=(*chosen,weight);r=test(groups['validation'],names,kd,ctx,freq,cfg)
        report['rare_mode_validation'][str(weight)]=r;print('rare mode',weight,r,flush=True)
    weight=max([300,1000,3000,10000],key=lambda w:report['rare_mode_validation'][str(w)]['rareTop1']+0.5*report['rare_mode_validation'][str(w)]['rareTop5'])
    report['rare_mode_weight']=weight
    report['rare_mode_holdout']=test(groups['holdout'],names,kd,ctx,freq,(*chosen,weight))
    print('rare mode holdout',weight,report['rare_mode_holdout'],flush=True)
    (ROOT/'results/seven_benchmark.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    if args.export:
        detail['rare_mode_weight']=weight
        detail['detail_noise']=chosen[1]
        for k in ['themes','prior_mass','tail','alpha','noise','mode','audit','source']:
            detail[k]=packed_joint[k]
        dest=docs/'data';blob=gzip.compress(json.dumps(detail,ensure_ascii=False,separators=(',',':')).encode(),mtime=0);parts=[]
        for i,start in enumerate(range(0,len(blob),100000)):
            name=f'detail-{i:02}.part';(dest/name).write_bytes(blob[start:start+100000]);parts.append('data/'+name)
        man=json.loads((dest/'manifest.json').read_text());man['detail']=parts;(dest/'manifest.json').write_text(json.dumps(man,separators=(',',':')))
        print('exported',len(blob),len(parts),flush=True)
