"""Research-only monthly press releases: no republication of PDF or tables."""
from common import RAW
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess, csv, hashlib, argparse
root=RAW/'monthly';root.mkdir(exist_ok=True)
def download(ym):
 y,m=divmod(ym,100)
 ny,nm=(y+1,1) if m==12 else (y,m+1)
 url=f'https://corp.baby-calendar.jp/wp-content/uploads/{ny}/{nm:02d}/{ym}_nameranking_babycalendar.pdf'
 dest=root/f'{ym}.pdf'
 if not dest.exists():
  r=subprocess.run(['curl','-L','--fail','--max-time','30','--silent','--show-error',url,'-o',str(dest)],capture_output=True)
  if r.returncode:dest.unlink(missing_ok=True);return (ym,url,'unavailable','','')
 if not dest.read_bytes().startswith(b'%PDF'):dest.unlink(missing_ok=True);return (ym,url,'invalid','','')
 subprocess.run(['pdftotext','-layout',str(dest),str(dest.with_suffix('.txt'))],check=True)
 return (ym,url,'retrieved',len(dest.read_bytes()),hashlib.sha256(dest.read_bytes()).hexdigest())
ap=argparse.ArgumentParser();ap.add_argument('--through',type=int,default=202512);args=ap.parse_args()
months=[100*y+m for y in range(2024,args.through//100+1) for m in range(1,13) if 100*y+m<=args.through]
with ThreadPoolExecutor(max_workers=3) as p:
 rows=list(p.map(download,months))
with (root/'manifest.csv').open('w') as f:
 w=csv.writer(f);w.writerow(['month','url','status','bytes','sha256']);w.writerows(rows)
print('Retrieved:',sum(r[2]=='retrieved' for r in rows),'/',len(rows))
