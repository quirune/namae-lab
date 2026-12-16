// Public release model. The data is CC BY-SA 4.0; this engine has no external requests.
const NameEngine=(()=>{
  // Global phonetic traits only: no question returns a character or its row/vowel by position.
  // Only objectively visible features; no reading a vowel chart, counting strokes or
  // analysing the movement of the mouth. Group matches are independent of position.
  const yn=x=>x?'ある':'ない';
  const shapeGroups=[
    'あおぬめむみ',
    'なはほまよす',
    'ねれわるろの',
    'しつてひへくん',
    'いりこにたけ',
    'きさちせら',
    'うえかとそふ',
    'やゆを'
  ];
  const visualGroups=[
    ['輪っかのある形','あおぬねのはほまむめよるわすなみゆを'],
    ['細く長い形','いけしにりれわ'],
    ['横線が目立つ形','きこさせちたにほまよ'],
    ['カーブが目立つ形','しつてひふのるろん'],
    ['折れ曲がる形','えくそてへろ'],
    ['小さな線が離れている形','うえおかきさたなふら']
  ];
  const wordGroups=[
    ['季節・時間',['はる','なつ','あき','ふゆ','あさ','ゆう']],
    ['空・天気',['そら','はれ','ゆき','あめ','かぜ','ひかり','ほし','つき']],
    ['草花・木の実',['はな','さくら','もも','ゆり','あおい','かえで','くるみ']],
    ['海・山・川',['うみ','なみ','かわ','みず','しお','みなと','りく','やま']],
    ['色',['あお','あか','しろ','くろ','みどり']],
    ['気持ち・願い',['あい','ゆめ','こころ','のぞみ','きぼう','まこと','みらい','みのり']]
  ];
  const plain=n=>n.normalize('NFD').replace(/[\u3099\u309a]/g,'').replace(/[ぁぃぅぇぉゃゅょゎっゕゖ]/g,c=>({'ぁ':'あ','ぃ':'い','ぅ':'う','ぇ':'え','ぉ':'お','ゃ':'や','ゅ':'ゆ','ょ':'よ','ゎ':'わ','っ':'つ','ゕ':'か','ゖ':'け'})[c]).normalize('NFC');
  const bitmask=xs=>xs.reduce((m,b,i)=>m+(b?2**i:0),0);
  function features(n){
    const chars=[...n],normal=plain(n);
    const voiced=/[がぎぐげござじずぜぞだぢづでどばびぶべぼゔ]/.test(n),semi=/[ぱぴぷぺぽ]/.test(n);
    const small=/[ぁぃぅぇぉゃゅょゎっゕゖ]/.test(n);
    const repeat=chars.length!==new Set(chars).size;
    return {
      shape_profile:bitmask(shapeGroups.map(group=>[...normal].some(c=>group.includes(c)))),
      visual_profile:bitmask(visualGroups.map(([,group])=>[...normal].some(c=>group.includes(c)))),
      word_profile:bitmask(wordGroups.map(([,words])=>words.some(w=>n.includes(w)))),
      visible_traits:bitmask([chars.length<=2,chars.length>=4,voiced,semi,small,/ん/.test(n),/ー/.test(n),repeat]),
      kana_length:chars.length<=2?'1〜2文字':chars.length===3?'3文字':chars.length===4?'4文字':'5文字以上',
      voiced:yn(voiced||semi),small:yn(small),repeat_sound:yn(repeat),has_n:yn(/ん/.test(n)),
      vowel_only:yn(/[あいうえお]/.test(n)),long_mark:yn(/ー/.test(n)),

    };
  }
  const multi={
    shape_profile:shapeGroups.map(group=>[[...group].join('・'),'']),
    visual_profile:visualGroups.map(([label,group])=>[label,[...group].join("・")]),
    kanji_parts:[
      ['木・艹','例：桜・花'],
      ['水・氵','例：水・海・清'],
      ['日・月','例：明・晴'],
      ['人・亻','例：人・仁・優'],
      ['女','例：好・妃'],
      ['心・忄','例：愛・優'],
      ['口','例：和・咲（口の形）'],
      ['糸','例：結・絢']
    ],
    word_profile:wordGroups.map(([label,words])=>[label,words.join("・")]),
    visible_traits:[
      ['1〜2文字','例：あい'],
      ['4文字以上','例：さくらこ'],
      ['濁点（゛）がつく文字がある','例：ゆづき'],
      ['半濁点（゜）がつく文字がある','例：ぱん'],
      ['小さい文字がある','例：しょう、りゅう（ゃ・ゅ・ょ・っ など）'],
      ['「ん」がある','例：りん'],
      ['「ー」がある','長音符そのもの'],
      ['同じ文字が2回以上出る','例：ななみ']
    ]
  };
  const questions={
    visual_profile:['名前をひらがなで書くと、どんな形？','下の文字から、自分の名前に入っている形を選ぶだけ。が→か、ゃ→やとして考えます。',multi.visual_profile.map(x=>x[0])],
    kanji_parts:['名前の漢字に、こんな部品はある？','漢字の見た目だけで選んでください。ひらがな・カタカナだけの名前なら該当なしです。',multi.kanji_parts.map(x=>x[0])],
    word_profile:['名前の中に、身近な言葉は入っている？','例：はると→「はる」。下の言葉が読みの中にそのままあるものを選んでください。',multi.word_profile.map(x=>x[0])],
    shape_profile:['名前をひらがなにすると、どの組に当てはまる？','名前全体を見て、当てはまる組を選んでください。1文字でも入っていればOK（が→か、ゃ→や）。',multi.shape_profile.map(x=>x[0])],
    visible_traits:['ひらがなで書いた名前の特徴は？','当てはまるものを選んでください。小さい文字も1文字です。',multi.visible_traits.map(x=>x[0])],
    kana_length:['名前をひらがなで書くと何文字？','例：しょうは3文字。',['1〜2文字','3文字','4文字','5文字以上']],
    script:['名前は普段どんな文字で書く？','下の名前について答えてください。',['漢字のみ','ひらがな','カタカナ','漢字とかな','その他']],
    kanji_count:['名前に漢字は何文字ある？','ひらがなやカタカナだけなら0文字。',['0文字','1文字','2文字','3文字','4文字以上']],
    kanji_repeat:['同じ漢字を2回以上使っている？','「々」も同じ漢字として数えます。',['ある','ない']],
    voiced:['濁点（゛）や半濁点（゜）が付く文字がある？','例：ゆづき、ぱる。',['ある','ない']],
    small:['小さい文字（ゃ・ゅ・ょ・っ など）がある？','例：しょう、りゅう。',['ある','ない']],
    repeat_sound:['同じひらがなが2回以上出てくる？','例：ななみ。',['ある','ない']],
    has_n:['名前に「ん」が入っている？','例：りん、けんと。',['ある','ない']],
    vowel_only:['そのまま「あ・い・う・え・お」と書く文字がある？','例：あおい。か・き・く・け・こ などは含めません。',['ある','ない']],
    long_mark:['名前に「ー」が入っている？','伸ばす記号そのものです。',['ある','ない']],

  };
  const excludes={visible_traits:['kana_length','voiced','small','repeat_sound','has_n','long_mark']};
  const family={script:'writing',kanji_count:'writing'};
  const cost={visual_profile:.93,kanji_parts:.85,word_profile:1.0,shape_profile:.85,visible_traits:1.0,kana_length:1.0,kanji_count:1.0,script:1.0,kanji_repeat:1.0};
  const ortho=new Set(['script','kanji_count','kanji_repeat','kanji_parts']);
  const exact=new Set();
  const softness=.06;
  function prepare(data,orth,parts){return data.names.map(([n,w],i)=>{const o={}; const d=orth.distribution[n];if(d)orth.keys.forEach((q,i)=>{o[q]=Object.fromEntries(d[i])});if(parts?.distributions?.[i])o.kanji_parts=Object.fromEntries(parts.distributions[i]);return {n,w,f:features(n),o}})}
  function prior(data,prepared,era,gender){const es=era?data.eras.map(x=>x[0]).indexOf(era):null,gs=gender?['male','female'].indexOf(gender):null;const ix=[];for(let e=0;e<data.eras.length;e++)for(let g=0;g<2;g++)if((es===null||es===e)&&(gs===null||gs===g))ix.push(e*2+g);return prepared.map(x=>{let p=ix.reduce((s,i)=>s+x.w[i],0)/ix.length;if(gs!==null){let same=0,all=0;for(let e=0;e<data.eras.length;e++){same+=x.w[e*2+gs];all+=x.w[e*2]+x.w[e*2+1]}p*=.12+.88*(all?same/all:.5)**.9}return {...x,p}}).filter(x=>x.p>0)}
  function ranking(cs){return [...cs].sort((a,b)=>b.p-a.p||(a.n<b.n?-1:a.n>b.n?1:0))}
  const questionValues=q=>ortho.has(q)&&multi[q]?Array.from({length:2**multi[q].length},(_,i)=>i):questions[q][2];
  const hamming=(x,y)=>{let v=x^y,d=0;while(v){d++;v&=v-1}return d};
  function likelihood(c,q,a){
    if(!ortho.has(q))return c.f[q]===a?1:0;
    const d=c.o[q],k=ortho.has(q)&&multi[q]?2**multi[q].length:questions[q][2].length;
    if(!d||!Object.keys(d).length)return 1/k;
    if(q==='kanji_parts'){
      // A decomposition dictionary and a person's visible reading of a glyph
      // are not identical. Smooth one/two-component discrepancies.
      let mass=0;
      for(const [mask,w] of Object.entries(d)){const dist=hamming(+mask,+a);mass+=w*(dist===0?1:dist===1?.11:dist===2?.014:0)}
      return .90*mass/(1+8*.11+28*.014)+.10/k;
    }
    return (1-softness)*(d[a]||0)+softness/k;
  }
  function apply(cs,q,a){if(a===null)return cs;if(!ortho.has(q)){if(!multi[q]){const matched=cs.filter(c=>c.f[q]===a);return matched.length?matched:cs;}let best=Infinity,out=[],near=[];for(const c of cs){let x=c.f[q]^a,d=0;while(x){d++;x&=x-1}if(d<best){best=d;out=[]}if(d===best)out.push(c);if(d===0)near.push(c);else if(d===1)near.push({...c,p:c.p*.025});else if(d===2)near.push({...c,p:c.p*.0003})}return near.length?near:out}return cs.map(c=>({...c,p:c.p*likelihood(c,q,a)}))}
  function choose(data,cs,used,method='balanced',limit=3){
    if(cs.length<2||used.length>=limit)return null;
    const sorted=ranking(cs),total=sorted.reduce((s,c)=>s+c.p,0);
    const uniform=.55*total/Math.max(1,cs.length);
    const available=Object.keys(questions).filter(q=>(q!=='kanji_parts'||used.length>=3)&&!(q==='visual_profile'&&used.at(-1)==='shape_profile')&&!(q==='shape_profile'&&used.at(-1)==='visual_profile')&&!used.includes(q)&&(!family[q]||!used.some(x=>family[x]===family[q]))&&!used.some(x=>(excludes[x]||[]).includes(q)||(excludes[q]||[]).includes(x)));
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
      const options=questionValues(q),k=options.length;
      let masses=new Float64Array(k),peaks=new Float64Array(k);
      if(q==='kanji_parts'){
        let floorMass=0,floorPeak=0;
        for(const c of pool){const d=c.o[q],v=c.p+uniform,known=d&&Object.keys(d).length;
          const floor=v*(known?softness:1)/k;floorMass+=floor;floorPeak=Math.max(floorPeak,floor);
          if(known)for(const [a,w] of Object.entries(d)){const x=v*(1-softness)*w;masses[+a]+=x;peaks[+a]=Math.max(peaks[+a],x+floor)}
        }for(let i=0;i<k;i++){masses[i]+=floorMass;peaks[i]=Math.max(peaks[i],floorPeak)}
      }else for(const c of pool){const d=c.o[q],v=c.p+uniform,floor=softness/k;if(!d||!Object.keys(d).length){for(let i=0;i<k;i++){masses[i]+=v/k;peaks[i]=Math.max(peaks[i],v/k)}}else for(let i=0;i<k;i++){const x=v*((1-softness)*(d[options[i]]||0)+floor);masses[i]+=x;peaks[i]=Math.max(peaks[i],x)}}
      const mass=masses.reduce((s,x)=>s+x,0),entropy=masses.reduce((s,x)=>x>0?s-(x/mass)*Math.log2(x/mass):s,0);
      if(entropy>.12)record(q,(peaks.reduce((s,x)=>s+x,0)-base)*(cost[q]??1)*(q==='kanji_parts'?.82:used.length<3?.55:used.length<6?.75:1),entropy);
    }
    return best?.q??null;
  }
  function options(cs,q){return questions[q][2]}
  return {features,prepare,prior,apply,choose,ranking,options,questions,exact,ortho,multi};
})();
if(typeof module!=='undefined')module.exports=NameEngine;
