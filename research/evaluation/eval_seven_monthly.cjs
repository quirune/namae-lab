const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const docs=path.resolve(process.argv[3]||path.join(__dirname,'../../docs')),m=JSON.parse(fs.readFileSync(path.join(docs,'data/manifest.json')));
const packed=k=>JSON.parse(z.gunzipSync(Buffer.concat(m[k].map(p=>fs.readFileSync(path.join(docs,p))))));
const E=require(path.join(docs,'stats-engine.js')),d=packed('model'),p=E.prepare(d,packed('detail'),packed('seasonal')),cases=JSON.parse(fs.readFileSync(process.argv[2]));
const pri=[E.prior(d,p,'2020s','male'),E.prior(d,p,'2020s','female')],stats={};
for(const [y,g,m,n,w,t,a,b] of cases){
 const q=E.questions;let c=E.apply(pri[g],'birth_month',m+'月');c=E.apply(c,'writing_profile',q.writing_profile[2][w]);c=E.apply(c,'theme_profile',t);
 c=E.apply(c,'complexity',q.complexity[2][a]);c=E.apply(c,'kanji_familiarity',q.kanji_familiarity[2][b]);
 const top=E.ranking(c).slice(0,5).map(x=>x.n),s=stats[y]??={total:0,top1:0,top5:0};s.total++;s.top1+=top[0]===n;s.top5+=top.includes(n);
}
console.log(JSON.stringify(stats,null,2));
