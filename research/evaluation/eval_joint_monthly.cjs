// Local-only evaluation, from prepare_joint_monthly.py. Output aggregate scores only.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const docs=path.resolve(process.argv[3]||path.join(__dirname,'../../docs'));
const m=JSON.parse(fs.readFileSync(path.join(docs,'data/manifest.json')));
const packed=k=>JSON.parse(z.gunzipSync(Buffer.concat(m[k].map(p=>fs.readFileSync(path.join(docs,p))))));
const E=require(path.join(docs,'stats-engine.js')),d=packed('model'),p=E.prepare(d,packed('joint'),packed('seasonal'));
const cases=JSON.parse(fs.readFileSync(process.argv[2])),pri=[E.prior(d,p,'2020s','male'),E.prior(d,p,'2020s','female')],cache=new Map(),stats={};
for(const [y,g,m,n,w,t] of cases){
 const key=[g,m,w,t].join(':');
 if(!cache.has(key)){let c=E.apply(pri[g],'birth_month',m+'月');c=E.apply(c,'writing_profile',E.questions.writing_profile[2][w]);c=E.apply(c,'theme_profile',t);cache.set(key,E.ranking(c).slice(0,5).map(x=>x.n))}
 const top=cache.get(key),s=stats[y]??={total:0,top1:0,top5:0};s.total++;s.top1+=top[0]===n;s.top5+=top.includes(n);
}
console.log(JSON.stringify(stats,null,2))
