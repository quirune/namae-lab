"""Research-only pilot: held-out 2025 monthly top-10 written-name entries.
Ranks are not frequencies; the predominant reading is not every child's reading.
No derived data/model weights from these reports are included in the release.
"""
from common import RAW, DERIVED, normalize, valid
from statistical_research import spelling_profile
from pathlib import Path
import argparse, re, csv, collections, numpy as np, json, unicodedata
def extract():
    rows=[]
    for f in sorted((RAW/'monthly').glob('*.txt')):
        content=unicodedata.normalize('NFKC',f.read_text())
        title=re.search(r'^.*(?:▼|【結果】).*月生まれ.*名前ランキング\s*TOP\s*10\b.*$',content,re.M)
        if not title:print(f.stem,'unmatched section');continue
        section=content[title.end():title.end()+5000]
        header=re.search(r'^[ \t]*[<＜]女の子[>＞].*?[<＜]男の子[>＞]',section,re.M)
        if not header:print(f.stem,'unmatched columns');continue
        counts=collections.Counter()
        for line in section[header.end():].splitlines():
            if re.search(r'調査概要|※\s*\(|^\s*▼|^\s*[<＜]',line):break
            for m in re.finditer(r'(?<!\d)(\d{1,2})\s*位\s*([一-龯々ぁ-ゖァ-ヶー]+)\s*(?:\(主なよみ[:：]\s*([ぁ-ゖァ-ヶー]+)\s*\))?',line):
                rank=int(m[1]);s=m[2];reading=normalize(m[3] or s);g=0 if m.start()>15 else 1
                if rank>10 or not valid(reading):continue
                rows.append((int(f.stem[:4]),int(f.stem[4:]),g,s,reading,rank));counts[g]+=1
        print(f.stem,dict(counts))
    return rows
def eval_rows(rows):
    counts=collections.Counter();months=collections.Counter();joint=collections.Counter();tests=[]
    for y,m,g,s,n,r in rows:
        if y==2024:
            # Each listed spelling is a single list entry, not a child or real count.
            weight=1.0
            counts[g,n]+=weight;months[g,n,m]+=weight;joint[g,n,*spelling_profile(s)]+=weight
        elif y==2025:tests.append((m,g,s,n,r))
    inventory=sorted({n for _,n in counts})
    results={}
    for step in (2,3,4,5):
        hits=collections.Counter()
        for m,g,s,n,r in tests:
            w,t=spelling_profile(s)
            def p(name):
                c=counts[g,name];base=c+.05
                if step>=3:
                    # Season shrinkage toward uniform, adjacent months pooled circularly.
                    local=sum(months[g,name,(m+k-1)%12+1]*a for k,a in [(-1,.5),(0,1),(1,.5)])
                    base*=(local+1)/(c/6+1)
                if step>=4:
                    mass=sum(joint[g,name,w,j] for j in range(4))
                    base*=(mass+.2)/(c+1)
                if step>=5:
                    base*=(joint[g,name,w,t]+.20)/(mass+.8)
                return base
            top=sorted(inventory,key=lambda k:(-p(k),k))[:5]
            hits['total']+=1;hits['top1']+=int(top[0]==n);hits['top5']+=int(n in top);hits['coverage']+=int(n in inventory)
        results[str(step)]=dict(hits)
    return {'train_2024_entries':sum(y==2024 for y,*rest in rows),'test_2025_entries':len(tests),'files':len({(y,m) for y,m,*rest in rows}),'unique_training_readings':len(inventory),'scores':results,'caveat':'Unweighted listed spelling entries with a single predominant reading, popular names only; not population accuracy; research only.'}
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--month');args=ap.parse_args()
    rows=extract();out=eval_rows(rows)
    if args.month:
        from statistical_research import inventory,read_month,prior,month_factor,spell_probs,score
        names=[n for n,_ in inventory()];train,_,audit=read_month(args.month,names)
        tests=collections.Counter()
        for y,m,g,s,n,r in rows:
            if y==2025:tests[8,g,m-1,n,*spelling_profile(s)]+=1
        p=prior(train)[:,:,None,:]*month_factor(train,'pooled')
        profile=spell_probs(names,np.zeros((2,len(names),5,4),np.float32))
        freq=dict(zip(names,train.sum(axis=(0,1,2))))
        out['public_preview_5_questions']=score(tests,names,p,freq,profile,5)
        out['public_preview_caveat']='The preview uses only Wikidata training-fold statistics and dictionary spelling profiles, not Baby Calendar data for training. This score is on the same popular-name entries.'
    print(json.dumps(out,ensure_ascii=False,indent=2))
    (DERIVED/'monthly_rank_pilot.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))

