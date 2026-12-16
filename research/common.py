from __future__ import annotations
import csv, collections, math, re, unicodedata, json, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parent
RAW=ROOT/'data/raw'
DERIVED=ROOT/'data/derived'
ERAS=[('pre1970','1969年以前',1960),('1970s','1970–1979年',1975),('1980s','1980–1989年',1985),('1990s','1990–1999年',1995),('2000a','2000–2004年',2002),('2000b','2005–2009年',2007),('2010a','2010–2014年',2012),('2010b','2015–2019年',2017),('2020s','2020年以降',2023)]
GENDERS=('male','female')
def normalize(x):
    return ''.join(chr(ord(c)-96) if 'ァ'<=c<='ヶ' else c for c in unicodedata.normalize('NFKC',str(x)).strip())
def valid(x):return bool(re.fullmatch(r'[ぁ-ゖー]+',x))
def era(year):
    if year<1970:return 'pre1970'
    if year<2000:return f'{year//10*10}s'
    if year<2010:return '2000a' if year<2005 else '2000b'
    if year<2020:return '2010a' if year<2015 else '2010b'
    return '2020s'
def norm(d,names):
    s=sum(d.get(n,0) for n in names)
    return {n:d.get(n,0)/s for n in names} if s else {}
