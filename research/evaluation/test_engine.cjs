const assert=require('node:assert/strict');
const E=require('../../docs/engine.js');
const n='こはる',f=E.features(n);
assert.equal(f.shape_profile,22); // こ、は、る belong to three unordered shape groups
assert.equal(f.kana_length,'3文字');
assert.equal(E.features('しょう').kana_length,'3文字');
assert.equal(E.features('が').shape_profile,E.features('か').shape_profile);
assert.equal(E.features('ゃ').shape_profile,E.features('や').shape_profile);
assert.equal(E.features('はると').word_profile&1,1);
assert.equal(E.features('ななみ').repeat_sound,'ある');
assert.equal(E.features('りん').has_n,'ある');
for(const [id,def] of Object.entries(E.questions)){
  assert.equal(typeof def[0],'string',id);
  assert.equal(typeof def[1],'string',id);
  assert(Array.isArray(def[2]),id);
  if(E.multi[id])assert.equal(E.multi[id].length,def[2].length,id);
}
for(const id of ['mouth_profile','movement_profile','rhythm_profile','speech_profile','mora_band','strokes','max_strokes','vowel_variety','vowel_balance','repeat_vowel','rhyme'])assert(!E.questions[id],id);
const cs=[{n,p:1,f,o:{}},{n:'あい',p:.1,f:E.features('あい'),o:{}}];
const softened=E.apply(cs,'shape_profile',f.shape_profile^2^4);
assert.ok(softened.some(c=>c.n===n&&c.p>0&&c.p<1));
assert.ok(!Object.keys(E.questions).some(q=>/first|last|second|third|penultimate/.test(q)));
console.log('PASS: simple visual traits, small kana, familiar words, tolerance of two checklist errors, no hard or positional questions.');
assert.ok(E.ortho.has('kanji_parts'));
const sample=[{n:'はな',p:1,o:{kanji_parts:{1:1}},f:E.features('はな')},{n:'あい',p:1,o:{kanji_parts:{32:1}},f:E.features('あい')}];
const conditioned=E.ranking(E.apply(sample,'kanji_parts',1));
assert.equal(conditioned[0].n,'はな');
assert(conditioned[1].p>0);
