// Non-phonetic Bayesian ranking. Name characters are never requested.
// Seasonal counts: Wikidata CC0 (held-out training fold); spelling features: existing licensed dictionaries.
const NameStatistics=(()=>{
 const questions={
  birth_month:['何月生まれ？','生まれ月によって名前の傾向が変わることがあります。',Array.from({length:12},(_,i)=>(i+1)+'月')],
  writing_profile:['名前は普段どう書く？','名字を除いた下の名前の表記です。',['かなのみ','漢字1文字','漢字2文字','漢字3文字以上','漢字とかな']],
  theme_profile:['名前の漢字の意味は、どれに近い？','ご自身の印象で大丈夫です。漢字を使わない場合や迷った場合は飛ばしてください。',['自然・季節','人柄・願い','両方','その他・特になし']]
 };
 const Q=Object.keys(questions),N=12,YEARS=[1960,1970,1980,1990,2000,2005,2010,2015,2020];
 const sum=a=>a.reduce((s,x)=>s+x,0),zeros=n=>Array(n).fill(0),normalize=a=>{const s=sum(a);return s?a.map(x=>x/s):a};
 const get=(d,k)=>d?.[k]||0;
 function spell(d){
   if(!d)return Array(20).fill(.05);
   const script=Object.fromEntries(d[0]),cnt=Object.fromEntries(d[1]),pn=get(Object.fromEntries(d[4]),'ある'),pv=get(Object.fromEntries(d[5]),'ある');
   const mix=get(script,'漢字とかな'),kana=get(cnt,'0文字'),wc=[get(cnt,'1文字'),get(cnt,'2文字'),get(cnt,'3文字')+get(cnt,'4文字以上')],den=sum(wc);
   const w=[kana,...wc.map(x=>den?x*Math.max(0,1-kana-mix)/den:0),mix],t=[pn*(1-pv),(1-pn)*pv,pn*pv,(1-pn)*(1-pv)];
   const p=w.flatMap((x,i)=>t.map((y,j)=>i===0?(j===3?x:0):x*y));
   return normalize(p).map(x=>.9*x+.1/20);
 }
 function prepare(data,orth,season){
   const rows=data.names.map(([n])=>{const row=season.rows[n];return {n,ct:row?.[0]||zeros(18),mt:row?.[1]||zeros(24),joint:spell(orth.distribution[n])}});
   const totals=zeros(18),monthTotals=zeros(24),genderTotals=zeros(2);
   for(const c of rows){c.ct.forEach((x,i)=>{totals[i]+=x;genderTotals[i%2]+=x});c.mt.forEach((x,i)=>monthTotals[i]+=x)}
   const weights=YEARS.map((y,e)=>YEARS.map((v,j)=>j===e?0:Math.exp(-.5*((v-y)/10)**2)));
   const bg=Array.from({length:2},(_,g)=>normalize(monthTotals.slice(g*12,g*12+12).map(x=>x+1)));
   return {rows,totals,genderTotals,weights,bg,season};
 }
 function prior(data,prep,era,gender){
   const e=data.eras.findIndex(x=>x[0]===era),gs=gender==='male'?[0]:gender==='female'?[1]:[0,1],es=e<0?YEARS.map((_,i)=>i):[e],contexts=es.flatMap(i=>gs.map(g=>[i,g]));
   const contextParams=contexts.map(([i,g])=>{
    const ww=prep.weights[i].map((x,j)=>x*Math.min(1,prep.totals[j*2+g]/300)),wSum=sum(ww);
    return {i,g,ww,wSum,total:prep.totals[i*2+g]};
   });
   return prep.rows.map(c=>{
    let p=0,mp=zeros(12),mass=0;
    for(const {i,g,ww,wSum,total} of contextParams){
     const global=sum(YEARS.map((_,j)=>c.ct[j*2+g]))/Math.max(prep.genderTotals[g],1);
     const near=wSum?sum(ww.map((w,j)=>w*c.ct[j*2+g]/Math.max(1,prep.totals[j*2+g])))/wSum:global;
     const pp=(c.ct[i*2+g]+1200*(.85*near+.14*global+.01/prep.rows.length))/(total+1200);
     const mcounts=c.mt.slice(g*12,g*12+12),ms=sum(mcounts);
     for(let m=0;m<12;m++){const b=prep.bg[g][m];mp[m]+=pp*Math.pow((mcounts[m]+36*b)/(ms+36)/b,.75)}
     p+=pp;mass+=pp;
    }
    return {n:c.n,p:p/contexts.length,month:mp.map(x=>x/(mass||1)),joint:c.joint,writing:null};
   });
 }
 function apply(cs,q,a){
   if(a===null)return cs;
   const i=questions[q][2].indexOf(a);
   if(i<0)return cs;
   if(q==='birth_month')return cs.map(c=>({...c,p:c.p*c.month[i]}));
   if(q==='writing_profile')return cs.map(c=>({...c,p:c.p*sum(c.joint.slice(i*4,i*4+4)),writing:i}));
   if(q==='theme_profile')return cs.map(c=>{
     const w=c.writing;
     const p=w===null?sum([0,1,2,3,4].map(j=>c.joint[j*4+i])):c.joint[w*4+i]/Math.max(sum(c.joint.slice(w*4,w*4+4)),1e-8);
     return {...c,p:c.p*p}
   });
   return cs;
 }
 function choose(data,cs,used){return Q.find(x=>!used.includes(x))||null}
 const ranking=cs=>[...cs].sort((a,b)=>b.p-a.p||a.n.localeCompare(b.n,'ja'));
 return {questions,multi:{},prepare,prior,apply,choose,ranking};
})();
if(typeof module!=='undefined')module.exports=NameStatistics;
