"""Joint semantic spelling profiles and open-data cohort priors.
No private evaluation rows are included in public model.
2004–2018 Ogihara table: article explicitly applies CC0 to data made available
in the article, identifies the OSF 2WURJ file, and cites original Meiji Yasuda survey.
2019–2024 OSF remains research-only (different article license).
"""
from __future__ import annotations
from common import ROOT, RAW, DERIVED, ERAS, era, normalize, valid
from statistical_research import inventory, read_month, prior, month_factor, spelling_profile
from orthography import spelling_forms
from monthly_rank_probe import extract
import argparse, collections, hashlib, csv, json, gzip, math, re, random
import numpy as np
from scipy.sparse import csr_matrix
import openpyxl

THEMES=[
 ('花・植物','花華桜櫻梅桃杏梨柚葵菫莉蓮蘭菊楓椿樹森林木竹藍葉芽草実穂果梓椰茉菜萌若萩菖柊藤蘇蕾'),
 ('空・光・天気','空天雲雪雨雫霧露星陽晴風凪虹光煌輝照旭耀暁曙昊昴曄晃亮明蒼'),
 ('海・水・大地','海湖河川水泉波汐潮山岳峰渚岬澪陸湊港渓滝瀧浦洋浩清澄潤涼'),
 ('季節・時間','春夏秋冬月日朝夕宵暁晨旬時永久季年早夜'),
 ('優しさ・愛情','愛優恵慈心仁和穏寛睦温友結絆情親恩思暖'),
 ('強さ・健康','勇健剛豪毅強力武猛壮雄勝克毅奮闘太挺堅直達翔'),
 ('知性・誠実','智信誠真正善徳礼義志努学聡賢慧知哲理文誼淳実'),
 ('美しさ・芸術','美麗彩絢雅琴詩音奏歌舞絵綾紗優華瑠瑛珠玲琳瑶琉晶翠香薫'),
 ('幸せ・願い','幸幸福喜楽夢望希叶祈祐佑裕福栄豊望成寿祥慶瑞祝未来快')
]
K=len(THEMES);MASKS=1<<K;WIDTH=5*MASKS
SETS=[set(c) for _,c in THEMES]
def sem(s):
    return sum(1<<i for i,z in enumerate(SETS) if any(c in z for c in s))
def open_table():
    p=RAW/'osf_cdt6j.xlsx'
    wb=openpyxl.load_workbook(p,read_only=True,data_only=True);rows=[]
    for sh in wb:
        g=0 if sh.title=='Boy' else 1
        rs=list(sh.values);years=rs[0]
        for line in rs[2:]:
            for i in range(1,len(years),5):
                y=years[i];s,_,n,c,percent=line[i:i+5]
                if not (isinstance(y,int) and 2004<=y<=2018 and isinstance(s,str) and isinstance(n,str) and isinstance(c,(int,float)) and isinstance(percent,(int,float))):continue
                n=normalize(n)
                if valid(n) and c>0:rows.append((y,g,n,s,int(c),percent/100))
    return rows
def build(names,rows):
    forms,counts=spelling_forms()
    extra=collections.defaultdict(collections.Counter)
    for y,g,n,s,c,p in rows:forms[n].add(s);extra[n][s]+=c
    indices=[];data=[];indptr=[0];packed={}
    for n in names:
        dist=collections.Counter()
        for s in forms.get(n,set()):
            w,_=spelling_profile(s)
            weight=1+min(20,math.sqrt(counts[n][s]))+3*math.sqrt(extra[n][s])
            dist[w*MASKS+sem(s)]+=weight
        if n not in forms.get(n,set()):dist[0]+=.12
        if not dist:dist[0]=1
        total=sum(dist.values())
        pairs=[(i,v/total) for i,v in sorted(dist.items())]
        indices.extend(i for i,v in pairs);data.extend(v for i,v in pairs);indptr.append(len(indices))
        packed[n]=[[int(i),round(v,7)] for i,v in pairs]
    a=csr_matrix((np.array(data,np.float32),np.array(indices,np.int32),np.array(indptr,np.int32)),shape=(len(names),WIDTH))
    return a,packed
def open_prior(names,rows,base,scale):
    ix={n:i for i,n in enumerate(names)};by=collections.defaultdict(lambda:np.zeros(len(names),np.float32))
    for y,g,n,s,c,share in rows:
        if n in ix:by[y,g][ix[n]]+=share
    output=base.copy();added=np.zeros_like(base)
    for e,(_,_,center) in enumerate(ERAS):
        for g in range(2):
            weights=[(y,math.exp(-.5*((y-center)/3.5)**2)) for y in range(2004,2019) if (y,g) in by]
            frac=sum(by[y,g]*w for y,w in weights)/sum(w for y,w in weights)
            strength=math.exp(-.5*(max(2004-center,center-2018,0)/7)**2)
            raw=scale*strength*frac;added[e,g]=raw*min(1,.45/max(raw.sum(),1e-10))
            output[e,g]=added[e,g]+(1-added[e,g].sum())*base[e,g]
    return output,added
def dataset():
    rows=[];freq=collections.Counter()
    for r in csv.DictReader((RAW/'bc_both.tsv').open(),delimiter='\t'):
        n=normalize(r['pron']);s=r['orth']
        if not s or not valid(n) or not r['freq']:continue
        c=int(r['freq']);y=int(r['year']);g=0 if r['gender']=='M' else 1
        if c<=0:continue
        freq[n]+=c
        rows.append((y,g,n,s,c))
    rng=random.Random(20261219);sample=collections.Counter(rng.choices(range(len(rows)),weights=[x[4] for x in rows],k=1200))
    groups={k:collections.Counter() for k in ('sample1200','validation','holdout')}
    for i,(y,g,n,s,c) in enumerate(rows):
        e=[x[0] for x in ERAS].index(era(y));w,_=spelling_profile(s)
        key=(e,g,None,w,sem(s),n)
        bucket='holdout' if int(hashlib.sha256(f'{y}|{g}|{n}|{s}'.encode()).hexdigest()[:8],16)%5==0 else 'validation'
        groups[bucket][key]+=c
        if sample[i]:groups['sample1200'][key]+=sample[i]
    return groups,freq
def evaluation(groups,base,season,profile,names,freq,noise=.12):
    # Per-category uncertainty; answers are inferred from known spelling, not human survey answers.
    masks=np.arange(MASKS)
    dist=np.array([x.bit_count() for x in range(MASKS)])
    vectors={}
    out=collections.Counter()
    for (e,g,m,w,s,n),c in groups.items():
        ctx=e,g,m,w,s
        if ctx not in vectors:
            x=(1-noise)**(K-dist[masks^s])*noise**dist[masks^s]
            v=np.zeros(WIDTH,np.float32);v[w*MASKS:(w+1)*MASKS]=x
            # Smoothed writing profile: preserve all possible spellings.
            z=profile@v
            z=.94*z+.06*(1/WIDTH)
            p=base[e,g]*(season[e,g,m] if m is not None else 1)*z
            indices=np.argpartition(p,-5)[-5:];indices=indices[np.argsort(-p[indices])]
            vectors[ctx]=tuple(names[i] for i in indices)
        top=vectors[ctx];out['total']+=c;out['top1']+=c*(n==top[0]);out['top5']+=c*(n in top)
        if freq.get(n,0)<=5:out['rareTotal']+=c;out['rareTop1']+=c*(n==top[0]);out['rareTop5']+=c*(n in top)
    return dict(out)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--month',required=True);ap.add_argument('--out');a=ap.parse_args()
    names=[n for n,_ in inventory()];train,_,audit=read_month(a.month,names)
    base=prior(train);season=month_factor(train,'pooled')
    data=open_table();print('CC0 article data',len(data),sum(x[4] for x in data),len(set(x[2] for x in data)),flush=True)
    matrix,packed=build(names,data);print('joint profiles',matrix.nnz,'candidates',len(names),flush=True)
    groups,freq=dataset()
    monthly=collections.Counter()
    for y,m,g,s,n,r in extract():
        if y==2025:monthly[8,g,m-1,*[spelling_profile(s)[0],sem(s)],n]+=1
    # Select prior strength on validation only. 2025 listed entries and private holdout separate.
    report={'open_table':{'rows':len(data),'aggregate_observations':sum(x[4] for x in data),'unique_readings':len(set(x[2] for x in data))},'themes':[x[0] for x in THEMES],'validation':{},'notes':'Paired answers inferred from tagged spellings. 4 independent questions on birth name dataset (month absent); 5 on 2025 monthly top entries only. Validation selects prior scale. No private data is exported.'}
    for scale in [0,1,2,4]:
        p,added=open_prior(names,data,base,scale)
        r=evaluation(groups['validation'],p,season,matrix,names,freq)
        report['validation'][str(scale)]=r;print('scale',scale,r,flush=True)
    best=max([0,1,2,4],key=lambda k:(report['validation'][str(k)]['top1'],report['validation'][str(k)]['top5']))
    p,added=open_prior(names,data,base,best)
    for label,test in [('sample1200',groups['sample1200']),('holdout',groups['holdout']),('2025_popular',monthly)]:
        report[label]=evaluation(test,p,season,matrix,names,freq);print(label,report[label],flush=True)
    report['selected_scale']=best
    DERIVED.mkdir(exist_ok=True,parents=True);(DERIVED/'semantic_benchmark.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    if a.out:
        from pathlib import Path
        out=Path(a.out);out.mkdir(exist_ok=True,parents=True)
        # These are model weights, not person-level information or raw survey tables.
        weights={n:[round(float(v),9) for v in added[:,:,i].reshape(-1)] for i,n in enumerate(names) if np.any(added[:,:,i]>0)}
        obj={'themes':[x[0] for x in THEMES],'profiles':packed,'recent_prior':weights,'prior_mass':[float(x) for x in added.sum(axis=2).reshape(-1)],'audit':report['open_table'],'source':'Ogihara (2020), 10.1186/s13104-020-05409-3; data CC0 waiver in article; OSF 2WURJ; dictionary features with existing licensed sources'}
        blob=gzip.compress(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
        parts=[]
        for i,start in enumerate(range(0,len(blob),100000)):
            name=f'semantic-{i:02}.part';(out/name).write_bytes(blob[start:start+100000]);parts.append('data/'+name)
        man=json.loads((out/'manifest.json').read_text());man['semantic']=parts;(out/'manifest.json').write_text(json.dumps(man,separators=(',',':')))
        print('packed',len(blob),'bytes',len(parts),'parts',flush=True)
if __name__=='__main__':main()
