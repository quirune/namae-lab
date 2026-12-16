(async()=>{
'use strict';
const E=NameEngine, app=document.querySelector('#app');
const node=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const btn=(p,text,cls,fn)=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;p.append(b);return b};
const fmt=x=>Number(x).toLocaleString('ja-JP');
let data, orth, parts, bench, prepared;
async function packed(key,manifest){
 const paths=manifest[key];const parts=await Promise.all(paths.map(async p=>{const r=await fetch(p);if(!r.ok)throw Error(p);return r.arrayBuffer()}));
 const bytes=new Uint8Array(parts.reduce((n,x)=>n+x.byteLength,0));let offset=0;for(const p of parts){bytes.set(new Uint8Array(p),offset);offset+=p.byteLength}
 if(typeof DecompressionStream==='undefined')throw Error('modern browser required');
 return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text())
}
try{
 const manifest=await (await fetch('data/manifest.json?rev=easy-20261216')).json();
 [data,orth,parts,bench]=await Promise.all([packed('model',manifest),packed('orthography',manifest),packed('kanji_parts',manifest),fetch('benchmark.json?rev=easy-20261216').then(r=>r.json())]);if(parts.distributions.length!==data.names.length)throw Error("component data mismatched");prepared=E.prepare(data,orth,parts)
}catch(err){app.replaceChildren(node('p','データを読み込めませんでした。最新のブラウザで再読み込みしてください。','wait'));btn(app,'もう一度読み込む','primary',()=>location.reload());return}
let history=[],current=location.hash==='#about'?'info':location.hash==='#privacy'?'privacy':'intro',previous='intro',limit=5,run=0,feedback='',correct=false,correctName='',rejected=new Set(),drafts=new Map();
const jump=()=>window.scrollTo({top:0,behavior:'auto'});
function route(view='intro'){window.history.replaceState(null,'',location.pathname+location.search+(view==='info'?'#about':view==='privacy'?'#privacy':''))}
function home(){history=[];rejected.clear();drafts.clear();route();limit=5;current='intro';feedback='';correct=false;render();jump()}
function play(){history=[];rejected.clear();drafts.clear();route();limit=5;current='game';feedback='';correct=false;render();jump()}
function answer(q,a){drafts.set(q,a);history.push({q,a});current='game';feedback='';correct=false;render();jump()}
function back(){history.pop();rejected.clear();if(history.length<5)limit=5;current=history.length?'game':'intro';feedback='';correct=false;render();jump()}
function state(){
 let cs=E.prior(data,prepared,history.find(x=>x.q==='era')?.a||null,history.find(x=>x.q==='gender')?.a||null),used=[];
 for(const h of history){if(h.q==='era'||h.q==='gender')continue;used.push(h.q);cs=E.apply(cs,h.q,h.a)}
 return {cs:cs.filter(c=>!rejected.has(c.n)),used}
}
function intro(){
 const s=node('section',undefined,'intro'),title=node('h1');
 title.append(document.createTextNode('あなたの名前、'),document.createElement('br'),document.createTextNode('当ててみます'),node('span','。'));
 s.append(title,node('p','名前の統計といくつかの質問から、下の名前を推理します。最初は5問（複数選択あり）。分からない質問は飛ばして大丈夫です。'));
 btn(s,'はじめる','primary',play);app.append(s);
}
function question(q,cs){
 const s=node('section',undefined,'question'),step=history.length,progress=node('div',undefined,'status');
 progress.append(node('span',(step+1)+' / '+limit+' 問'),node('span',step>=5?'追加の推理':''));
 const rule=node('div',undefined,'rule'),i=node('i');i.style.width=((step+1)/limit*100)+'%';rule.append(i);
 let title,hint,opts;
 if(q==='era'){title='生まれた年代は？';hint='だいたいで大丈夫です。';opts=data.eras}
 else if(q==='gender'){title='名前の性別区分は？';hint='統計上の傾向を使います。答えたくない場合は飛ばしてください。';opts=[['female','女性'],['male','男性']]}
 else{const def=E.questions[q];title=def[0];hint=def[1];opts=def[2].map(a=>[a,a])}
 const h=node('h1',title);h.tabIndex=-1;s.append(progress,rule,h,node('p',hint,'hint'));
 const choices=node('div',undefined,q==='shape_profile'?'choices group-choices':'choices');
 if(E.multi[q]){
   let mask=drafts.get(q)??0;const selected=E.multi[q];const buttons=[];
   selected.forEach(([lab,example],j)=>{const b=btn(choices,'','option multi-option',()=>{mask^=2**j;drafts.set(q,mask);b.setAttribute('aria-pressed',String(!!(mask&2**j)));next.textContent=mask?'次へ':'該当なしで進む'});b.setAttribute('aria-pressed',String(!!(mask&2**j)));const words=node('span',undefined,'option-copy');words.append(node('span',lab));if(example)words.append(node('small',example));const tick=node('span','✓','tick');tick.setAttribute('aria-hidden','true');b.append(words,tick);buttons.push(b)});
   s.append(choices);const next=btn(s,mask?'次へ':'該当なしで進む','primary choose-next',()=>answer(q,mask));
 }else{for(const [id,lab] of opts)btn(choices,lab,'option',()=>answer(q,id));s.append(choices);}
 const controls=node('div',undefined,'controls');if(step>0)btn(controls,'前に戻る','',back);btn(controls,'わからない・答えない','skip',()=>answer(q,null));s.append(controls);
 app.replaceChildren(s);h.focus({preventScroll:true})
}
function result(cs){
 const sorted=E.ranking(cs),s=node('section',undefined,'result');
 s.append(node('div',sorted.length?'あなたの名前は…':'推理できませんでした','label'),node('h1',(correct?correctName:sorted[0]?.n)||'？','guess'));
 if(sorted.length&&!correct)s.append(node('p','どうでしょう？'));
 if(sorted.length){
   if(!correct){const ctl=node('div',undefined,'twocol');btn(ctl,'当たり！','primary',()=>{feedback='やった！ 当たりました。';correctName=sorted[0].n;correct=true;drawResult(cs)});btn(ctl,'違う','secondary',()=>{rejected.add(sorted[0].n);feedback='もう少し推理してみます。';correct=false;drawResult(cs.filter(c=>!rejected.has(c.n)))});s.append(ctl);}
   if(feedback)s.append(node('div',feedback,'notice'));
   if(!correct&&history.length<11&&history.length>=5&&cs.length>1&&E.choose(data,cs,history.filter(x=>!['era','gender'].includes(x.q)).map(x=>x.q),'balanced',9))btn(s,'追加の3問で再推理','primary more',()=>{limit=Math.min(11,history.length+3);feedback='';current='game';render();jump()});
   if(!correct&&sorted.length>1){const alt=node('div',undefined,'others');alt.append(node('h2','ほかに考えられる名前'));
      sorted.slice(1,5).forEach((x,i)=>{const b=btn(alt,'','',()=>{feedback=x.n+' だったんですね！';correctName=x.n;correct=true;drawResult(cs)});b.append(node('span',(i+2)+'位'),node('strong',x.n),node('span','これが正解'))});s.append(alt)}
 }else s.append(node('p','辞書にない読みや、回答が異なる場合は見つけられないことがあります。'));
 btn(s,'回答を変更する','text-button',back);s.append(document.createTextNode('　'));btn(s,'もう一度遊ぶ','text-button',play);app.append(s);
}
function drawResult(cs){run++;current='game';app.replaceChildren();result(cs)}
function game(token){
 if(history.length<2){question(history.length?'gender':'era',[]);return}
 app.replaceChildren(node('p','次の質問を考えています…','wait'));
 setTimeout(()=>{if(token!==run||current!=='game')return;const {cs,used}=state();const q=history.length<limit?E.choose(data,cs,used,'balanced',limit-2):null;if(q)question(q,cs);else{app.replaceChildren();result(cs)}},15)
}
function info(){
 const el=node('section',undefined,'info'),a=data.audit;
 el.append(node('h1','このサイトについて'),node('p','日本語の名前の「読み」を推理するクイズです。文字を1つずつ尋ねるのではなく、年代・名前全体の文字の特徴・漢字表記の傾向を使います。'));
 el.append(node('h2','利用しているデータ'),node('p',fmt(a.unique_model_readings)+'種類の読み、'+fmt(orth.audit.dictionary_pairs)+'通りの辞書上の読みと表記の組み合わせ。JMnedict・KANJIDIC2・KRADFILE・日本人姓名辞書・NDL/Wikidata由来の集計を使用しています。'));
 el.append(node('h2','精度について'),node('p','名前の一文字ずつを尋ねず、全体のひらがなの形や表記の特徴を使って候補を絞ります。推定は辞書と統計に基づくもので、実際の利用者の正答率や母集団の頻度を保証しません。'));
 if(bench.paired){const p=bench.paired,t=node('table'),h=node('tr');['質問数','1位','5位以内'].forEach(x=>h.append(node('th',x)));t.append(h);for(const [label,b] of [['5問',p.five],['最大8問',p.eight],['最大11問',p.eleven]])if(b){let r=node('tr');r.append(node('td',label),node('td',(100*b.top1/b.total).toFixed(1)+'%'),node('td',(100*b.top5/b.total).toFixed(1)+'%'));t.append(r)}el.append(node('p','表記と読みの両方がある研究データから、出現数に応じて無作為抽出した'+fmt(p.sampleSize)+'件での模擬回答（複数選択を含む）。追加質問の結果は、それ以前に表示した正解も含む累積値です。'),t);if(p.eleven?.rareTotal)el.append(node('p','研究データで5回以下しか出現しなかった読み（'+fmt(p.eleven.rareTotal)+'件）では、最大11問で5位以内 '+(100*p.eleven.rareTop5/p.eleven.rareTotal).toFixed(1)+'% でした。実利用者での正答率ではありません。'))}
 el.append(node('h2','プライバシー'),node('p','回答は端末内だけで処理し、保存・送信しません。'));
 app.append(el);
}
function legal(){app.append(document.querySelector('#legal-content').content.cloneNode(true))}
function render(){const t=++run;app.replaceChildren();document.querySelector('#method').setAttribute('aria-pressed',String(current==='info'));document.querySelector('#privacy').setAttribute('aria-pressed',String(current==='privacy'));if(current==='intro')intro();else if(current==='info')info();else if(current==='privacy')legal();else game(t)}
function showInfo(view){if(current===view){current=previous;route(current)}else{if(current!=='info'&&current!=='privacy')previous=current;current=view;route(view)}render();jump()}
document.querySelector('#home').onclick=home;document.querySelector('#method').onclick=()=>showInfo('info');document.querySelector('#privacy').onclick=()=>showInfo('privacy');render();
})();
