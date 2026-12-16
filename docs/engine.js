// Public release model. The data is CC BY-SA 4.0; this engine has no external requests.
const NameEngine=(()=>{
  // Global phonetic traits only: no question returns a character or its row/vowel by position.
  const vowels=['あかさたなはまやらわがざだばぱぁゃゎ','いきしちにひみりぎじぢびぴぃ','うくすつぬふむゆるぐずづぶぷぅゅゔ','えけせてねへめれげぜでべぺぇ','おこそとのほもよろをごぞどぼぽぉょ'];
  const exact=new Set();const yn=x=>x?'ある':'ない';
  function features(n){
    const chars=[...n],moras=chars.filter(c=>!/[ぁぃぅぇぉゃゅょゎゕゖ]/.test(c));
    const v=[];for(const c of chars){
       const index=vowels.findIndex(x=>x.includes(c));
       if(/[ゃゅょぁぃぅぇぉゎ]/.test(c)&&index>=0&&v.length)v[v.length-1]=index;
       else if(c==='ー'&&v.length)v.push(v.at(-1));else if(index>=0)v.push(index);
    }
    const a=v.filter(x=>x===0||x===4).length, other=v.length-a, dv=new Set(v).size;
    const voiced=/[がぎぐげござじずぜぞだぢづでどばびぶべぼゔ]/.test(n), semi=/[ぱぴぷぺぽ]/.test(n);
    const special=[/ん/.test(n),/っ/.test(n),/[ゃゅょぁぃぅぇぉゎ]/.test(n),/ー/.test(n)];const count=special.filter(Boolean).length;
    const repeats=chars.length-new Set(chars).size;
    const repeatVowel=v.some((x,i)=>v.indexOf(x)!==i);
    let longSound=/ー/.test(n),previousVowel=null;for(const c of chars){const x=vowels.findIndex(group=>group.includes(c));if(/[あいうえお]/.test(c)&&previousVowel!==null&&(x===previousVowel||previousVowel===4&&x===2||previousVowel===3&&x===1))longSound=true;previousVowel=x<0?null:x;}
    const bitmask=xs=>xs.reduce((m,b,i)=>m+(b?2**i:0),0);
    const soundFlags=[voiced,semi,special[0],special[1],special[2],longSound,repeats>0];
    // Broad acoustic groups, not a separate row/column for any character.
    const toneFlags=[
      /[かきくけこがぎぐげごたちつてとだぢづでど]/.test(n),
      /[さしすせそざじずぜぞはひふへほばびぶべぼぱぴぷぺぽ]/.test(n),
      /[なにぬねのまみむめもん]/.test(n),
      /[らりるれろやゆよわをゃゅょ]/.test(n),
      /[あいうえお]/.test(n)
    ];
    const shapeFlags=[
      /[かきくけこがぎぐげご]/.test(n),
      /[たちつてとだぢづでど]/.test(n),
      /[さしすせそざじずぜぞ]/.test(n),
      /[はひふへほばびぶべぼぱぴぷぺぽ]/.test(n),
      /[なにぬねのまみむめもん]/.test(n),
      /[らりるれろやゆよわをゃゅょ]/.test(n),
      /[あいうえお]/.test(n)
    ];
    const mouthFlags=[0,1,2,3,4].map(x=>v.includes(x));
    const movementFlags=[v.some((x,i)=>i>0&&[0,4].includes(x)&&![0,4].includes(v[i-1])),v.some((x,i)=>i>0&&![0,4].includes(x)&&[0,4].includes(v[i-1])),v.some((x,i)=>i>0&&v[i-1]===x),moras.length<=2,moras.length>=4];
    const rhythmFlags=[moras.length<=2,moras.length>=4,dv<=1,dv>=3,repeatVowel,v.length>=2&&v[0]===v.at(-1),a>other,other>a];
    return {
      speech_profile:bitmask(shapeFlags),mouth_profile:bitmask(mouthFlags),movement_profile:bitmask(movementFlags),sound_traits:bitmask(soundFlags),tone_profile:bitmask(toneFlags),rhythm_profile:bitmask(rhythmFlags),
      mora_band:moras.length<=2?'2拍以下':moras.length===3?'3拍':moras.length===4?'4拍':'5拍以上',
      voiced:voiced&&semi?'両方ある':voiced?'濁音がある':semi?'半濁音がある':'どちらもない',
      special:count>1?'複数ある':special[0]?'鼻に抜ける音（ん）':special[1]?'詰まる音（っ）':special[2]?'小さい文字の音':special[3]?'長音符（ー）':'特にない',
      vowel_variety:dv>=4?'4種類以上':dv===0?'母音なし':dv+'種類',
      vowel_balance:a>other?'あ・おの響きが多い':a<other?'い・う・えの響きが多い':'同じくらい',
      repeat_sound:yn(repeats>0),repeat_vowel:yn(repeatVowel),
      vowel_adjacent:yn(v.some((x,i)=>i>0&&v[i-1]===x)),
      rhyme:v.length<2?'比較できない':v[0]===v.at(-1)?'同じ母音':'違う母音',
      vowel_only:yn(/[あいうえお]/.test(n)),
      nasal_family:yn(/[なにぬねのまみむめも]/.test(n)),
      glide_family:yn(/[ゃゅょやゆよ]/.test(n)),
      long_sound:yn(longSound),
      complexity:repeats===0?'同じ文字はない':repeats===1?'1回繰り返す':'2回以上繰り返す'
    };
  }
  const multi={
    speech_profile:[
      ['舌の奥で弾ける音','か・が の仲間'],
      ['舌先で弾ける音','た・だ の仲間'],
      ['息がすれる音','さ・ざ の仲間'],
      ['息・唇で作る音','は・ば・ぱ の仲間'],
      ['鼻に響く音','な・ま・ん の仲間'],
      ['軽く流れる音','ら・や・わ の仲間（小さいゃ・ゅ・ょも含む）'],
      ['母音だけの音','あ・い・う・え・お']
    ],
    mouth_profile:[
      ['あの響き','か・さ・た・な・は など'],
      ['いの響き','き・し・ち・に・ひ など'],
      ['うの響き','く・す・つ・ぬ・ふ など'],
      ['えの響き','け・せ・て・ね・へ など'],
      ['おの響き','こ・そ・と・の・ほ など']
    ],
    movement_profile:[
      ['途中で「あ・お」の響きに変わる','例：りな（い→あ）、ひろ（い→お）'],
      ['途中で「い・う・え」の響きに変わる','例：あき（あ→い）、こゆき（お→う）'],
      ['同じ母音が続く','例：みき'],
      ['短い響き（2拍以下）','例：あい'],
      ['長い響き（4拍以上）','例：さくらこ']
    ],
    sound_traits:[
      ['濁った音がある','が・ざ・だ・ば など'],
      ['半濁音がある','ぱ・ぴ・ぷ・ぺ・ぽ'],
      ['「ん」がある','鼻に抜ける音'],
      ['小さい「っ」がある','詰まる音'],
      ['小さい文字がある','ゃ・ゅ・ょ など（っ以外）'],
      ['伸ばすような音がある','ゆう・めい・こう・長音符（ー）など。同じ母音の直後のあいうえおも含む'],
      ['同じひらがなを繰り返す','例：ななみ']
    ],
    tone_profile:[
      ['弾けるような音','か・が・た・だ の仲間'],
      ['さ・はの仲間の響き','さ・ざ・は・ば・ぱ の仲間'],
      ['鼻に響く音','な・ま・ん の仲間'],
      ['軽く流れるような音','ら・や・わ の仲間'],
      ['母音だけの音','あ・い・う・え・お']
    ],
    rhythm_profile:[
      ['短い響き（2拍以下）','例：あい'],
      ['長い響き（4拍以上）','例：さくらこ'],
      ['母音がすべて同じ','例：みき'],
      ['母音が3種類以上','例：あけみ'],
      ['同じ母音が2回以上出る','例：はるか'],
      ['最初と最後の母音が同じ','例：はるか'],
      ['あ・おの響きが多い','名前全体の母音の半分より多い'],
      ['い・う・えの響きが多い','名前全体の母音の半分より多い']
    ]
  };
  const questions={
    speech_profile:['名前に含まれる音はどんな種類？','名前全体で、当てはまる音のグループをすべて選んでください。音の順番は関係ありません。',multi.speech_profile.map(x=>x[0])],
    mouth_profile:['名前全体にどんな母音の響きがある？','名前全体で含まれる響きを選んでください。きゃは「あ」、きゅは「う」、きょは「お」。ん・っは数えません。',multi.mouth_profile.map(x=>x[0])],
    movement_profile:['声に出したとき、響きはどう変わる？','名前の途中で、い・う・えの響きと、あ・おの響きが入れ替わるところがあれば選んでください。',multi.movement_profile.map(x=>x[0])],
    sound_traits:['名前の発音にどんな特徴がある？','当てはまるものをすべて選んでください。',multi.sound_traits.map(x=>x[0])],
    tone_profile:['名前にはどんな響きが含まれる？','順番は関係ありません。当てはまるものをすべて選んでください。',multi.tone_profile.map(x=>x[0])],
    rhythm_profile:['名前全体の響きはどんな感じ？','当てはまるものをすべて選んでください。小さいゃ・ゅ・ょは前の音と一緒に数えます。',multi.rhythm_profile.map(x=>x[0])],
    mora_band:['声に出すと何拍くらい？','例：きょうこは3拍。小さいゃ・ゅ・ょは前の音と一緒に数えます。',['2拍以下','3拍','4拍','5拍以上']],
    script:['普段、名前をどんな文字で書く？','下の名前について答えてください。',['漢字のみ','ひらがな','カタカナ','漢字とかな','その他']],
    kanji_count:['名前には漢字がいくつある？','ひらがな・カタカナだけなら0文字。',['0文字','1文字','2文字','3文字','4文字以上']],
    strokes:['名前の漢字は全部で何画くらい？','漢字だけの合計です。分からなければ飛ばしてOK。',['なし','10画以下','11〜15画','16〜20画','21〜25画','26〜30画','31画以上']],
    max_strokes:['一番画数の多い漢字は何画くらい？','分からなければ飛ばしてOK。',['なし','5画以下','6〜9画','10〜13画','14〜17画','18画以上']],
    nature:['自然や季節を連想する漢字がある？','例：花、空、海、月、春、葉。迷ったら飛ばしてOK。',['ある','ない']],
    virtue:['人柄や願いを表すような漢字がある？','例：愛、優、誠、健、幸、希。迷ったら飛ばしてOK。',['ある','ない']],
    kanji_repeat:['同じ漢字を繰り返す名前？','例：同じ漢字が2回あれば「ある」。',['ある','ない']],
    voiced:['名前に濁った音がある？','が・ざ・だ・ばなどの濁音、ぱ・ぴ・ぷ・ぺ・ぽの半濁音。',['どちらもない','濁音がある','半濁音がある','両方ある']],
    special:['発音に特徴的な音がある？','複数当てはまるなら「複数ある」。',['特にない','鼻に抜ける音（ん）','詰まる音（っ）','小さい文字の音','長音符（ー）','複数ある']],
    vowel_variety:['名前全体の母音は何種類？','例：はるかは あ・う の2種類、みきは い の1種類。',['母音なし','1種類','2種類','3種類','4種類以上']],
    vowel_balance:['どんな響きが多い？','例：はるかは あ が多く、みきは い が多い。',['あ・おの響きが多い','い・う・えの響きが多い','同じくらい']],
    nasal_family:['鼻に響く音が入っている？','な・に・ぬ・ね・の、ま・み・む・め・もが含まれるか。',['ある','ない']],
    glide_family:['やわらかくつながる「や・ゆ・よ」の音がある？','小さいゃ・ゅ・ょも含みます。',['ある','ない']],
    vowel_only:['母音だけで発音する音が入っている？','あ・い・う・え・おの音が、名前のどこかにあるか。',['ある','ない']],
    repeat_sound:['同じひらがなが繰り返される？','例：ななみには「な」が2回あります。',['ある','ない']],
    repeat_vowel:['繰り返される母音はある？','例：はるかは あ の響きが2回あります。',['ある','ない']],
    rhyme:['最初と最後の母音は同じ響き？','例：はるかは は と か が同じ あ の響き。',['同じ母音','違う母音','比較できない']],
  };
  const excludes={speech_profile:['tone_profile','nasal_family','glide_family','vowel_only'],mouth_profile:['vowel_variety'],movement_profile:['mora_band'],sound_traits:['voiced','special','repeat_sound'],tone_profile:['nasal_family','glide_family','vowel_only'],rhythm_profile:['mora_band','vowel_variety','vowel_balance','repeat_vowel','rhyme']};
  const family={script:'writing',kanji_count:'writing',strokes:'strokes',max_strokes:'strokes',repeat_vowel:'vowel_repetition',vowel_variety:'vowel_repetition',vowel_balance:'vowel_balance',rhyme:'rhyme'};
  const cost={speech_profile:.79,mouth_profile:.98,movement_profile:.67,sound_traits:.78,tone_profile:.88,rhythm_profile:.68,strokes:.82,max_strokes:.78,vowel_variety:.80,vowel_balance:.78,repeat_vowel:.84,rhyme:.82,nature:.95,virtue:.92};
  const ortho=new Set(['script','kanji_count','strokes','max_strokes','nature','virtue','kanji_repeat']);
  const softness=.06;
  function prepare(data,orth){return data.names.map(([n,w])=>{const o={}; const d=orth.distribution[n];if(d)orth.keys.forEach((q,i)=>{o[q]=Object.fromEntries(d[i])});return {n,w,f:features(n),o}})}
  function prior(data,prepared,era,gender){const es=era?data.eras.map(x=>x[0]).indexOf(era):null,gs=gender?['male','female'].indexOf(gender):null;const ix=[];for(let e=0;e<data.eras.length;e++)for(let g=0;g<2;g++)if((es===null||es===e)&&(gs===null||gs===g))ix.push(e*2+g);return prepared.map(x=>{let p=ix.reduce((s,i)=>s+x.w[i],0)/ix.length;if(gs!==null){let same=0,all=0;for(let e=0;e<data.eras.length;e++){same+=x.w[e*2+gs];all+=x.w[e*2]+x.w[e*2+1]}p*=.12+.88*(all?same/all:.5)**.9}return {...x,p}}).filter(x=>x.p>0)}
  function ranking(cs){return [...cs].sort((a,b)=>b.p-a.p||(a.n<b.n?-1:a.n>b.n?1:0))}
  function likelihood(c,q,a){if(!ortho.has(q))return c.f[q]===a?1:0;const d=c.o[q], k=questions[q][2].length;return d&&Object.keys(d).length?(1-softness)*(d[a]||0)+softness/k:1/k}
  function apply(cs,q,a){if(a===null)return cs;if(!ortho.has(q)){if(!multi[q]){const matched=cs.filter(c=>c.f[q]===a);return matched.length?matched:cs;}let best=Infinity,out=[],near=[];for(const c of cs){let x=c.f[q]^a,d=0;while(x){d++;x&=x-1}if(d<best){best=d;out=[]}if(d===best)out.push(c);if(d===0)near.push(c);else if(d===1)near.push({...c,p:c.p*.025});else if(d===2)near.push({...c,p:c.p*.0003})}return near.length?near:out}return cs.map(c=>({...c,p:c.p*likelihood(c,q,a)}))}
  function choose(data,cs,used,method='balanced',limit=3){
    if(cs.length<2||used.length>=limit)return null;
    const sorted=ranking(cs),total=sorted.reduce((s,c)=>s+c.p,0);
    const uniform=.55*total/Math.max(1,cs.length);
    const available=Object.keys(questions).filter(q=>!used.includes(q)&&(!family[q]||!used.some(x=>family[x]===family[q]))&&!used.some(x=>(excludes[x]||[]).includes(q)||(excludes[q]||[]).includes(x)));
    const globals=available.filter(q=>!ortho.has(q));
    const base=sorted[0].p+uniform;
    const split=(items,q)=>{let buckets=new Map();for(const c of items){let a=c.f[q];if(!buckets.has(a))buckets.set(a,[]);buckets.get(a).push(c)}return buckets};
    const peak=(items,q)=>{const seen=new Set();let v=0;for(const c of items){const a=c.f[q];if(!seen.has(a)){seen.add(a);v+=c.p+uniform}}return v};
    let best=null;const record=(q,score,entropy=0)=>{if(score>1e-15&&(!best||score>best.score+1e-14||Math.abs(score-best.score)<1e-14&&entropy>best.entropy))best={q,score,entropy}};
    // Compare the best global follow-up after each possible answer. This avoids
    // repeatedly asking about different aspects of a single character.
    for(const q of globals){
      const groups=split(sorted,q);if(groups.size<2)continue;
      let one=0,two=0,entropy=0;
      for(const sub of groups.values()){
        const p=sub.reduce((s,c)=>s+c.p,0)/total;if(p>0)entropy-=p*Math.log2(p);
        const top=sub[0].p+uniform;one+=top;let next=top;
        if(limit-used.length>1&&sub.length>1)for(const q2 of globals)if(q2!==q&&(!family[q]||family[q2]!==family[q])&&!(excludes[q]||[]).includes(q2)&&!(excludes[q2]||[]).includes(q))next=Math.max(next,peak(sub,q2));two+=next;
      }
      const score=(one-base+.52*(two-one))*(cost[q]??1);record(q,score,entropy);
    }
    // Orthography is probabilistic because a reading can have many spellings.
    // Compare with global questions, but avoid hard eliminations on unlisted spellings.
    const pool=sorted.slice(0,4000);
    for(const q of available.filter(x=>ortho.has(x))){
      const options=questions[q][2],k=options.length;
      let masses=new Float64Array(k),peaks=new Float64Array(k);
      for(const c of pool){const d=c.o[q],v=c.p+uniform,floor=softness/k;if(!d||!Object.keys(d).length){for(let i=0;i<k;i++){masses[i]+=v/k;peaks[i]=Math.max(peaks[i],v/k)}}else for(let i=0;i<k;i++){const x=v*((1-softness)*(d[options[i]]||0)+floor);masses[i]+=x;peaks[i]=Math.max(peaks[i],x)}}
      const mass=masses.reduce((s,x)=>s+x,0),entropy=masses.reduce((s,x)=>x>0?s-(x/mass)*Math.log2(x/mass):s,0);
      if(entropy>.12)record(q,(peaks.reduce((s,x)=>s+x,0)-base)*(cost[q]??1)*(used.length<3?.55:used.length<6?.75:1),entropy);
    }
    return best?.q??null;
  }
  function options(cs,q){return questions[q][2]}
  return {features,prepare,prior,apply,choose,ranking,options,questions,exact,ortho,multi};
})();
if(typeof module!=='undefined')module.exports=NameEngine;
