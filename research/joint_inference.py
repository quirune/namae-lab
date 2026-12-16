"""Cohort-conditioned joint meaning/writing inference, five non-phonetic questions.
Research observations are used only for validation/evaluation, never for fitted name counts.
"""
from __future__ import annotations
import argparse,collections,csv,gzip,hashlib,json,math,random
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from common import ROOT,RAW,DERIVED,ERAS,era,normalize,valid
from statistical_research import inventory,read_month,prior,month_factor,spelling_profile
from orthography import spelling_forms
from semantic_research import open_table,THEMES as BASE_THEMES
from monthly_rank_probe import extract

# These are broad human-understandable meanings, never questions about a particular character.
MORE_THEMES=BASE_THEMES+[
 ('家族・人','子孫姫嬢娘郎夫婦人世民翁爺母父兄弟姉妹親祖孝男女王君皇臣公'),
 ('色・宝石','紅赤青碧蒼緑黄白黒紫朱藍紺桃翠瑠琉璃珠宝寶玉瑛玲珂珀珊璧琥晶琢銀金錦'),
 ('数・順番','一二三四五六七八九十百千万億壱弐参初次元序末幾千重'),
]
def make_data(themes,names,forms,counts,rows,proxy_strength):
    K=len(themes);M=1<<K;W=5*M;sets=[set(t) for _,t in themes];ix={n:i for i,n in enumerate(names)}
    def key(s):
        w,_=spelling_profile(s);mask=sum(1<<i for i,z in enumerate(sets) if any(c in z for c in s))
        return w*M+mask
    # Dictionary baseline uses only public source dictionaries and proxy spelling counts.
    indptr=[0];indices=[];values=[];packed={}
    extra=collections.defaultdict(collections.Counter)
    for y,g,n,s,c,share in rows:extra[n][s]+=c
    for n in names:
        dist=collections.Counter()
        for s in forms.get(n,set()):
            weight=1+min(20,math.sqrt(counts[n][s]))+proxy_strength*math.sqrt(extra[n][s])
            dist[key(s)]+=weight
        if n not in forms.get(n,set()):dist[0]+=.12
        if not dist:dist[0]=1
        total=sum(dist.values());p=[(i,v/total) for i,v in sorted(dist.items())]
        indices.extend(i for i,v in p);values.extend(v for i,v in p);indptr.append(len(indices))
        packed[n]=[[int(i),round(v,8)] for i,v in p]
    matrix=csr_matrix((np.array(values,np.float32),np.array(indices,np.int32),np.array(indptr,np.int32)),shape=(len(names),W))
    # Preserve observed joint reading AND spelling, rather than a marginal name-boost.
    by=collections.defaultdict(collections.Counter)
    for y,g,n,s,c,share in rows:
        if n in ix:by[y,g][ix[n],key(s)]+=share
    open_joints={};open_masses=np.zeros((9,2),np.float32)
    for e,(_,_,center) in enumerate(ERAS):
        for g in range(2):
            ww=[(y,math.exp(-.5*((y-center)/3.5)**2)) for y in range(2004,2019) if (y,g) in by]
            total=sum(w for y,w in ww);joint=collections.Counter()
            st=math.exp(-.5*(max(2004-center,center-2018,0)/7)**2)
            for y,w in ww:
                for nk,v in by[y,g].items():joint[nk]+=v*w/total*st
            r=[];c=[];v=[]
            for (i,k),value in joint.items():
                if value>1e-12:r.append(i);c.append(k);v.append(value)
            open_joints[e,g]=csr_matrix((np.array(v,np.float32),(r,c)),shape=(len(names),W))
            open_masses[e,g]=sum(v)
    return K,M,W,key,matrix,packed,open_joints,open_masses

def raw_eval():
    rows=[];freq=collections.Counter()
    for r in csv.DictReader((RAW/'bc_both.tsv').open(),delimiter='\t'):
        n=normalize(r['pron']);s=r['orth']
        if not s or not valid(n) or not r['freq']:continue
        c=int(r['freq']);y=int(r['year']);g=0 if r['gender']=='M' else 1
        if c<=0:continue
        freq[n]+=c;rows.append((y,g,n,s,c))
    rng=random.Random(20261219);sm=collections.Counter(rng.choices(range(len(rows)),weights=[x[4] for x in rows],k=1200))
    groups={k:[] for k in ('sample1200','validation','holdout','2025_popular')}
    for i,(y,g,n,s,c) in enumerate(rows):
        e=[x[0] for x in ERAS].index(era(y))
        b='holdout' if int(hashlib.sha256(f'{y}|{g}|{n}|{s}'.encode()).hexdigest()[:8],16)%5==0 else 'validation'
        groups[b].append((e,g,None,s,n,c))
        if sm[i]:groups['sample1200'].append((e,g,None,s,n,sm[i]))
    for y,m,g,s,n,r in extract():
        if y==2025:groups['2025_popular'].append((8,g,m-1,s,n,1))
    return groups,freq

def base_mix(base,old,tail,alpha):
    p=(1-tail)*base+tail*old
    p=np.maximum(p,1e-15)**alpha
    return p/p.sum(axis=2,keepdims=True)
def eval_model(groups,model,base,season,names,freq,scale,noise,mode='joint'):
    K,M,W,key,profile,packed,joints,masses=model
    grouped=collections.defaultdict(collections.Counter)
    for e,g,m,s,n,c in groups:
        f=key(s);grouped[e,g,m,f][n]+=c
    masks=np.arange(M);dist=np.array([i.bit_count() for i in range(M)])
    vecs={};out=collections.Counter()
    for (e,g,month,f),ns in grouped.items():
        if f not in vecs:
            w,s=divmod(f,M);x=(1-noise)**(K-dist[masks^s])*noise**dist[masks^s]
            v=np.zeros(W,np.float32);v[w*M:(w+1)*M]=x;vecs[f]=v
        v=vecs[f];dict_l=.94*(profile@v)+.06/W
        J=joints[e,g];mass=masses[e,g];a=min(scale,.45/max(mass,1e-10));weighted_mass=a*mass
        if mode=='joint':
            jp=.94*(J@v)+(.06/W)*np.asarray(J.sum(axis=1)).ravel()
            score=(1-weighted_mass)*base[e,g]*dict_l+a*jp
        else:
            score=((1-weighted_mass)*base[e,g]+a*np.asarray(J.sum(axis=1)).ravel())*dict_l
        if month is not None:score*=season[e,g,month]
        top=np.argpartition(score,-5)[-5:];top=tuple(names[i] for i in top[np.argsort(-score[top])])
        for n,c in ns.items():
            out['total']+=c;out['top1']+=c*(n==top[0]);out['top5']+=c*(n in top)
            if freq.get(n,0)<=5:out['rareTotal']+=c;out['rareTop1']+=c*(n==top[0]);out['rareTop5']+=c*(n in top)
    return dict(out)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--month',required=True);ap.add_argument('--out');args=ap.parse_args()
    names=[n for n,w in inventory()];train,_,audit=read_month(args.month,names)
    base=prior(train);old=np.array([w for n,w in inventory()],np.float32).T.reshape(9,2,len(names));season=month_factor(train,'pooled')
    rows=open_table();forms,counts=spelling_forms()
    for y,g,n,s,c,share in rows:forms[n].add(s)
    groups,freq=raw_eval()
    report={'validation':{},'caveat':'4 questions (birth-month absent) on the same existing split; 5 questions on monthly popular entries; meaning answers inferred from known spellings, no human response calibration. Validation used to choose parameters. No private rows in model.'}
    models={}
    for label,themes in [('9',BASE_THEMES),('12',MORE_THEMES)]:
        models[label]=make_data(themes,names,forms,counts,rows,3)
        print('built',label,models[label][4].nnz,flush=True)
    # Small prespecified factorial comparison. Keep evaluation holdout separate.
    configs=[('9',0,1,2,.12,'marginal'),('9',0,1,2,.12,'joint'),('12',0,1,2,.12,'joint'),('12',.4,1,2,.12,'joint'),('12',.4,.8,2,.12,'joint'),('12',.4,1,2,.07,'joint'),('12',.4,1,4,.12,'joint'),('12',.4,1,1,.12,'joint'),('12',.4,.8,2,.07,'joint'),('12',0,.8,2,.07,'joint')]
    best=None
    for cfg in configs:
        label,tail,alpha,scale,noise,mode=cfg
        p=base_mix(base,old,tail,alpha);r=eval_model(groups['validation'],models[label],p,season,names,freq,scale,noise,mode)
        name='|'.join(map(str,cfg));report['validation'][name]=r;print(name,r,flush=True)
        # prioritize both top-1 and top-5 with small bonus for rare-name recall; no holdout access here
        criterion=r['top1']+.35*r['top5']+.2*r['rareTop5']
        if best is None or criterion>best[0]:best=(criterion,cfg)
    _,cfg=best;label,tail,alpha,scale,noise,mode=cfg;p=base_mix(base,old,tail,alpha);model=models[label]
    report['selected']=list(cfg)
    for tag in ['sample1200','holdout','2025_popular']:
        report[tag]=eval_model(groups[tag],model,p,season,names,freq,scale,noise,mode);print(tag,report[tag],flush=True)
    (DERIVED/'joint_benchmark.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    if args.out:
        K,M,W,key,profile,packed,joints,masses=model
        # Export only public-data weights, joint evidence sparsely by name and context.
        boost=collections.defaultdict(dict);prior_mass=[]
        for e in range(9):
            for g in range(2):
                j=joints[e,g].tocoo();a=min(scale,.45/max(masses[e,g],1e-10));prior_mass.append(float(a*masses[e,g]))
                for i,k,v in zip(j.row,j.col,j.data):
                    boost[names[i]].setdefault(str(e*2+g),[]).append([int(k),round(float(a*v),10)])
        obj={'themes':[x[0] for x in (BASE_THEMES if label=='9' else MORE_THEMES)],'profiles':packed,'joint_boost':dict(boost),'prior_mass':prior_mass,'tail':tail,'alpha':alpha,'noise':noise,'mode':mode,'audit':{'aggregate_observations':sum(x[4] for x in rows),'rows':len(rows),'unique_readings':len(set(x[2] for x in rows))},'source':'Ogihara (2020), 10.1186/s13104-020-05409-3; article CC0 data waiver; dictionary features and public cohort proxy. No research-only data in model.'}
        blob=gzip.compress(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),mtime=0);out=Path(args.out);out.mkdir(exist_ok=True,parents=True)
        parts=[]
        for i,start in enumerate(range(0,len(blob),100000)):
            name=f'joint-{i:02}.part';(out/name).write_bytes(blob[start:start+100000]);parts.append('data/'+name)
        man=json.loads((out/'manifest.json').read_text());man['joint']=parts;(out/'manifest.json').write_text(json.dumps(man,separators=(',',':')))
        print('exported',len(blob),'bytes',len(parts),'parts',flush=True)
if __name__=='__main__':main()
