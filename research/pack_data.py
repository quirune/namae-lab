from pathlib import Path
import gzip,json,hashlib
root=Path(__file__).resolve().parent.parent
out=root/'docs/data';out.mkdir(exist_ok=True)
for p in out.glob('*.part'):p.unlink()
manifest={}
for key in ('model','orthography'):
    raw=(root/'docs'/f'{key}.json').read_bytes()
    enc=gzip.compress(raw,compresslevel=9,mtime=0)
    paths=[]
    for i in range(0,len(enc),110000):
        name=f'{key}-{i//110000:02d}.part';(out/name).write_bytes(enc[i:i+110000]);paths.append('data/'+name)
    manifest[key]=paths
    print(key,'raw',len(raw),'gzip',len(enc),'parts',len(paths),'sha256',hashlib.sha256(raw).hexdigest())
(out/'manifest.json').write_text(json.dumps(manifest,separators=(',',':')))
