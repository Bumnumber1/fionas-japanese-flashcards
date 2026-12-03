// Build game material only from canonical checked words. Never widen to a week/year.
(() => {
  'use strict';
  const { catalog } = Year1Review;
  const vocabulary = [...catalog.words].sort((a, b) => b.jp.length - a.jp.length);
  const endings = ['じゃない', 'です', 'は', 'が', 'を', 'の', 'に', 'へ', 'と', 'な', 'か', 'ね'];
  // Exact word readings verified against the two existing adventure dictionaries.
  const kanjiForms = [
    ['ほし','星',true,true], ['つき','月',true,true], ['よる','夜',true,false],
    ['やま','山',true,true], ['かわ','川',true,true], ['もり','森',false,true],
    ['いけ','池',true,false], ['いし','石',true,true], ['き','木',true,true],
    ['くさ','草',false,true], ['つち','土',true,false], ['うみ','海',true,false],
    ['さかな','魚',true,true], ['ほん','本',true,true], ['はな','花',true,true]
  ];
  function makeLexicon(words, grammar, allowGrammarWords = false) {
    return [...words.map(word => ({ text: word.jp, word, scaffold: allowGrammarWords && grammar.includes(word.jp) })),
      ...grammar.map(text => ({ text }))].sort((a, b) => b.text.length - a.text.length);
  }
  const lexicon = makeLexicon(vocabulary, endings);
  function tokenize(sentence, selected, dictionary = lexicon) {
    let rest = sentence.replace(/[\s。！!？?、,]/g, '');
    const tokens = [];
    let wordCount = 0;
    while (rest) {
      const part = dictionary.find(entry => rest.startsWith(entry.text));
      if (!part || (part.word && !part.scaffold && !selected.has(part.word.id))) return null;
      tokens.push(part.text);
      if (part.word && selected.has(part.word.id)) wordCount++;
      rest = rest.slice(part.text.length);
    }
    return wordCount ? tokens : null;
  }
  function build(ids) {
    const selected = new Set(ids);
    const pool = catalog.words.filter(word => selected.has(word.id));
    const lines = catalog.patterns.filter(item => selected.has(item.id)).flatMap(item => item.examples)
      .concat(catalog.phrases.filter(item => selected.has(item.id)));
    const chars = [...new Set(pool.flatMap(word => [...word.jp]).filter(char => /^[ぁ-ゖァ-ヶ]$/.test(char)))];
    const kanji = kanjiForms.filter(([jp])=>selected.has('word:'+jp)).map(([read,char,ocean,ride])=>({ char,read,ocean,ride,mean:pool.find(word=>word.jp===read).en }));
    return { ...wordGames(selected, pool, lines, lexicon, week => selected.has('pattern:' + week)), chars, kanji };
  }

  function buildCustom(ids) {
    const wanted = new Set(ids);
    const items = CustomPracticeData.items.filter(item => wanted.has(item.id));
    const selected = new Set(items.map(item => item.id));
    const pool = items.filter(item => item.kind === 'word');
    const characters = items.filter(item => item.kind === 'character');
    const dictionary = makeLexicon(CustomPracticeData.items.filter(item => item.kind === 'word'), [...endings, 'も', 'で', 'じゃないです'], true);
    const lines = CustomPracticeData.weeks.flatMap(week => [...week.grammar.examples, ...week.phrases]);
    const material = wordGames(selected, pool, lines, dictionary, () => true);
    // Explicit character selections own all character games. A word-only
    // lesson can use that word's actual kana and its verified adventure form.
    const spellings = new Set(pool.flatMap(word => [...word.jp]));
    const units = characters.length ? characters : CustomPracticeData.items.filter(item =>
      item.kind === 'character' && (item.script === 'kanji' ? selected.has('word:' + item.read) : spellings.has(item.jp)));
    const chars = (characters.length ? characters : units.filter(item => item.script !== 'kanji')).map(item => item.jp);
    return { ...material, items, characters, chars, kanji: units.filter(item => item.script === 'kanji'), custom: true };
  }

  function wordGames(selected, pool, lines, dictionary, hasPattern) {
    const seen = new Set();
    const examples = [];
    for (const line of lines) {
      const tokens = tokenize(line.jp, selected, dictionary);
      if (!tokens || seen.has(line.jp)) continue;
      seen.add(line.jp);
      examples.push({ ...line, jp: tokens.join(' ') + '。', tokens });
    }
    const nouns = pool.filter(word => word.pos === 'noun' && !['これ','それ','あれ','わたし','どこ','ここ','そこ','あそこ'].includes(word.jp));
    const questions = hasPattern(7) ? nouns.map(word => ({
      stmt: word.jp + ' です', en_s: 'It is ' + word.en + '.', q: word.jp + ' ですか?', en_q: 'Is it ' + word.en + '?'
    })) : [];
    const possessors = pool.filter(word => ['わたし', 'せんせい', 'ともだち'].includes(word.jp));
    const possessions = hasPattern(9) ? possessors.flatMap(person => nouns.filter(word => word.jp !== person.jp).map(word => ({
      chunks: [person.jp, 'の', word.jp], audio: person.jp + 'の' + word.jp,
      en: (person.jp === 'わたし' ? 'my' : person.jp === 'せんせい' ? 'the teacher’s' : 'my friend’s') + ' ' + word.en
    }))) : [];
    const blanks = examples.flatMap(line => {
      const index = line.tokens.findIndex(token => pool.some(word => word.jp === token));
      if (index < 0) return [];
      const answer = line.tokens[index];
      const distractors = pool.filter(word => word.jp !== answer).slice(0, 3).map(word => word.jp);
      return [{ jp: line.tokens.map((token, i) => i === index ? '___' : token).join(' ') + '。', en: line.en, missing: answer, distractors }];
    });
    const categories = typeof WordCats === 'undefined' ? [] : WordCats.CATS.filter(category => category.meaning).map(category => ({
      name: category.name, icon: category.icon, words: WordCats.catWords(pool, category)
    })).filter(category => category.words.length);
    const countable = nouns.filter(word => !/animal|elephant|giraffe|monkey|rabbit|tiger|bear|hippo|sheep|cat|fish|octopus|squid|crab|turtle|shark|whale|teacher|friend|Orihime|Hikoboshi|Festival|moon viewing|night|today|soil|grass|electricity|jump rope|footrace|tag \(game\)/i.test(word.en));
    return { selected, pool, nouns, examples, blanks, questions, possessions, categories, countable,
      speech: pool.map(word => ({ jp: word.jp, romaji: word.romaji, en: word.en })),
      likes: hasPattern(5) && selected.has('word:すき') && selected.has('word:きらい') ? nouns : [] };
  }
  function cardPool(material, game) {
    if (!material.custom || !['quiz','concentration','gofish','actMixedQuiz','actReverseQuiz','actListening'].includes(game)) return material.pool;
    const fronts = new Set(), backs = new Set(), sounds = new Set();
    const listening = game === 'actListening';
    return material.items.filter(item => {
      const meaning = item.en.toLowerCase();
      const sound = (item.read || item.jp).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-96))
        .replace(/を/g, 'お').replace(/ぢ/g, 'じ').replace(/づ/g, 'ず');
      if (fronts.has(item.jp) || backs.has(meaning)) return false;
      if (listening && (!sound || sounds.has(sound) || (item.kind === 'character' && !item.read))) return false;
      fronts.add(item.jp); backs.add(meaning); sounds.add(sound);
      return true;
    }).map(item => ({ ...item, plain:item.read || item.jp,
      // These games display romaji while asking for the meaning. On a
      // kana card the romaji itself is the answer.
      romaji:item.kind === 'character' && item.en === item.romaji ? '' : item.romaji }));
  }

  window.GardenMaterial = { build, buildCustom, tokenize, cardPool };
})();
