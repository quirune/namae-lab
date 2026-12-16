"""Private validation only: use authorized paired research data, never train model."""
import csv,collections,json,argparse,random
from common import ROOT,RAW,normalize,valid
from orthography import spelling_features
from build_kanji_parts import parts_lookup,parts_mask
components=parts_lookup()
parser=argparse.ArgumentParser();parser.add_argument('--size',type=int,default=1200); parser.add_argument('--seed',type=int,default=20261219);args=parser.parse_args()
orth=json.loads((ROOT.parent/'docs/orthography.json').read_text())
rows=[];allc=collections.Counter()
for r in csv.DictReader((RAW/'bc_both.tsv').open(encoding='utf-8'),delimiter='\t'):
    n=normalize(r['pron'])
    if not r['orth'] or not valid(n) or not r['freq']:continue
    c=int(r['freq'])
    if c<=0:continue
    allc[n]+=c;rows.append((int(r['year']),{'M':'male','F':'female'}[r['gender']],n,r['orth'],c))
rng=random.Random(args.seed)
sample=collections.Counter(rng.choices(range(len(rows)),weights=[r[4] for r in rows],k=args.size))
out=[]
for i,weight in sample.items():
    y,g,n,s,c=rows[i]; f=spelling_features(s,orth['stroke_counts']); f['kanji_parts']=parts_mask(s,components);out.append([y,g,n,weight,allc[n],f])
(ROOT/'evaluation/paired_private.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print('Population:',sum(allc.values()),'sample:',sum(sample.values()),'rows:',len(out))
