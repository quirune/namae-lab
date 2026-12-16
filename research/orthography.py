"""Build anonymous reading-level spelling feature distributions from licensed dictionary data."""
from common import ROOT, RAW, normalize, valid
import tarfile, json, csv, collections, math, re, gzip
from pathlib import Path
def unpack(p):
    with tarfile.open(p,'r:gz') as t:
        a=next(a for a in t if a.isfile() and a.name.endswith('.json'))
        return json.load(t.extractfile(a))
def stroke_band(n):return 'なし' if n==0 else '10画以下' if n<=10 else '11〜15画' if n<=15 else '16〜20画' if n<=20 else '21〜25画' if n<=25 else '26〜30画' if n<=30 else '31画以上'
def max_band(n):return 'なし' if n==0 else '5画以下' if n<=5 else '6〜9画' if n<=9 else '10〜13画' if n<=13 else '14〜17画' if n<=17 else '18画以上'
NATURE=set('花華桜櫻梅桃杏梨柚葵菫莉蓮蘭菊楓椿樹森林木竹藍空天海湖河川水泉雪雨雫霧露月星陽日朝夕晴春夏秋冬風凪波汐潮山岳峰葉芽草実穂果梓椰澪渚岬虹光陸煌輝')
VIRTUE=set('愛優恵慈心仁義礼智信誠真正善徳勇健幸福喜楽和穏寛直誠朗睦温明夢望希志努学聡賢慧友結絆')
def spelling_features(s,strokes):
    kanji=[c for c in s if ('\u3400'<=c<='\u9fff' or '\U00020000'<=c<='\U000323af' or c in '々〆')]
    ns=len(kanji)
    if not ns:kind='ひらがな' if re.fullmatch('[ぁ-ゖー]+',s) else 'カタカナ' if re.fullmatch('[ァ-ヶー]+',s) else 'その他'
    else:kind='漢字のみ' if len(kanji)==len(s) else '漢字とかな'
    ss=[strokes.get(c) for c in kanji]
    return {'script':kind,'kanji_count':'0文字' if not ns else '1文字' if ns==1 else '2文字' if ns==2 else '3文字' if ns==3 else '4文字以上',
    'strokes':stroke_band(sum(ss)) if all(x is not None for x in ss) else None,
    'max_strokes':max_band(max(ss,default=0)) if all(x is not None for x in ss) else None,
    'nature':'ある' if any(c in NATURE for c in kanji) else 'ない',
    'virtue':'ある' if any(c in VIRTUE for c in kanji) else 'ない',
    'kanji_repeat':'ある' if len(kanji)!=len(set(kanji)) or '々' in s else 'ない'}
def spelling_forms():
    jm=unpack(RAW/'jmnedict.tgz');sp=collections.defaultdict(set)
    for w in jm['words']:
        if not any(set(tr['type'])&{'given','fem','masc'} for tr in w['translation']):continue
        ks=[k['text'] for k in w.get('kanji',[])]
        for k in w['kana']:
            n=normalize(k['text'])
            if not valid(n) or len(n)>16:continue
            # Respect kana restrictions when present.
            applies=k.get('appliesToKanji',[])
            forms=ks if not applies or '*' in applies else [x for x in ks if x in applies]
            for x in forms:sp[n].add(x)
            if not ks:sp[n].add(k['text'])
    del jm
    for stem in ('man','woman'):
        with (RAW/f'first_name_{stem}_org.csv').open(encoding='utf-8') as f:
            for row in csv.reader(f):
                if row and valid(normalize(row[0])):
                    for s in row[2:]:
                        if s:sp[normalize(row[0])].add(s)
    counts=collections.defaultdict(collections.Counter)
    with (RAW/'birth_decades.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            n=normalize(row['reading']);s=row['kanji']
            if row['kind']=='given' and valid(n) and s:
                sp[n].add(s);counts[n][s]+=int(row['count'])
    return sp,counts
def build():
    kd=unpack(RAW/'kanjidic2.tgz');strokes={x['literal']:x['misc']['strokeCounts'][0] for x in kd['characters'] if x['misc']['strokeCounts']}
    sp,counts=spelling_forms()
    d=json.loads((ROOT.parent/'docs/model.json').read_text())
    # Candidate probabilities encode dictionary/plausibility, not real spelling frequencies.
    keylist=['script','kanji_count','strokes','max_strokes','nature','virtue','kanji_repeat']
    result={};variants=0
    for n,_ in d['names']:
        forms=sp.get(n,set());variants+=len(forms)
        # A small weak kana fallback allows ordinarily kana-written names not captured by entries.
        weights=collections.Counter()
        for s in forms:weights[s]=1+min(20,math.sqrt(counts[n][s]))
        if n not in weights:weights[n]=.12
        stats={k:collections.Counter() for k in keylist}
        for s,w in weights.items():
            for k,v in spelling_features(s,strokes).items():
                if v is not None:stats[k][v]+=w
        result[n]=[[[k,round(v/sum(c.values()),5)] for k,v in sorted(c.items())] for c in stats.values()]
    obj={'version':'0.1','keys':keylist,'distribution':result,'audit':{'kanjidic_date':kd['dictDate'],'kanji':len(strokes),'dictionary_pairs':variants,'readings_with_dictionary_spelling':sum(bool(sp.get(n)) for n,_ in d['names'])},'stroke_counts':strokes}
    dest=ROOT.parent/'docs/orthography.json'
    dest.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print(obj['audit'])
if __name__=='__main__':build()
