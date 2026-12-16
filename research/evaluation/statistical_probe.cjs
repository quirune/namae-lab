// A restricted-data evaluation only; no private observations enter model weights.
// Objective, non-phonetic questions only. No subjective answer simulation.
const fs=require('node:fs'),E=require('../../docs/engine.js');
const D=require('../../docs/model.json'),O=require('../../docs/orthography.json');
const input=require('./paired_private.json'),prepared=E.prepare(D,O);
const era=y=>y<1970?'pre1970':y<2000?Math.floor(y/10)*10+'s':y<2010?y<2005?'2000a':'2000b':y<2020?y<2015?'2010a':'2010b':'2020s';
const options={kanji_count:['0文字','1文字','2文字','3文字','4文字以上'],nature:['ある','ない'],virtue:['ある','ない'],script:['漢字のみ','ひらがな','カタカナ','漢字とかな','その他']};
const stages={demographics:[],indirect:['kanji_count','nature','virtue'],scriptInstead:['script','nature','virtue']};
const groups=new Map();
for(const [year,g,n,c,freq,f] of input){
 const key=era(year)+'|'+g;
 if(!groups.has(key))groups.set(key,[]);
 groups.get(key).push({n,c,freq,f});
}
const report={};
for(const [stage,qs] of Object.entries(stages)){
 const stats={total:0,top1:0,top5:0,rareTotal:0,rareTop1:0,rareTop5:0};
 for(const [ctx,rows] of groups){
  const [er,g]=ctx.split('|'),prior=E.prior(D,prepared,er,g);
  const distinct=new Map();
  for(const r of rows){const k=qs.map(q=>r.f[q]||'').join('|');if(!distinct.has(k))distinct.set(k,[]);distinct.get(k).push(r)}
  for(const [key,rs] of distinct){
   const answers=key.split('|');
   const scored=prior.map(c=>{
    let p=c.p;
    for(let i=0;i<qs.length;i++){
     const q=qs[i],a=answers[i],d=c.o[q],k=options[q].length;
     // Nature/virtue dictionary tags cover only some meanings; soften the proxy.
     const noise=q==='nature'||q==='virtue'?.24:.10;
     if(a)p*=d&&Object.keys(d).length?(1-noise)*(d[a]||0)+noise/k:1/k;
    }
    return {n:c.n,p};
   });
   const top=E.ranking(scored).slice(0,5).map(x=>x.n);
   for(const r of rs){
    const h1=top[0]===r.n,h5=top.includes(r.n);
    stats.total+=r.c;stats.top1+=h1*r.c;stats.top5+=h5*r.c;
    if(r.freq<=5){stats.rareTotal+=r.c;stats.rareTop1+=h1*r.c;stats.rareTop5+=h5*r.c}
   }
  }
 }
 report[stage]={questions:2+qs.length,...stats};
}
console.log(JSON.stringify(report,null,2));
