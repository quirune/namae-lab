"""Download pinned public data, verifying SHA-256. --refresh-jm deliberately repins JMnedict."""
import argparse,hashlib,json,urllib.request
from common import ROOT,RAW
parser=argparse.ArgumentParser();parser.add_argument('--refresh-jm',action='store_true');args=parser.parse_args()
manifest=ROOT/'sources.json';m=json.loads(manifest.read_text())
def get(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Namae-lab-data-pipeline','Accept':'application/json' if 'api.github.com' in url else '*/*'})
    with urllib.request.urlopen(req,timeout=120) as response:return response.read()
if args.refresh_jm:
    release=json.loads(get('https://api.github.com/repos/scriptin/jmdict-simplified/releases/latest'))
    a=next(a for a in release['assets'] if a['name'].startswith('jmnedict-all-') and a['name'].endswith('.json.tgz'))
    digest=a.get('digest','')
    if not digest or not digest.startswith('sha256:'):raise RuntimeError('New release has no authenticated checksum; review manually.')
    f=next(f for f in m['files'] if f['filename']=='jmnedict.tgz')
    f.update(url=a['browser_download_url'],sha256=digest[7:],bytes=a['size'],release=release['tag_name'])
RAW.mkdir(parents=True,exist_ok=True)
for f in m['files']:
    path=RAW/f['filename'];data=path.read_bytes() if path.exists() else b''
    if hashlib.sha256(data).hexdigest()!=f['sha256']:data=get(f['url'])
    assert hashlib.sha256(data).hexdigest()==f['sha256'],f"Checksum mismatch: {path}"
    path.write_bytes(data);print(f['filename'],len(data))
assert hashlib.sha256((ROOT/m['wikidata']['filename']).read_bytes()).hexdigest()==m['wikidata']['sha256']
if args.refresh_jm:manifest.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
