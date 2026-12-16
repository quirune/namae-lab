const assert=require('node:assert/strict');
const E=require('../../docs/engine.js');
const n='こはる',f=E.features(n);
assert.equal(f.mouth_profile,21); // お・あ・う, unordered
assert.equal(f.speech_profile,41);
assert.equal(E.features('きゃ').mouth_profile,1);
assert.equal(E.features('きゅ').mouth_profile,4);
const cs=[{n,p:1,f,o:{}},{n:'あい',p:.1,f:E.features('あい'),o:{}}];
const softened=E.apply(cs,'mouth_profile',f.mouth_profile^2^4);
assert.ok(softened.some(c=>c.n===n&&c.p>0&&c.p<1));
assert.ok(!Object.keys(E.questions).some(q=>/first|last|second|third|penultimate/.test(q)));
console.log('PASS: global sound profile, small kana, tolerance of two checklist errors, no character-position questions.');
