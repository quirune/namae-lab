const fs=require('node:fs'),E=require('../../docs/engine.js');
const D=JSON.parse(fs.readFileSync('../docs/model.json')),O=JSON.parse(fs.readFileSync('../docs/orthography.json'));
const input=JSON.parse(fs.readFileSync(process.env.SAMPLE_FILE||'evaluation/paired_private.json'));
const outputPath=process.env.RESULT_FILE||'data/derived/paired_benchmark.json';
const manifest=JSON.parse(fs.readFileSync('../docs/data/manifest.json'));const parts=JSON.parse(require('node:zlib').gunzipSync(Buffer.concat(manifest.kanji_parts.map(p=>fs.readFileSync('../docs/'+p)))));
const prepared=E.prepare(D,O,parts);
const era=y=>y<1970?'pre1970':y<2000?Math.floor(y/10)*10+'s':y<2010?y<2005?'2000a':'2000b':y<2020?y<2015?'2010a':'2010b':'2020s';
const contexts=new Map();for(const [y,g,n,c,freq,f] of input){const k=era(y)+'|'+g;if(!contexts.has(k))contexts.set(k,[]);contexts.get(k).push({n,c,freq,f:{...E.features(n),...f}})}
const scores={five:{total:0,top1:0,top5:0,rareTotal:0,rareTop1:0,rareTop5:0},eight:{total:0,top1:0,top5:0,rareTotal:0,rareTop1:0,rareTop5:0},eleven:{total:0,top1:0,top5:0,rareTotal:0,rareTop1:0,rareTop5:0}};
function finish(cs,records,tag){const r=E.ranking(cs).slice(0,5).map(x=>x.n),s=scores[tag];for(const t of records){s.total+=t.c;t.hit1=t.hit1||r[0]===t.n;t.hit5=t.hit5||r.includes(t.n);if(t.hit1)s.top1+=t.c;if(t.hit5)s.top5+=t.c;if(t.freq<=5){s.rareTotal+=t.c;if(t.hit1)s.rareTop1+=t.c;if(t.hit5)s.rareTop5+=t.c}}}
function walk(cs,records,used){const step=used.length;if(step===3)finish(cs,records,'five');if(step===6)finish(cs,records,'eight');if(step===9){finish(cs,records,'eleven');return}
 const q=E.choose(D,cs,used,'balanced',step<3?3:step<6?6:9);if(!q){if(step<3)finish(cs,records,'five');if(step<6)finish(cs,records,'eight');finish(cs,records,'eleven');return}
 const groups=new Map();for(const t of records){let a=t.f[q];if(a===undefined)a=null;if(!groups.has(a))groups.set(a,[]);groups.get(a).push(t)}
 for(const [a,rs] of groups)walk(E.apply(cs,q,a),rs,[...used,q]);
}
for(const [k,records] of contexts){const [e,g]=k.split('|');walk(E.prior(D,prepared,e,g),records,[]);console.log(k,scores.five.total,scores.eight.total,JSON.stringify(scores));fs.writeFileSync(outputPath,JSON.stringify({...scores,sampleSize:input.reduce((s,r)=>s+r[3],0),seed:Number(process.env.SAMPLE_SEED||20261219),method:'seeded sample weighted by observation count; exact simulated answers; cumulative across result screens up to each question limit; not independent or representative'},null,2))}
