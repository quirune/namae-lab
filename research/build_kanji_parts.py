"""Aggregate visible kanji-component clues only from redistributable dictionaries.
KRADFILE by Michael Raine, James Breen and EDRDG (CC BY-SA 4.0).
See sources.json for pinned source and https://jmdict.org/krad/kradinf.html.
"""
import collections, math, json, gzip
from common import ROOT, RAW
from orthography import spelling_forms
GROUPS=[set('木艾'),set('水汁'),set('日月'),set('人化'),set('女'),set('心忙'),set('口'),set('糸')]
def parts_lookup():
    mapping={}
    for line in (RAW/'kradfile').read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#') or ' : ' not in line:continue
        c,rest=line.split(' : ',1)
        elements=set(rest.split())
        mapping[c]=sum(1<<i for i,g in enumerate(GROUPS) if g&elements or c in g)
    return mapping
def parts_mask(s,mapping):
    value=0
    for c in s:
        if c in mapping:value |= mapping[c]
        elif '\u3400'<=c<='\u9fff' or '\U00020000'<=c<='\U000323af':return None
    return value
def build():
    sp,counts=spelling_forms();mapping=parts_lookup()
    d=json.loads((ROOT.parent/'docs/model.json').read_text())
    distributions=[]
    for n,_ in d['names']:
        forms=sp.get(n,set())
        weights={s:1+min(20,math.sqrt(counts[n][s])) for s in forms}
        weights.setdefault(n,.12)
        stats=collections.Counter()
        for s,w in weights.items():
            m=parts_mask(s,mapping)
            if m is not None:stats[m]+=w
        total=sum(stats.values())
        distributions.append([[k,round(v/total,5)] for k,v in sorted(stats.items())] if total else [])
    obj={'distributions':distributions,'audit':{'kanji':len(mapping),'readings':len(distributions)}}
    out=ROOT.parent/'docs/data'
    raw=json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
    compressed=gzip.compress(raw,compresslevel=9,mtime=0)
    paths=[]
    for i in range(0,len(compressed),110000):
        name=f'kanji-parts-{i//110000:02d}.part';(out/name).write_bytes(compressed[i:i+110000]);paths.append('data/'+name)
    manifest=json.loads((out/'manifest.json').read_text())
    manifest['kanji_parts']=paths
    (out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
    print('kanji',len(mapping),'readings',len(distributions),'gzip',len(compressed),'parts',len(paths))
if __name__=='__main__':build()
