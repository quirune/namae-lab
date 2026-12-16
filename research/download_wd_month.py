"""Reproduce the CC0 birth-month aggregate query; no person-level data fetched."""
from pathlib import Path
import subprocess, hashlib
from common import ROOT, RAW
from statistical_research import parse
dest=RAW/'wd_month_split.xml'
RAW.mkdir(exist_ok=True,parents=True)
query=ROOT/'queries/wd_month_split.rq'
subprocess.run(['curl','--get','--fail','--max-time','120','-sS','-A','NamaeLab research (https://github.com/quirune/namae-lab)','-H','Accept: text/csv','--data-urlencode','query@'+str(query),'--data-urlencode','format=csv','https://query.wikidata.org/sparql','-o',str(dest)],check=True)
n=sum(1 for _ in parse(dest))
if not n:raise ValueError('empty result')
print('Aggregate cells:',n,'SHA256:',hashlib.sha256(dest.read_bytes()).hexdigest())
