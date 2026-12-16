from pathlib import Path
import tarfile,json,csv,collections
from common import normalize,valid
root=Path(__file__).resolve().parent
source=root/'data/raw/jmnedict.tgz'
with tarfile.open(source,'r:gz') as t:
    entry=next(x for x in t if x.isfile() and x.name.endswith('.json'))
    d=json.load(t.extractfile(entry))
out=collections.defaultdict(collections.Counter)
for w in d['words']:
    types={tag for tr in w['translation'] for tag in tr['type']}
    keys=types & {'given','fem','masc'}
    if not keys:continue
    readings={normalize(k['text']) for k in w['kana']}
    for n in readings:
        if not valid(n) or not (1<=len(n)<=16) or not any(c!='ー' for c in n):continue
        for k in keys:out[n][k]+=1
dest=root/'data/raw/jm_readings.tsv'
with dest.open('w',encoding='utf-8',newline='') as f:
    writer=csv.writer(f,delimiter='\t');writer.writerow(['reading','masc','fem','given'])
    for n,c in sorted(out.items()):writer.writerow([n,c['masc'],c['fem'],c['given']])
print('JMnedict',d['dictDate'],'words',len(d['words']),'unique native readings',len(out),'gender types', {k:sum(1 for v in out.values() if v[k]) for k in ('masc','fem','given')})

(root/'data/raw/jm_meta.json').write_text(json.dumps({'dictDate':d['dictDate']}))
