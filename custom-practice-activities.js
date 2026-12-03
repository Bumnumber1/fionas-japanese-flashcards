// Adapt the Arcade engines to the learner's checked words and writing units.
window.CustomPracticeActivities = (() => {
    'use strict';
    function distinct(items, key) {
        const seen = new Set();
        return items.filter(item => {
            const value = key(item);
            if (seen.has(value)) return false;
            seen.add(value);
            return true;
        });
    }
    const meaning = item => item.en.trim().toLowerCase();
    const reading = item => typeof item.read === 'string' ? item.read : item.jp;
    const soundKey = item => reading(item).normalize('NFKC').replace(/[ァ-ヶ]/g, c =>
        String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/を/g,'お').replace(/ぢ/g,'じ').replace(/づ/g,'ず');
    const tileWord = item => /^[ぁ-ゖァ-ヶー]{2,6}$/.test(item.jp);
    const twoMeanings = 'Choose two items with different spellings and meanings or sound labels.';
    const twoSounds = 'Choose two items with different sounds and meanings or sound labels.';

    // Each engine receives its own pool. A written mark can be matched visually
    // even when it has no independent sound to call in a listening game.
    const games = [
        ['memory','visual',2,'Match Japanese cards to their meanings or sound labels.',twoMeanings],
        ['listen','audio',2,'Hear a selection and choose its meaning or sound label.',twoSounds],
        ['quiz','visual',2,'Match selected Japanese items to their meanings or sound labels.',twoMeanings],
        ['karuta','audio',2,'Listen and grab the matching card.',twoSounds],
        ['bingo','bingo',6,'Listen for your selected words and characters on the board.','Choose six items with different sounds.'],
        ['whack','visual',2,'Tap the Japanese item that matches the clue.',twoMeanings],
        ['shiritori','chain',1,'Link selected words by their first and last sounds.','Choose two kana words that form a word chain.'],
        ['oddone','groups',1,'Find the item from a different category.','Choose three items in one category and one in another.'],
        ['kanabuild','tiles',1,'Build a selected word from its kana.','Choose a word written with two to six kana.'],
        ['sort','visual',2,'Sort your cards or judge Japanese and English pairs.',twoMeanings],
        ['blank','gaps',1,'Fill a gap in a lesson sentence using selected words.','Choose two words, including the vocabulary in a lesson example.'],
        ['scramble','sentences',1,'Put the parts of a matching lesson example in order.','Choose the vocabulary from a lesson example with three or more parts.'],
        ['speak','speech',1,'Listen to a selected item and say it aloud.','Choose a word or a character that has a spoken reading.'],
        ['shop','goods',1,'Shop for selected items and add the yen prices.','Choose food, clothing, or another item to put in the shop.'],
        ['counters','counting',1,'Count selected objects and choose the Japanese count.','Choose a countable object, such as an apple or a book.'],
        ['trace','writing',1,'Trace the characters you selected or the kana in your selected words.','Choose a writing character or a word written in kana.'],
        ['kanjimatch','kanji',2,'Match kanji to their readings and meanings. Word-only selections use their kanji forms.','Choose two kanji characters, or choose words with two different kanji forms.'],
        ['bossquiz','visual',2,'Answer questions about the selected items to battle a dragon.',twoMeanings]
    ];

    function prepare(material) {
        const items = material.items;
        const words = material.pool;
        // When a vocabulary word and a writing unit share a face, that face
        // must have one answer during a matching round. Writing still uses all units.
        const characters = items.filter(item => item.kind === 'character').map(item => ({...item,pos:item.script}));
        const written = distinct([...words, ...characters], item => item.jp);
        const visual = distinct(written, meaning);
        const spoken = written.filter(item => reading(item));
        const bingo = distinct(spoken, soundKey);
        const audio = distinct(bingo, meaning);
        const selectedWords = new Set(words.map(word => word.jp));
        const sentences = material.examples.filter(line => line.tokens.length >= 3);
        const gaps = words.length >= 2 ? material.examples.filter(line => line.tokens.length >= 2 &&
            line.tokens.some(token => selectedWords.has(token))) : [];
        const categoryItems = new Map();
        for (const item of written) {
            if (!categoryItems.has(item.categoryId)) categoryItems.set(item.categoryId, []);
            categoryItems.get(item.categoryId).push(item);
        }
        const categories = CustomPracticeData.categories.filter(cat => categoryItems.has(cat.id))
            .map(cat => ({name:cat.name, icon:cat.icon, words:categoryItems.get(cat.id)}));
        const chain = words.filter(word => /^[ぁ-ゖァ-ヶー]+$/.test(word.jp));
        const groups = categories.length >= 2 && categories.some(cat => cat.words.length >= 3) ? written : [];
        // The “people” category also contains wearable clothing, and “play”
        // contains colors and games. Only put actual merchandise on the shelf.
        const goods = material.nouns.filter(word => word.categoryId === 'food' ||
            (word.categoryId === 'home' && !['へや','でんき','トイレ'].includes(word.jp)) ||
            ['ふく','シャツ','スカート','ズボン','ぼうし','くつ','くつした','セーター','たんざく','はな','いし','なわとび'].includes(word.jp));
        const countable = new Set(goods);
        const otherCountable = new Set(['へや','トイレ','ほし','こうえん','にじ','つき','やま','かわ','もり','いけ','き','うみ',
            'ねがいごと','ぶらんこ','すべりだい','てつぼう','すなば']);
        const counting = material.nouns.filter(word => (countable.has(word) || otherCountable.has(word.jp)) &&
            Activities.genericCountingNoun(word));
        return { visual, audio, bingo, categories, groups, tiles:words.filter(tileWord),
            speech:spoken, words, gaps, sentences, goods,
            counting, writing:material.chars,
            kanji:material.kanji, chain:Activities.canRun('shiritori',{pool:chain}) ? chain : [] };
    }

    function list(material) {
        const sets = prepare(material);
        const flashcards = { key:'flashcards', name:'Flashcards', icon:'🗃️',
            description:'Flip through the selected words and characters.',
            available:material.items.length > 0, reason:material.items.length ? '' : 'Choose a word or character.' };
        return [flashcards, ...games.map(([key, set, minimum, description, reason]) => {
            const {name,icon} = Activities.defs[key];
            const available = sets[set].length >= minimum;
            return {key,name,icon,description,available,reason:available ? '' : reason};
        })];
    }

    function flashcards(host, items, onClose) {
        if (!items.length) return null;
        let deck = items.slice(), index = 0, revealed = false;
        function render() {
            const card = deck[index];
            const type = {hiragana:'Hiragana',katakana:'Katakana',kanji:'Kanji'}[card.script] || 'Word';
            const forms = [card.read !== card.jp ? card.read : '', card.romaji, card.en];
            const answer = [...new Set(forms.filter(Boolean))].join(' · ');
            host.innerHTML = `<div class="act-bar-label">${type} · Card ${index + 1} of ${deck.length}</div>
                <div class="speak-card"><div class="q-jp" lang="ja">${escHtml(card.jp)}</div>
                ${revealed ? '<p class="scr-en">' + escHtml(answer) + '</p>' : ''}</div>
                <div class="act-row">
                <button type="button" class="act-btn act-btn-primary" data-action="flip">${revealed ? 'Hide answer' : 'Reveal answer'}</button>
                ${reading(card) ? '<button type="button" class="act-btn" data-action="hear">🔊 Listen</button>' : ''}
                ${deck.length > 1 ? '<button type="button" class="act-btn" data-action="next">Next card →</button><button type="button" class="act-btn" data-action="shuffle">Shuffle</button>' : ''}
                <button type="button" class="act-btn" data-action="done">Done</button></div>`;
        }
        function click(event) {
            const action = event.target.closest('button[data-action]')?.dataset.action;
            if (!action) return;
            if (action === 'done') { if (onClose) onClose(); return; }
            if (action === 'hear') { JpSpeech.speak(reading(deck[index])); return; }
            JpSpeech.stop();
            if (action === 'flip') revealed = !revealed;
            else {
                if (action === 'shuffle') { deck = shuffleArr(deck); index = 0; }
                else index = (index + 1) % deck.length;
                revealed = false;
            }
            render();
            host.querySelector(`[data-action="${action}"]`)?.focus();
        }
        render();
        host.addEventListener('click', click);
        return { teardown() { host.removeEventListener('click',click); JpSpeech.stop(); } };
    }

    function start(key, host, material, onComplete, onClose) {
        if (key === 'flashcards') return flashcards(host, material.items, onClose);
        const game = games.find(row => row[0] === key);
        if (!game) return null;
        const sets = prepare(material), [,set,minimum] = game;
        if (sets[set].length < minimum) return null;
        const sentenceGame = key === 'blank' || key === 'scramble';
        const pool = sentenceGame ? sets.words : sets[set];
        const examples = sentenceGame || key === 'speak' ? sets[set] : [];
        // The same face can represent a different sound in each game. For
        // example は is ha as a writing target and wa as a topic particle.
        const readingItems = key === 'trace' ? CustomPracticeData.items.filter(item => item.kind === 'character')
            : pool.filter(item => item && typeof item.jp === 'string');
        const readByFace = new Map(readingItems.map(item => [item.jp, reading(item)]));
        return Activities.startCustom(key, host, {
            pool, examples, kanjiPool:sets.kanji, categories:sets.categories,
            writing:{chars:sets.writing,keepUnits:true,canSpeak:ch => !!readByFace.get(ch)}, strictPool:true, prevBest:() => 0,
            speak(text) {
                const voiced = readByFace.has(text) ? readByFace.get(text) : text;
                if (voiced) JpSpeech.speak(voiced);
            }
        }, onComplete, onClose);
    }
    return {list, start};
})();
