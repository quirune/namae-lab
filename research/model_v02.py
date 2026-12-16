"""Public-release candidate model. Uses only redistributable source databases.
No Baby Calendar or Meiji Yasuda/OSF research data enters weights or candidates.
"""
from __future__ import annotations
import csv, collections, math, json
from common import ROOT, RAW, DERIVED, ERAS, GENDERS, normalize, valid, norm
from pathlib import Path

def read_public():
    dictionaries={};popular={}
    for g,stem in zip(GENDERS,('man','woman')):
        for kind,dest in [('org',dictionaries),('opti',popular)]:
            with (RAW/f'first_name_{stem}_{kind}.csv').open(encoding='utf-8') as f:
                dest[g]={normalize(r[0]) for r in csv.reader(f) if r and valid(normalize(r[0]))}
    proxy=collections.defaultdict(collections.Counter)
    with (RAW/'birth_decades.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            if row['kind']=='given' and not row['kanji'] and valid(normalize(row['reading'])):
                proxy[int(row['decade'])][normalize(row['reading'])]+=int(row['count'])
    jm={}
    with (RAW/'jm_readings.tsv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f,delimiter='\t'):
            jm[row['reading']]={k:int(row[k]) for k in ('masc','fem','given')}
    wd=collections.defaultdict(collections.Counter)
    with (RAW/'wd_names.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            n=normalize(row['reading'])
            if not valid(n) or len(n)>16:continue
            g={'Q6581097':'male','Q6581072':'female'}.get(row['gender'].split('/')[-1])
            if g:wd[int(float(row['decade'])),g][n]+=int(row['count'])
    return dictionaries,popular,proxy,jm,wd

QUESTIONS={
 'length':'ひらがなで書くと何文字？',
 'first_row':'最初の文字は何行？',
 'last_row':'最後の文字は何行？',
 'first':'最初のひらがなは？',
 'last':'最後のひらがなは？',
 'second':'左から2文字目は？',
 'penultimate':'右から2文字目は？',
 'middle':'左から3文字目は？',
 'second_row':'左から2文字目は何行？',
 'third_row':'左から3文字目は何行？',
 'penultimate_row':'右から2文字目は何行？',
 'first_vowel':'最初の文字は何段？',
 'last_vowel':'最後の文字は何段？',
 'second_vowel':'左から2文字目は何段？',
 'third_vowel':'左から3文字目は何段？',
 'penultimate_vowel':'右から2文字目は何段？',
 'voiced':'濁点・半濁点のつく文字がある？',
 'small':'小さい文字（ゃ・ゅ・ょ・っ など）がある？',
}
def build(sources,variant='default'):
    dictionaries,popular,proxy,jm,wd=sources
    names=sorted(set().union(*dictionaries.values(),jm.keys(),*(x.keys() for x in proxy.values()),*(x.keys() for x in wd.values())))
    names=[n for n in names if valid(n) and len(n)<=16 and any(c!='ー' for c in n)]
    # Dictionary entry counts are a support proxy, never person frequencies.
    strength={g:{} for g in GENDERS}
    for n in names:
        j=jm.get(n,{})
        for g,tag in [('male','masc'),('female','fem')]:
            other='fem' if tag=='masc' else 'masc'
            strength[g][n]=(.04+math.sqrt(j.get(tag,0))+0.28*math.sqrt(j.get('given',0))+
                0.04*math.sqrt(j.get(other,0))+1.25*(n in dictionaries[g])+4.0*(n in popular[g]))
    model={}
    for e,label,center in ERAS:
      for g in GENDERS:
        # All readings remain possible regardless of how their source labelled gender.
        affinity={n:strength[g][n]/sum(strength[h][n] for h in GENDERS) for n in names}
        support=norm(strength[g],names)
        # Aggregate proxies separately: the fresh Wikidata sample may overlap with NDL/Wikidata source.
        # Mix, never sum counts across sources.
        p=collections.Counter()
        for dec,counts in proxy.items():
            if dec<1900:continue
            w=math.exp(-.5*((dec+5-center)/11)**2)
            if w<.001:continue
            adj={n:v*affinity.get(n,0) for n,v in counts.items()}
            for n,v in norm(adj,names).items():
                if v:p[n]+=w*v
        p=norm(p,names)
        modern=collections.Counter()
        for (dec,sex),counts in wd.items():
            if sex!=g:continue
            # Sparse 2010s authority records should not dominate even nearby ages.
            weight=math.exp(-.5*((dec+5-center)/8)**2)*min(1,sum(counts.values())/1500)
            if weight<.001:continue
            for n,v in norm(counts,names).items():
                if v:modern[n]+=weight*v
        modern=norm(modern,names)
        # Main source mixture fixed from provenance/coverage, not fitted to restricted data.
        wp=.52 if p else 0
        wm=.32*math.exp(-.5*(max(1980-center,center-2009,0)/13)**2) if modern else 0
        if variant=='rare':wp*=.8;wm*=.8
        wd_weight=1-wp-wm
        model[e,g]={n:wd_weight*support[n]+wp*p.get(n,0)+wm*modern.get(n,0) for n in names}
        assert abs(sum(model[e,g].values())-1)<1e-7
    return model,names
def export(s,model,names):
    dictionaries,popular,proxy,jm,wd=s
    ordered=[(e,g) for e,_,_ in ERAS for g in GENDERS]
    old=set().union(*dictionaries.values())
    payload={'version':'0.2','eras':[[e,lab] for e,lab,_ in ERAS],'questions':QUESTIONS,
      'names':[[n,[round(model[e,g][n],12) for e,g in ordered]] for n in names],
      'audit':{'dictionary_rows':{g:len(dictionaries[g]) for g in GENDERS},
       'unique_dictionary_readings':len(old),'unique_model_readings':len(names),'jm_readings':len(jm),
       'jm_new_readings':len(set(jm)-old),'proxy_reading_cells':sum(len(c) for c in proxy.values()),
       'proxy_counts':sum(sum(c.values()) for c in proxy.values()),
       'wikidata_cells':sum(len(c) for c in wd.values()),'wikidata_counts':sum(sum(c.values()) for c in wd.values()),
       'wikidata_readings':len(set().union(*(v.keys() for v in wd.values()))),
       'wikidata_date':'2026-12-16',
       'jm_date':json.loads((RAW/'jm_meta.json').read_text())['dictDate']}}
    DERIVED.mkdir(exist_ok=True)
    (DERIVED/'model_public.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(payload['audit'])
if __name__=='__main__':
    s=read_public();model,names=build(s);export(s,model,names)
