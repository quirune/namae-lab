const assert=require('node:assert/strict'),fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
const docs=process.argv[2]||path.join(__dirname,'../../docs');
const E=require(path.resolve(docs,'stats-engine.js'));
const manifest=JSON.parse(fs.readFileSync(path.join(docs,'data/manifest.json')));
const packed=key=>JSON.parse(z.gunzipSync(Buffer.concat(manifest[key].map(p=>fs.readFileSync(path.join(docs,p))))));
const d=packed('model'),o=packed('detail'),s=packed('seasonal'),prep=E.prepare(d,o,s);
assert.deepEqual(Object.keys(E.questions),['birth_month','writing_profile','theme_profile','complexity','kanji_familiarity','frequency_experience']);
assert.equal(s.audit.train,93348);
assert.equal(o.audit.aggregate_observations,7779);
assert.equal(E.multi.theme_profile.length,12);
for(const [era,gender] of [['2000b','female'],['pre1970','male'],[null,null]]){
 let cs=E.prior(d,prep,era,gender),used=[];
 for(const a of ['5月','漢字2文字',1<<4,E.questions.complexity[2][2],E.questions.kanji_familiarity[2][1]]){
  const q=E.choose(d,cs,used);assert(q);used.push(q);cs=E.apply(cs,q,a);
 }
 assert.equal(cs.length,d.names.length);assert(cs.every(c=>Number.isFinite(c.p)&&c.p>0));
 assert.equal(E.choose(d,cs,used),null);assert.equal(E.ranking(cs).slice(0,5).length,5);
 assert.equal(E.apply(cs,'birth_month',null),cs);const r=E.rare(cs);assert(r.every((c,i)=>c.p<=cs[i].p&&c.p>0));assert(r.every((c,i)=>Math.abs(E.rare([c])[0].p-c.p)<1e-14));
 console.log(era,gender,'top-5',E.ranking(cs).slice(0,5).map(c=>c.n));
}
let kana=E.apply(E.prior(d,prep,'2000b','female'),'writing_profile','かなのみ');assert.equal(E.choose(d,kana,['birth_month','writing_profile']),'frequency_experience');assert.equal(E.choose(d,kana,['birth_month','writing_profile','frequency_experience']),null);console.log('statistical model tests passed');
