'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const scope = {};
scope.window = scope;
vm.createContext(scope);
function run(file) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), scope, { filename: file });
}
for (const file of ['curriculum_y1.js', 'year1-review-data.js', 'wordcats.js', 'garden-material.js']) run(file);
const originalReview = JSON.stringify(scope.Year1Review);
const originalLessons = JSON.stringify(scope.CURRICULUM[1]);
run('custom-practice-data.js');
const { items, categories, weeks } = scope.CustomPracticeData;
const byId = new Map(items.map(item => [item.id, item]));
assert.equal(JSON.stringify(scope.Year1Review), originalReview);
assert.equal(JSON.stringify(scope.CURRICULUM[1]), originalLessons);
assert.equal(weeks.map(week => week.w).join(','), '1,2,3,4,5,6,7,8,9,10,11,12,13,14');
assert.equal(byId.size, items.length);
assert.equal(new Set(categories.map(category => category.id)).size, categories.length);
const categorized = new Set();
for (const { id, name, icon, items: members } of categories) {
  assert.ok(name && icon && members.length);
  for (const item of members) {
    assert.equal(item.categoryId, id);
    assert.equal(byId.get(item.id), item);
    assert.ok(!categorized.has(item.id), item.id);
    categorized.add(item.id);
    assert.ok(item.jp && item.en && item.weeks.length, item.id);
    assert.equal(Math.min(...item.weeks), item.week);
    assert.ok(item.weeks.every(week => Number.isInteger(week) && week >= 1 && week <= 14), item.id);
  }
}
assert.equal(categorized.size, items.length);

for (const week of weeks) {
  for (const word of week.vocab) {
    const card = byId.get('word:' + word.jp);
    assert.ok(card.weeks.includes(week.w));
    for (const field of ['jp', 'romaji', 'en', 'pos', 'emoji']) assert.equal(card[field], word[field], word.jp);
  }
  for (const jp of week.writing.chars) {
    const card = byId.get('character:' + jp);
    assert.ok(card.weeks.includes(week.w), jp);
    if (jp === 'ー' || jp === 'っ') assert.equal(card.read, '');
    else assert.ok(card.read && card.romaji, jp);
  }
}
for (const word of scope.Year1Review.catalog.words) assert.ok(byId.has(word.id), word.jp);
for (const word of scope.CURRICULUM[1].weeks.find(week => week.w === 15).vocab) {
  if (!weeks.some(week => week.vocab.some(row => row.jp === word.jp))) assert.ok(!byId.has('word:' + word.jp), word.jp);
}
assert.equal(byId.get('character:きゃ').weeks.join(','), '1,6');
assert.equal(byId.get('character:ツ').writingWeeks.join(','), '12,13');
assert.ok(byId.get('character:ツ').weeks.includes(14));
for (const word of items.filter(item => item.kind === 'word')) {
  for (const glyph of word.jp) {
    const char = byId.get('character:' + glyph);
    assert.ok(char, glyph);
    assert.ok(char.en && word.weeks.every(week => char.weeks.includes(week)), glyph);
  }
}
assert.equal(byId.get('character:こ').romaji, 'ko');
assert.equal(byId.get('character:ゾ')?.romaji || byId.get('character:ぞ').romaji, 'zo');
assert.equal(byId.get('character:ヌ').read, 'ぬ');
assert.ok(!byId.has('character:ネ'));
assert.equal(byId.get('word:を').read, 'お');
assert.equal(byId.get('word:この').categoryId, 'point');
assert.equal(byId.get('word:この').pos, 'determiner');
assert.equal(byId.get('word:シャツ').categoryId, 'people');
assert.equal(byId.get('word:てつぼう').categoryId, 'play');
assert.equal(byId.get('word:ぬいぐるみ').categoryId, 'home');

const linkedKanji = scope.GardenMaterial.build(scope.Year1Review.catalog.words.map(word => word.id)).kanji;
const kanjiCategory = categories.find(category => category.id === 'kanji');
assert.equal(kanjiCategory.items.length, linkedKanji.length);
for (const { char, read, mean, ocean, ride } of linkedKanji) {
  const card = byId.get('character:' + char);
  assert.equal(card.script, 'kanji');
  assert.equal(card.read, read); assert.equal(card.en, mean);
  assert.equal(card.ocean, ocean); assert.equal(card.ride, ride);
  assert.equal(card.romaji, byId.get('word:' + read).romaji);
}
console.log('Passed custom practice catalog checks for all ' + weeks.length + ' lessons, ' +
  items.length + ' unique items and ' + categories.length + ' categories.');
