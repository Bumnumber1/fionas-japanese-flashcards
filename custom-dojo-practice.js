// The picker and the dojo use the same eligibility and URL validation.
(() => {
  'use strict';
  const dictionarySpellings = { 'ふく': ['服'], 'ぼうし': ['帽子'], 'くつ': ['靴'], 'くつした': ['靴下'],
    'ぼく': ['僕'], 'うれしい': ['嬉しい'], 'かわいい': ['可愛い'], 'かっこいい': ['格好いい', '格好良い'] };
  function targets(items, mode) {
    if (mode === 'read') return items.filter(item => item.kind === 'word' || Boolean(item.read));
    if (mode !== 'write') return [];
    const paths = window.KVG_DATA || {};
    const characters = items.filter(item => item.kind === 'character');
    const choices = characters.length ? characters : items;
    return choices.filter(item => [...item.jp].every(char =>
      Array.isArray(paths[char]) && paths[char].length > 0));
  }

  function fromSelection(hash, mode) {
    try {
      const ids = JSON.parse(decodeURIComponent(hash.slice(1)));
      const catalog = window.CustomPracticeData.items;
      if (!Array.isArray(ids) || ids.length > catalog.length) return [];
      const selected = new Set(ids);
      const items = catalog.filter(item => selected.has(item.id));
      if (items.length !== selected.size) return [];
      return targets(items, mode);
    } catch (_) { return []; }
  }

  function question(items, mode, recent, techniqueId) {
    const fresh = items.filter(item => !recent.includes(item.id));
    // After the recent window covers a small selection, return to the least
    // recently practised card. A one-card selection always remains playable.
    const item = fresh.length ? fresh[Math.floor(Math.random() * fresh.length)] :
      items.reduce((least, choice) => recent.lastIndexOf(choice.id) < recent.lastIndexOf(least.id) ? choice : least);
    const base = { id: item.id, techniqueId, challengeKind: 'basic', difficulty: 'basic', challengeLabel: 'Custom practice',
      script: item.script || (/^[ァ-ヶー]+$/u.test(item.jp) ? 'katakana' : 'hiragana'), meaning: item.en, reading: item.romaji,
      chars: [...item.jp], practiceWord: item.kind === 'word', particle: item.pos === 'particle' };
    if (mode === 'write') {
      const kanji = item.script === 'kanji';
      return { ...base, mode: kanji ? 'kanji-write' : 'kana-write', prompt: kanji || base.practiceWord || !item.read ? item.en : item.romaji,
        answer: item.jp, reading: kanji ? item.read : item.romaji || item.en };
    }
    if (item.kind === 'character' && item.script !== 'kanji') {
      return { ...base, mode: 'kana-read', prompt: item.jp, answer: item.romaji };
    }
    const expectedKana = item.read || item.jp;
    const aliases = base.particle && window.DojoVoice ? DojoVoice.aliasesFor({ mode: 'kana-read', prompt: expectedKana }) :
      dictionarySpellings[item.jp] || [];
    return { ...base, mode: 'word-read', prompt: item.jp, expectedKana, answer: item.en,
      // Japanese dictation can use the grammatical spelling は for spoken wa.
      // This spelling is literal evidence, so the explicit roman "ha" stays wrong.
      dictationSpelling: base.particle ? item.jp : undefined,
      voiceAliases: item.script === 'kanji' ? [item.jp] : aliases };
  }
  window.CustomDojoPractice = { targets, fromSelection, question };
})();
