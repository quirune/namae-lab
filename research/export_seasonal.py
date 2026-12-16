"""Export CC0 training aggregates only; no private/research-only source is used."""
import argparse, gzip, json, hashlib
from common import ROOT
from statistical_research import read_month, inventory, YEARS
def main():
 p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('--out',required=True);a=p.parse_args()
 from pathlib import Path
 out=Path(a.out);out.mkdir(parents=True,exist_ok=True)
 names=[n for n,_ in inventory()]
 arr,_,audit=read_month(a.input,names)
 years=arr.sum(axis=2);months=arr.sum(axis=0)
 rows={}
 for i,n in enumerate(names):
  if years[:,:,i].sum()>0:
   rows[n]=[years[:,:,i].astype(int).reshape(-1).tolist(),months[:,:,i].astype(int).reshape(-1).tolist()]
 obj={'years':YEARS,'rows':rows,'audit':dict(audit),'source':'Wikidata CC0 training fold, 2026-12-16; query: research/queries/wd_month_split.rq','source_sha256':hashlib.sha256(Path(a.input).read_bytes()).hexdigest()}
 blob=gzip.compress(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
 parts=[]
 for i,start in enumerate(range(0,len(blob),100000)):
  name=f'seasonal-{i:02}.part';(out/name).write_bytes(blob[start:start+100000]);parts.append('data/'+name)
 man=json.loads((out/'manifest.json').read_text());man['seasonal']=parts;(out/'manifest.json').write_text(json.dumps(man,separators=(',',':')))
 print('Exported',len(rows),'readings',len(blob),'bytes',len(parts),'parts')
if __name__=='__main__':main()
