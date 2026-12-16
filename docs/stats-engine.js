// Non-phonetic, up-to-seven-question Bayesian ranking.
// Joint cohort-specific evidence plus public dictionary spelling/meaning profiles.
const NameStatistics=(()=>{
 const labels=['花・植物','空・光・天気','海・水・大地','季節・時間','優しさ・愛情','強さ・健康','知性・誠実','美しさ・芸術','幸せ・願い','家族・人','色・宝石','数・順番'];
 const K=labels.length,M=2**K,W=5*M;
 const questions={
  birth_month:['何月生まれ？','生まれ月によって名前の傾向が変わることがあります。',Array.from({length:12},(_,i)=>(i+1)+'月')],
  writing_profile:['名前は普段どう書く？','名字を除いた下の名前の表記です。',['かなのみ','漢字1文字','漢字2文字','漢字3文字以上','漢字とかな']],
  theme_profile:['名前の漢字から連想するものは？','当てはまるものを選んでください（複数可）。分からなければ飛ばせます。',labels],
  complexity:['名前の漢字は、どんな見た目？','画数を数えなくて大丈夫。見た目の印象で選んでください。',['漢字を使わない','どれもすっきりしている','すっきりした字と細かい字がある','どれも細かい・複雑']],
  kanji_familiarity:['名前の漢字を、名前以外でも見かける？','看板や本、普段の文章で見かけるかを思い出してみてください。',['漢字を使わない','どの字もよく見かける','珍しい字もある','どの字もあまり見かけない']],
  frequency_experience:['同じ読みの名前の人を知ってる？','漢字が違っていても、読みが同じなら含めてください。',['知っている','思い当たらない']]

 };
 const Q=['birth_month','writing_profile','theme_profile','complexity','kanji_familiarity'],YEARS=[1960,1970,1980,1990,2000,2005,2010,2015,2020];
 const sum=a=>a.reduce((s,x)=>s+x,0),zeros=n=>Array(n).fill(0),normalize=a=>{const s=sum(a);return s?a.map(x=>x/s):a};
 const bitcount=x=>{let n=0;while(x){x&=x-1;n++}return n};
 function collapse(a){const z=new Map();for(const [k,v] of a)z.set(k%W,(z.get(k%W)||0)+v);return [...z]}
 function prepare(data,joint,season){
   const detailed=Array.isArray(joint.features);
   if(joint.themes.join('|')!==labels.join('|')||joint.mode!=='joint')throw Error('Joint model mismatch');
   const rows=data.names.map(([n,old])=>{const row=season.rows[n],dprofile=joint.profiles[n]||[[0,1]],profile=detailed?collapse(dprofile):dprofile,w=zeros(5);for(const [k,p] of profile)w[Math.floor(k/M)]+=p;return {n,old,ct:row?.[0]||zeros(18),mt:row?.[1]||zeros(24),profile,dprofile,w,boost:joint.joint_boost[n]||{},base:zeros(18)}});
   const totals=zeros(18),monthTotals=zeros(24),genderTotals=zeros(2);
   for(const c of rows){c.ct.forEach((x,i)=>{totals[i]+=x;genderTotals[i%2]+=x});c.mt.forEach((x,i)=>monthTotals[i]+=x)}
   const weights=YEARS.map((y,e)=>YEARS.map((v,j)=>j===e?0:Math.exp(-.5*((v-y)/10)**2)));
   const bg=Array.from({length:2},(_,g)=>normalize(monthTotals.slice(g*12,g*12+12).map(x=>x+1)));
   const norm=zeros(18);
   for(let i=0;i<9;i++)for(let g=0;g<2;g++){
     const k=i*2+g,ww=weights[i].map((x,j)=>x*Math.min(1,totals[j*2+g]/300)),wSum=sum(ww);
     for(const c of rows){
       const global=sum(YEARS.map((_,j)=>c.ct[j*2+g]))/Math.max(genderTotals[g],1);
       const near=wSum?sum(ww.map((w,j)=>w*c.ct[j*2+g]/Math.max(1,totals[j*2+g])))/wSum:global;
       const base=(c.ct[k]+1200*(.85*near+.14*global+.01/rows.length))/(totals[k]+1200);
       c.base[k]=Math.pow(Math.max(1e-15,(1-joint.tail)*base+joint.tail*c.old[k]),joint.alpha);norm[k]+=c.base[k]
     }
   }
   for(const c of rows)c.base=c.base.map((p,k)=>p/norm[k]*(1-joint.prior_mass[k]));
   const likelihood=Array.from({length:M},(_,x)=>Math.pow(1-joint.noise,K-bitcount(x))*Math.pow(joint.noise,bitcount(x)));
   return {rows,bg,season,joint,likelihood,detailed};
 }
 function prior(data,prep,era,gender){
   const e=data.eras.findIndex(x=>x[0]===era),gs=gender==='male'?[0]:gender==='female'?[1]:[0,1],es=e<0?YEARS.map((_,i)=>i):[e],contexts=es.flatMap(i=>gs.map(g=>[i,g]));
   return prep.rows.map(c=>{
    let p=0,mp=zeros(12),dictBase=0,obsMap=new Map();
    for(const [i,g] of contexts){
     const idx=i*2+g,db=c.base[idx]/contexts.length;
     dictBase+=db;let om=0;
     for(const [k,v] of c.boost[idx]||[]){const value=v/contexts.length;om+=value;obsMap.set(k,(obsMap.get(k)||0)+value)}
     const pp=db+om,mcounts=c.mt.slice(g*12,g*12+12),ms=sum(mcounts);
     for(let m=0;m<12;m++){const b=prep.bg[g][m];mp[m]+=pp*Math.pow((mcounts[m]+36*b)/(ms+36)/b,.75)}
     p+=pp;
    }
    const dobs=[...obsMap],obs=prep.detailed?collapse(dobs):dobs,obsTotal=sum(obs.map(x=>x[1])),ow=zeros(5);for(const [k,v] of obs)ow[Math.floor(k/M)]+=v;
    return {n:c.n,p,initialPrior:p,dictBase,obs,dobs,obsTotal,ow,profile:c.profile,dprofile:c.dprofile,w:c.w,month:mp.map(x=>x/(p||1)),monthMultiplier:1,rareMultiplier:1,writing:null,theme:null,complexity:null,kanji_familiarity:null,likelihood:prep.likelihood,detailNoise:prep.joint.detail_noise??.15,rareWeight:prep.joint.rare_mode_weight??1000};
   });
 }
 function rare(cs,weight){
   return cs.map(c=>{const factor=1/(1+(weight??c.rareWeight)*c.initialPrior);return {...c,p:c.p*factor/c.rareMultiplier,rareMultiplier:factor}})
 }
 function recompute(c){
   const w=c.writing,t=c.theme,da=c.complexity,db=c.kanji_familiarity,hasDetail=da!==null||db!==null,err=c.detailNoise;
   function likelihood(k){
     const f=k%W;if(w!==null&&Math.floor(f/M)!==w)return 0;
     let x=t===null?1:c.likelihood[(f%M)^t];
     if(hasDetail){const z=Math.floor(k/W);if(da!==null)x*=z%4===da?1-err:err/3;if(db!==null)x*=Math.floor(z/4)===db?1-err:err/3}
     return x;
   }
   let d=0,o=0;
   for(const [k,v] of hasDetail?c.dprofile:c.profile)d+=v*likelihood(k);
   for(const [k,v] of hasDetail?c.dobs:c.obs)o+=v*likelihood(k);
   const floor=.06/(w===null?1:5)/(t===null?1:M)/(da===null?1:4)/(db===null?1:4);
   return {...c,p:c.monthMultiplier*c.rareMultiplier*(c.dictBase*(.94*d+floor)+.94*o+floor*c.obsTotal)}
 }
 function apply(cs,q,a){
   if(a===null)return cs;
   if(q==='theme_profile'){
     if(!Number.isInteger(a)||a<0||a>=M)return cs;
     return cs.map(c=>recompute({...c,theme:a}));
   }
   if(q==='frequency_experience')return a==='思い当たらない'?rare(cs,300):cs;
   const i=questions[q]?.[2].indexOf(a);if(i===undefined||i<0)return cs;
   if(q==='birth_month')return cs.map(c=>({...c,p:c.p*c.month[i]/c.monthMultiplier,monthMultiplier:c.month[i]}));
   if(q==='writing_profile')return cs.map(c=>recompute({...c,writing:i}));
   if(q==='complexity'||q==='kanji_familiarity')return cs.map(c=>recompute({...c,[q]:i}));
   return cs;
 }
 function choose(data,cs,used){
   const kana=cs[0]?.writing===0;
   const qs=kana?['birth_month','writing_profile','frequency_experience']:Q;
   return qs.find(x=>!used.includes(x))||null
 }
 const ranking=cs=>[...cs].sort((a,b)=>b.p-a.p||a.n.localeCompare(b.n,'ja'));
 return {questions,multi:{theme_profile:labels.map(l=>[l,''])},prepare,prior,apply,choose,ranking,rare};
})();
if(typeof module!=='undefined')module.exports=NameStatistics;
