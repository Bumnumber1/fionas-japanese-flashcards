'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = { console, CURRICULUM:{}, addEventListener(){}, document:{addEventListener(){}} };
app.window = app;
vm.createContext(app);
for (const file of ['curriculum.js','curriculum_y1.js','year1-review-data.js','wordcats.js','garden-material.js',
    'custom-practice-data.js','activities.js','custom-practice-activities.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),app,{filename:file});
}
const adapter = app.CustomPracticeActivities;
const material = (...ids) => app.GardenMaterial.buildCustom(ids);
const ready = m => Array.from(adapter.list(m).filter(row => row.available), row => row.key);
let launch;
app.Activities.startCustom = (key, host, data) => { launch = data; return {teardown(){}}; };
function dataFor(key, m) {
    assert.ok(adapter.start(key, {}, m), key + ' should launch');
    return launch;
}
const selected = material('word:ねこ','word:うさぎ','character:ネ');
const all = material(...app.CustomPracticeData.items.map(item => item.id));
assert.equal(ready(material()).length, 0);
assert.equal(ready(all).length, 19);
assert.ok(ready(selected).includes('memory'));
const allowed = new Set(selected.items.map(item => item.jp));
for (const key of ready(selected).filter(key => !['flashcards','trace'].includes(key))) {
    const data = dataFor(key, selected);
    assert.ok(data.pool.every(item => allowed.has(item.jp)), 'Every ' + key + ' card comes from the selection');
    assert.equal(data.strictPool, true);
}
assert.equal(adapter.start('bingo',{}, selected), null);
assert.equal(adapter.start('unlisted',{}, selected), null);
assert.deepEqual(ready(material('character:ー')).sort(), ['flashcards','trace']);
assert.deepEqual(Array.from(dataFor('trace',material('character:ー')).writing.chars), ['ー']);
assert.ok(ready(material('character:ー','character:っ')).includes('memory'));
assert.ok(!ready(material('word:ほし')).includes('kanjimatch'));
assert.ok(ready(material('character:星','character:木')).includes('kanjimatch'));
const wordsOnly = material('word:き','word:ほし');
assert.deepEqual(Array.from(dataFor('trace',wordsOnly).writing.chars).sort(), ['き','ほ','し'].sort());
assert.deepEqual(Array.from(dataFor('kanjimatch',wordsOnly).kanjiPool, item => item.char).sort(), ['木','星'].sort());
const explicit = material('word:き','word:ほし','character:ン');
assert.deepEqual(Array.from(dataFor('trace',explicit).writing.chars), ['ン']);
assert.ok(!ready(explicit).includes('kanjimatch'), 'A checked writing target replaces automatic word kanji');
assert.ok(!ready(material('word:せんせい')).includes('shop'));
assert.ok(ready(material('word:シャツ')).includes('shop'));
assert.ok(ready(material('word:ほん')).includes('counters'));
assert.ok(ready(material('word:ほし')).includes('counters'));
assert.ok(ready(material('word:ぬいぐるみ')).includes('counters'));
assert.ok(!ready(material('word:うさぎ')).includes('counters'));
const sameSound = material('character:ア','character:あ');
assert.ok(!ready(sameSound).includes('listen'), 'Identical spoken kana cannot be listening distractors');
const sounds = dataFor('listen',material('word:は','character:ア'));
assert.deepEqual(Array.from(sounds.pool, item => item.jp).sort(), ['は','ア'].sort());
const spoken = [];
app.recordSpoken = line => spoken.push(line);
vm.runInContext('JpSpeech.speak = recordSpoken; JpSpeech.stop = () => {};', app);
sounds.speak('は');
assert.deepEqual(spoken,['わ'], 'A selected topic particle uses its taught sound');
const writing = dataFor('trace', material('word:は','character:は','character:ー'));
writing.speak('は'); writing.speak('ー');
assert.deepEqual(spoken,['わ','は'], 'The writing game uses character readings, and a silent mark has none');
assert.equal(writing.writing.canSpeak('ー'), false);
const gaps = dataFor('blank', all);
assert.ok(gaps.examples.length && gaps.examples.every(line => line.tokens.some(t => gaps.pool.some(w => w.jp===t))));

// The reveal card owns one delegated listener. Closing and reopening must not
// keep the old deck alive, and a silent writing mark must never offer speech.
const listeners = new Map();
const host = {innerHTML:'', addEventListener(event,fn){ listeners.set(event,fn); },
    removeEventListener(event,fn){ if(listeners.get(event)===fn) listeners.delete(event); }, querySelector(){return null;}};
const click = action => listeners.get('click')({target:{closest(){return {dataset:{action}};}}});
const run = adapter.start('flashcards',host,material('character:ー'),null,()=>{});
assert.doesNotMatch(host.innerHTML,/long vowel mark|data-action="hear"/);
click('flip');
assert.match(host.innerHTML,/long vowel mark/);
run.teardown();
assert.equal(listeners.size,0);
const mixed = adapter.start('flashcards',host,material('word:ねこ','character:ー'),null,()=>{});
assert.match(host.innerHTML,/ねこ|ー/); click('next'); assert.match(host.innerHTML,/Card 2 of 2/);
click('next'); assert.match(host.innerHTML,/Card 1 of 2/); click('shuffle'); assert.match(host.innerHTML,/Card 1 of 2/);
mixed.teardown();
console.log('Custom Arcade eligibility, scoped prompts and distractors, character readings, and Flashcards passed.');
