// Non-phonetic Bayesian ranking. No name characters, rows, vowels, or kana counts are requested.
// Wikidata CC0 seasonal data + Ogihara (2020) reported popular-name counts + dictionary spelling profiles.
const NameStatistics=(()=>{
 const labels=['花・植物','空・光・天気','海・水・大地','季節・時間','優しさ・愛情','強さ・健康','知性・誠実','美しさ・芸術','幸せ・願い'];
 const K=labels.length,MASKS=2**K,WIDTH=5*MASKS;
 const questions={
  birth_month:['何月生まれ？','生まれ月によって名前の傾向が変わることがあります。',Array.from({length:12},(_,i)=>(i+1)+'月')],
  writing_profile:['名前は普段どう書く？','名字を除いた下の名前の表記です。',['かなのみ','漢字1文字','漢字2文字','漢字3文字以上','漢字とかな']],
  theme_profile:['名前の漢字から連想するものは？','当てはまるものを選んでください。複数選べます。漢字がない場合や分からない場合は飛ばせます。',labels]
 };
 const Q=Object.keys(questions),YEARS=[1960,1970,1980,1990,2000,2005,2010,2015,2020],NOISE=.12;
 const sum=a=>a.reduce((s,x)=>s+x,0),zeros=n=>Array(n).fill(0),normalize=a=>{const s=sum(a);return s?a.map(x=>x/s):a};
 const bitcount=x=>{let n=0;while(x){x&=x-1;n++}return n};
 const likelihood=Array.from({length:MASKS},(_,x)=>Math.pow(1-NOISE,K-bitcount(x))*Math.pow(NOISE,bitcount(x)));
 function prepare(data,semantic,season){
   if(semantic.themes.join('|')!==labels.join('|'))throw Error('Semantic data mismatch');
   const rows=data.names.map(([n])=>{const row=season.rows[n],profile=semantic.profiles[n]||[[0,1]],w=zeros(5);for(const [k,p] of profile)w[Math.floor(k/MASKS)]+=p;return {n,ct:row?.[0]||zeros(18),mt:row?.[1]||zeros(24),joint:profile,w,boost:semantic.recent_prior[n]||zeros(18)}});
   const totals=zeros(18),monthTotals=zeros(24),genderTotals=zeros(2);
   for(const c of rows){c.ct.forEach((x,i)=>{totals[i]+=x;genderTotals[i%2]+=x});c.mt.forEach((x,i)=>monthTotals[i]+=x)}
   const weights=YEARS.map((y,e)=>YEARS.map((v,j)=>j===e?0:Math.exp(-.5*((v-y)/10)**2)));
   const bg=Array.from({length:2},(_,g)=>normalize(monthTotals.slice(g*12,g*12+12).map(x=>x+1)));
   return {rows,totals,genderTotals,weights,bg,season,semantic};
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
     const idx=i*2+g,base=(c.ct[idx]+1200*(.85*near+.14*global+.01/prep.rows.length))/(total+1200);
     const pp=(1-prep.semantic.prior_mass[idx])*base+c.boost[idx];
     const mcounts=c.mt.slice(g*12,g*12+12),ms=sum(mcounts);
     for(let m=0;m<12;m++){const b=prep.bg[g][m];mp[m]+=pp*Math.pow((mcounts[m]+36*b)/(ms+36)/b,.75)}
     p+=pp;mass+=pp;
    }
    return {n:c.n,p:p/contexts.length,month:mp.map(x=>x/(mass||1)),joint:c.joint,w:c.w,writing:null};
   });
 }
 function apply(cs,q,a){
   if(a===null)return cs;
   if(q==='theme_profile'){
     if(!Number.isInteger(a)||a<0||a>=MASKS)return cs;
     return cs.map(c=>{
       const w=c.writing;
       let z=0;for(const [k,p] of c.joint){if(w===null||Math.floor(k/MASKS)===w)z+=p*likelihood[(k%MASKS)^a]}
       const denom=w===null?1:.94*c.w[w]+.06/5;
       const smoothed=.94*z+.06/(w===null?MASKS:WIDTH);
       return {...c,p:c.p*smoothed/denom};
     });
   }
   const i=questions[q][2].indexOf(a);
   if(i<0)return cs;
   if(q==='birth_month')return cs.map(c=>({...c,p:c.p*c.month[i]}));
   if(q==='writing_profile')return cs.map(c=>({...c,p:c.p*(.94*c.w[i]+.06/5),writing:i}));
   return cs;
 }
 function choose(data,cs,used){return Q.find(x=>!used.includes(x))||null}
 const ranking=cs=>[...cs].sort((a,b)=>b.p-a.p||a.n.localeCompare(b.n,'ja'));
 return {questions,multi:{theme_profile:labels.map(l=>[l,''])},prepare,prior,apply,choose,ranking};
})();
if(typeof module!=='undefined')module.exports=NameStatistics;
