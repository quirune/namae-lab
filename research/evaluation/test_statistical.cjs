const assert=require('node:assert/strict'),fs=require('node:fs'),z=require('node:zlib'),path=require('node:path');
const docs=process.argv[2]||path.join(__dirname,'../../docs');
const E=require(path.resolve(docs,'stats-engine.js'));
const manifest=JSON.parse(fs.readFileSync(path.join(docs,'data/manifest.json')));
const packed=key=>JSON.parse(z.gunzipSync(Buffer.concat(manifest[key].map(p=>fs.readFileSync(path.join(docs,p))))));
const d=packed('model'),o=packed('semantic'),s=packed('seasonal'),prep=E.prepare(d,o,s);
assert.deepEqual(Object.keys(E.questions),['birth_month','writing_profile','theme_profile']);
assert.equal(s.audit.train,93348);
assert.equal(o.audit.aggregate_observations,7779);
assert.equal(E.multi.theme_profile.length,9);
for(const [era,gender] of [['2000b','female'],['pre1970','male'],[null,null]]){
 let cs=E.prior(d,prep,era,gender),used=[];
 for(const a of ['5月','漢字2文字',1<<4]){
  const q=E.choose(d,cs,used);assert(q);used.push(q);cs=E.apply(cs,q,a);
 }
 assert.equal(cs.length,d.names.length);assert(cs.every(c=>Number.isFinite(c.p)&&c.p>0));
 assert.equal(E.choose(d,cs,used),null);assert.equal(E.ranking(cs).slice(0,5).length,5);
 assert.equal(E.apply(cs,'birth_month',null),cs);
 console.log(era,gender,'top-5',E.ranking(cs).slice(0,5).map(c=>c.n));
}
console.log('statistical model tests passed');
