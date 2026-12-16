"""Research-only: Meiji Yasuda-derived tables from Ogihara (2020, 2025).
Independent evaluation on Baby Calendar's paired research sample. No birth-month
field in this sample, so this is a four-question test, not a five-question test.
The OSF projects do not specify a license in their metadata; weights stay private.
"""
from common import RAW, DERIVED, normalize, valid, era, ERAS
from statistical_research import inventory, spelling_profile, read_month, prior, spell_probs, score
import argparse, collections, numpy as np, json, openpyxl
def load():
 rows=[]
 for p in sorted(RAW.glob('osf*.xlsx')):
  wb=openpyxl.load_workbook(p,read_only=True,data_only=True)
  for s in wb:
   g=0 if s.title=='Boy' else 1
   rs=list(s.values);years=rs[0]
   for line in rs[2:]:
    for i in range(1,len(years),5):
     y=years[i];spell,_,reading,c,percent=line[i:i+5]
     if not (isinstance(y,int) and isinstance(spell,str) and isinstance(reading,str) and isinstance(c,(int,float)) and isinstance(percent,(int,float))):continue
     n=normalize(reading)
     if valid(n) and c>0:rows.append((y,g,n,spell,int(c),percent/100))
 return rows
def run(month_path):
 names=[n for n,_ in inventory()];ix={n:i for i,n in enumerate(names)}
 arr,_,audit=read_month(month_path,names);p=prior(arr)
 d=inventory();old=np.array([w for n,w in d],dtype=np.float32).T.reshape(9,2,len(names))
 joint=np.zeros((2,len(names),5,4),np.float32)
 rows=load();print('Meiji table',len(rows),'listed aggregate count',sum(r[4] for r in rows),'unique names',len(set(r[2] for r in rows)))
 by=collections.defaultdict(lambda:np.zeros(len(names),dtype=np.float32))
 for y,g,n,s,c,share in rows:
  if n in ix:
   by[y,g][ix[n]]+=share
   joint[g,ix[n],*spelling_profile(s)]+=c
 combined=p.copy()
 for e,(_,_,center) in enumerate(ERAS):
  for g in range(2):
   weights=[(y,np.exp(-.5*((y-center)/3.5)**2)) for y in range(2004,2025) if (y,g) in by]
   frac=sum(by[y,g]*w for y,w in weights)/sum(w for y,w in weights)
   strength=np.exp(-.5*(max(2004-center,center-2024,0)/5)**2)
   combined[e,g]=strength*frac+(1-strength*frac.sum())*p[e,g]
 profile=spell_probs(names,joint);base_profile=spell_probs(names,np.zeros_like(joint))
 sample=json.loads((RAW.parent.parent/'evaluation/paired_private.json').read_text())
 groups=collections.defaultdict(collections.Counter);rare={}
 for y,g,n,c,freq,f in sample:
  e=[x[0] for x in ERAS].index(era(y));g=0 if g=='male' else 1
  k=f['kanji_count'];w=0 if k=='0文字' else 4 if f['script']=='漢字とかな' else 1 if k=='1文字' else 2 if k=='2文字' else 3
  t=2 if f['nature']=='ある' and f['virtue']=='ある' else 0 if f['nature']=='ある' else 1 if f['virtue']=='ある' else 3
  groups[e,g,w,t][n]+=c;rare[n]=freq
 stats={}
 for label,prob,sp in [('old_prior',old,base_profile),('wikidata_prior',p,base_profile),('meiji_research',combined,profile)]:
  hits=collections.Counter()
  for (e,g,w,t),ns in groups.items():
   z=prob[e,g]*sp[g,:,w,t];top=np.argpartition(z,-5)[-5:];top=[names[i] for i in top[np.argsort(-z[top])]]
   for n,c in ns.items():
    hits['total']+=c;hits['top1']+=c*(top[0]==n);hits['top5']+=c*(n in top)
    if rare[n]<=5:hits['rareTotal']+=c;hits['rareTop1']+=c*(top[0]==n);hits['rareTop5']+=c*(n in top)
  stats[label]=dict(hits);print(label,dict(hits))
 result={'table_rows':len(rows),'table_aggregate_count':sum(r[4] for r in rows),'table_unique_readings':len(set(r[2] for r in rows)),'scores':stats,'caveat':'Listed common-name counts only. Four questions, no birth month in the independent test dataset. Research-only model.'}
 (DERIVED/'modern_name_probe.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--month',required=True);run(ap.parse_args().month)
