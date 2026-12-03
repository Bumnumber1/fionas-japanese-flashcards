// Selectable practice material from Year 1 lessons 1–14.
(() => {
  'use strict';
  const weeks = window.CURRICULUM[1].weeks.filter(week => week.w >= 1 && week.w <= 14);
  const words = new Map();
  const characters = new Map();

  function add(collection, item, week) {
    const previous = collection.get(item.jp);
    if (previous) {
      if (!previous.weeks.includes(week)) previous.weeks.push(week);
      previous.week = Math.min(previous.week, week);
    } else {
      collection.set(item.jp, { ...item, id: item.kind + ':' + item.jp, week, weeks: [week] });
    }
  }

  for (const week of weeks) {
    for (const word of week.vocab) add(words, { ...word, kind: 'word' }, week.w);
  }
  for (const word of window.Year1Review.catalog.words) {
    if (!word.extra) continue;
    for (const week of word.weeks) {
      if (week <= 14) add(words, { ...word, kind: 'word' }, week);
    }
  }

  // Word cards for the sentence-building forms explicitly explained in these
  // lessons, and new glossed words from lesson 14's examples and phrases.
  const sentenceWords = [
    [1, 'は', 'wa', 'topic marker', 'particle', 'わ'], [1, 'です', 'desu', 'is / am / are (polite)', 'expression'],
    [2, 'じゃないです', 'janai desu', 'is not (polite)', 'expression'],
    [4, 'を', 'o', 'direct-object marker', 'particle', 'お'], [5, 'が', 'ga', 'subject marker', 'particle'],
    [7, 'か', 'ka', 'question marker', 'particle'], [9, 'の', 'no', 'of / belonging to', 'particle'],
    [2, 'かわいい', 'kawaii', 'cute', 'i-adj'], [14, 'かわいい', 'kawaii', 'cute', 'i-adj'],
    [14, 'いぬ', 'inu', 'dog', 'noun'], [14, 'ぼく', 'boku', 'I / me (informal)', 'noun'],
    [14, 'うれしい', 'ureshii', 'happy / glad', 'i-adj'], [14, 'かっこいい', 'kakkoii', 'cool / stylish', 'i-adj'],
    [14, 'も', 'mo', 'too / also', 'particle']
  ];
  for (const [week, jp, romaji, en, pos, read] of sentenceWords) {
    add(words, { kind: 'word', jp, romaji, en, pos, read: read || jp, emoji: '🌱' }, week);
  }

  // The writing lists include digraphs and three whole words illustrating っ.
  // Preserve each taught unit, including at checkpoints where it is repeated.
  const kanaReadings = {
    きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo', ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
    しゃ: 'sha', しゅ: 'shu', しょ: 'sho', じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
    ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
    ひゃ: 'hya', ひょ: 'hyo', びゃ: 'bya', ぴゃ: 'pya', みゃ: 'mya', りゃ: 'rya',
    きって: 'kitte', がっこう: 'gakkou', ちょっと: 'chotto',
    ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o', カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
    サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so', タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to',
    ナ: 'na', ニ: 'ni', ヌ: 'nu'
  };
  const marks = { 'っ': 'small tsu (doubles the next consonant)', 'ー': 'long vowel mark' };
  const syllables = Object.fromEntries([
    ['あいうえお', 'a i u e o'], ['かきくけこ', 'ka ki ku ke ko'], ['がぎぐげご', 'ga gi gu ge go'],
    ['さしすせそ', 'sa shi su se so'], ['ざじずぜぞ', 'za ji zu ze zo'], ['たちつてと', 'ta chi tsu te to'],
    ['だぢづでど', 'da ji zu de do'], ['なにぬねの', 'na ni nu ne no'], ['はひふへほ', 'ha hi fu he ho'],
    ['ばびぶべぼ', 'ba bi bu be bo'], ['ぱぴぷぺぽ', 'pa pi pu pe po'], ['まみむめも', 'ma mi mu me mo'],
    ['やゆよ', 'ya yu yo'], ['らりるれろ', 'ra ri ru re ro'], ['わをん', 'wa wo n']
  ].flatMap(([characters, readings]) => [...characters].map((char, index) => [char, readings.split(' ')[index]])));
  const smallKana = { 'ゃ': 'ya', 'ゅ': 'yu', 'ょ': 'yo', 'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o' };
  function addKana(jp, week, taught) {
    const script = /^[ァ-ヺー]+$/u.test(jp) ? 'katakana' : 'hiragana';
    const kana = jp.replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));
    const label = marks[kana] || (smallKana[kana] && 'small ' + smallKana[kana]);
    const romaji = kanaReadings[jp] || syllables[kana] || smallKana[kana] || '';
    add(characters, { kind: 'character', jp, char: jp, script, read: label ? '' : kana, romaji,
      en: label || romaji, writingWeeks: [] }, week);
    if (taught) characters.get(jp).writingWeeks.push(week);
  }
  for (const week of weeks) {
    for (const jp of week.writing.chars) addKana(jp, week.w, true);
    for (const jp of week.writing.chars.join('')) addKana(jp, week.w, false);
  }
  for (const word of words.values()) {
    for (const jp of [...word.jp].filter(c => /^[ぁ-ゖァ-ヺー]$/u.test(c))) {
      for (const week of word.weeks) addKana(jp, week, false);
    }
  }

  // There are no dedicated kanji lessons yet. These 15 adventure characters
  // are matched to a word already taught here, using its exact game reading.
  const garden = window.GardenMaterial.build([...words.values()].map(word => word.id));
  for (const form of garden.kanji) {
    const word = words.get(form.read);
    for (const week of word.weeks) {
      add(characters, { ...form, kind: 'character', jp: form.char, romaji: word.romaji, en: form.mean, script: 'kanji' }, week);
    }
  }

  // The shared taxonomy recognizes pointing forms tagged as nouns. The review
  // describes この/その/あの as determiners, which we preserve on the actual cards.
  const groupedWords = [...words.values()].map(word => word.pos === 'determiner' ? { ...word, pos: 'noun' } : word);
  const categories = window.WordCats.groupCards(groupedWords, 1).map(group => ({
    id: group.key, name: group.label, icon: group.emoji, items: group.words.map(word => words.get(word.jp))
  }));
  // A few English glosses collide with the general taxonomy, e.g. "chin-up
  // bar" with body parts and "stuffed animal" with living animals.
  const practiceCategories = { 'てつぼう': 'play', 'なわとび': 'play', 'すなば': 'play',
    'ぬいぐるみ': 'home', 'みずいろ': 'play' };
  for (const [jp, id] of Object.entries(practiceCategories)) {
    const item = words.get(jp);
    const original = categories.find(category => category.items.includes(item));
    const destination = categories.find(category => category.id === id);
    if (original && destination && original !== destination) {
      original.items.splice(original.items.indexOf(item), 1);
      destination.items.push(item);
    }
  }
  for (const [id, name, icon] of [['hiragana', 'Hiragana', 'あ'], ['katakana', 'Katakana', 'ア'],
      ['kanji', 'Kanji from these words', '字']]) {
    categories.push({ id, name, icon, items: [...characters.values()].filter(item => item.script === id) });
  }
  for (const category of categories) {
    for (const item of category.items) {
      item.categoryId = category.id;
      item.weeks.sort((a, b) => a - b);
    }
  }
  const items = categories.flatMap(category => category.items);
  window.CustomPracticeData = { weeks, categories, items };
})();
