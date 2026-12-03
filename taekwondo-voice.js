/*
 * Japanese reading for the dojo. Uses the same browser speech infrastructure as
 * voicepractice.html and activities.js, with exact whole-answer comparisons.
 * Call start(question) from a user click. There is no typed/self-certified path.
 * Browser vendors may process microphone audio with their network speech service.
 * API reference: https://webaudio.github.io/web-speech-api/#speechreco-section
 */
(function (global) {
    'use strict';

    const KANA = [
        ['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o'],
        ['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko'],
        ['さ', 'sa'], ['し', 'shi'], ['す', 'su'], ['せ', 'se'], ['そ', 'so'],
        ['た', 'ta'], ['ち', 'chi'], ['つ', 'tsu'], ['て', 'te'], ['と', 'to'],
        ['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no'],
        ['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu'], ['へ', 'he'], ['ほ', 'ho'],
        ['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo'],
        ['や', 'ya'], ['ゆ', 'yu'], ['よ', 'yo'],
        ['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro'],
        ['わ', 'wa'], ['を', 'wo'], ['ん', 'n']
    ];
    const ROMAJI = Object.fromEntries(KANA.map(([kana, roman]) => [roman, kana]));
    Object.assign(ROMAJI, {
        si: 'し', ti: 'ち', tu: 'つ', hu: 'ふ', zi: 'じ', ji: 'じ',
        ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
        za: 'ざ', zu: 'ず', ze: 'ぜ', zo: 'ぞ', da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
        ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
        kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
        sha: 'しゃ', shu: 'しゅ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
        cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
        ja: 'じゃ', ju: 'じゅ', jo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
        nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ', hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
        bya: 'びゃ', byu: 'びゅ', byo: 'びょ', pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
        mya: 'みゃ', myu: 'みゅ', myo: 'みょ', rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ'
    });

    // Exact orthography aliases for the canonical Year 1 vocabulary. The first
    // fifteen nature forms agree with garden-material.js; animal/body/place
    // forms also occur in kanjiride.html, and 本/猫/学校 in voicepractice.html.
    // An alias applies ONLY to its complete expected word, never to substrings.
    // Speech has no spelling: a recognizer may write the correct sound with a
    // different meaning (e.g. 海苔 for のり or 講演 for こうえん). Those explicit
    // homophones are valid reading evidence; unrelated words remain incorrect.
    const WORD_FORMS = {
        'たなばた': ['七夕'], 'ほし': ['星'], 'ねがいごと': ['願い事', '願いごと'],
        'たんざく': ['短冊'], 'ささ': ['笹'], 'おりひめ': ['織姫'], 'ひこぼし': ['彦星'],
        'どうぶつ': ['動物'], 'ぞう': ['象'], 'きりん': ['麒麟'], 'さる': ['猿'],
        'うさぎ': ['兎'], 'とら': ['虎'], 'くま': ['熊'], 'かば': ['河馬'], 'ひつじ': ['羊'],
        'つくえ': ['机'], 'いす': ['椅子'], 'はさみ': ['鋏'], 'のり': ['糊'],
        'じょうぎ': ['定規'], 'ふでばこ': ['筆箱', '筆ばこ'], 'こくばん': ['黒板'],
        'きょうかしょ': ['教科書'], 'くだもの': ['果物'], 'もも': ['桃'], 'ぶどう': ['葡萄'],
        'すいか': ['西瓜'], 'なし': ['梨'], 'みかん': ['蜜柑'], 'さくらんぼ': ['桜桃'], 'かき': ['柿'],
        'やさい': ['野菜'], 'にんじん': ['人参'], 'じゃがいも': ['じゃが芋'],
        'たまねぎ': ['玉ねぎ', '玉葱'], 'きゅうり': ['胡瓜'], 'なす': ['茄子'],
        'だいこん': ['大根'], 'ほうれんそう': ['ほうれん草'],
        'だいすき': ['大好き'], 'だいきらい': ['大嫌い'], 'こうえん': ['公園'],
        'すべりだい': ['滑り台'], 'すなば': ['砂場'], 'てつぼう': ['鉄棒'],
        'なわとび': ['縄跳び', '縄飛び'], 'かけっこ': ['駆けっこ'], 'おにごっこ': ['鬼ごっこ'],
        'きんいろ': ['金色'], 'ぎんいろ': ['銀色'], 'みずいろ': ['水色'], 'ももいろ': ['桃色'],
        'にじ': ['虹'], 'あかるい': ['明るい'], 'くらい': ['暗い'], 'へや': ['部屋'],
        'まど': ['窓'], 'とけい': ['時計'], 'でんき': ['電気'], 'ふとん': ['布団'],
        'まくら': ['枕'], 'たな': ['棚'], 'ぬいぐるみ': ['縫いぐるみ'],
        'おつきみ': ['お月見'], 'つき': ['月'], 'まんげつ': ['満月'], 'よる': ['夜'],
        'すすき': ['芒'], 'ほしぞら': ['星空'], 'やま': ['山'], 'かわ': ['川'],
        'もり': ['森'], 'いけ': ['池'], 'いし': ['石'], 'き': ['木'], 'くさ': ['草'],
        'つち': ['土'], 'うみ': ['海'], 'さかな': ['魚'], 'たこ': ['蛸'], 'いか': ['烏賊'],
        'かに': ['蟹'], 'かめ': ['亀'], 'さめ': ['鮫'], 'くじら': ['鯨'],
        'すごい': ['凄い'], 'きょう': ['今日'], 'ねこ': ['猫'], 'わたし': ['私'],
        'おおきい': ['大きい'], 'ほん': ['本'], 'たべます': ['食べます'],
        'のみます': ['飲みます'], 'みます': ['見ます', '観ます'], 'よみます': ['読みます'],
        'かいます': ['買います'], 'すき': ['好き'], 'きらい': ['嫌い'], 'ほしい': ['欲しい'],
        'いちご': ['苺'], 'りんご': ['林檎'], 'いきます': ['行きます'], 'きます': ['来ます'],
        'ねます': ['寝ます'], 'あそびます': ['遊びます'], 'およぎます': ['泳ぎます'],
        'ともだち': ['友達', '友だち'], 'あかい': ['赤い'], 'きれい': ['綺麗'],
        'はな': ['花'], 'みどり': ['緑'], 'かばん': ['鞄'], 'せんせい': ['先生'], 'おもい': ['重い'],
        'がっこう': ['学校'], 'いぬ': ['犬']
    };

    // Recognition spelling alternatives are speech-only. These must never be
    // used to create a writing target with a different meaning.
    const SPEECH_WORD_FORMS = {
        "ほし": ["干し"],
        "ぞう": ["像","増"],
        "さる": ["去る"],
        "とら": ["寅"],
        "くま": ["隈"],
        "ひつじ": ["未"],
        "はさみ": ["挟み"],
        "のり": ["海苔","乗り"],
        "じょうぎ": ["定木"],
        "もも": ["腿"],
        "ぶどう": ["武道"],
        "なし": ["無し"],
        "みかん": ["未完"],
        "かき": ["牡蠣","下記","夏季","書き","火器","花器","垣"],
        "にんじん": ["人蔘"],
        "なす": ["成す","為す"],
        "ほうれんそう": ["法蓮草","菠薐草","報連相"],
        "こうえん": ["公演","講演","後援"],
        "なわとび": ["縄とび"],
        "にじ": ["二時","2時","二次","2次"],
        "くらい": ["位"],
        "でんき": ["電機"],
        "ふとん": ["蒲団"],
        "ぬいぐるみ": ["縫い包み"],
        "おつきみ": ["御月見"],
        "つき": ["付き","突き"],
        "よる": ["寄る","依る"],
        "すすき": ["薄"],
        "ほしぞら": ["星ぞら"],
        "かわ": ["河","皮","革"],
        "もり": ["盛り","銛"],
        "いけ": ["行け"],
        "いし": ["医師","意思","意志","遺志"],
        "き": ["気","機","期","記","基","季","器"],
        "うみ": ["産み","生み","膿"],
        "さかな": ["肴"],
        "いか": ["以下","医科"],
        "かめ": ["甕"],
        "さめ": ["冷め","醒め"],
        "これ": ["此れ"],
        "きょう": ["京","教"],
        "わたし": ["渡し"],
        "それ": ["其れ"],
        "この": ["此の"],
        "その": ["其の"],
        "のみます": ["呑みます"],
        "みます": ["診ます"],
        "よみます": ["詠みます"],
        "かいます": ["飼います"],
        "すき": ["隙","鋤"],
        "けーき": ["景気","契機","けいき"],
        "いちご": ["一期","一語"],
        "きます": ["着ます"],
        "はい": ["肺","灰","杯"],
        "あかい": ["紅い"],
        "きれい": ["奇麗"],
        "はな": ["鼻"],
        "みどり": ["翠"],
        "せんせい": ["宣誓","先制","専制"],
        "おもい": ["思い","想い"],
        "どこ": ["何処"],
        "ここ": ["此処","個々"],
        "そこ": ["其処","底"],
        "あそこ": ["彼処"]
    };

    // A recognizer can choose a short kanji homophone for an isolated syllable.
    // These explicit whole-result aliases never rewrite arbitrary Japanese text.
    // Include cross-readings (e.g. 工 is ku/kou) so polyphonic spellings cannot
    // be mistaken for unique evidence of a wrong sound. Readings checked with
    // the Agency for Cultural Affairs on/kun index and Kanjipedia:
    // https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/joyokanjisakuin/
    // https://www.kanjipedia.jp/
    const KANA_FORMS = {
        'あ': ['亜', '阿'], 'い': ['胃', '井', '位', '意', '医', '衣', '伊', '異', '移', '居', '委'], 'う': ['鵜', '卯', '宇', '烏', '有'],
        'え': ['絵', '柄', '江', '得'], 'お': ['尾', '緒', '御', '小', '和', '雄', '烏'], 'か': ['蚊', '課', '科', '火', '可', '化', '加', '下', '歌', '家', '花', '夏', '果', '価', '過', '香', '仮', '何', '荷', '日'],
        'き': ['木', '気', '機', '期', '記', '基', '季', '器', '黄', '生'], 'く': ['区', '句', '苦', '九', '9', '駆', '久', '庫', '工', '口', '功'], 'け': ['毛', '家', '化', '仮', '気'], 'こ': ['子', '個', '古', '庫', '湖', '小', '故', '粉', '呼', '木', '黄', '戸', '居'],
        'さ': ['差', '左', '佐', '査'], 'し': ['詩', '市', '氏', '四', '4', '死', '師', '士', '史', '紙', '志', '私', '子', '施', '歯', '矢', '之'],
        'す': ['酢', '巣', '素', '須', '子', '蘇'], 'せ': ['背', '瀬', '世', '施'], 'そ': ['祖', '粗', '蘇', '素'],
        'た': ['田', '多', '他', '太', '手'], 'ち': ['地', '血', '知', '智', '値'], 'つ': ['津', '都'], 'て': ['手'], 'と': ['戸', '都', '斗', '途'],
        'な': ['名', '菜', '那', '奈', '納'], 'に': ['二', '2', '荷', '煮', '似', '尼', '弐'], 'ぬ': ['奴'], 'ね': ['根', '音', '値', '寝'], 'の': ['野', '乃', '之'], 'は': ['葉', '歯', '刃', '派', '波', '破', '覇'],
        'ひ': ['日', '火', '非', '比', '費', '碑', '陽', '皮', '被', '否', '悲', '妃', '飛', '灯', '屁'], 'ふ': ['府', '負', '不', '譜', '符', '布', '夫', '婦', '富', '父', '歩'], 'へ': ['屁'],
        'ほ': ['穂', '歩', '帆', '保', '補', '火'], 'ま': ['間', '真', '魔', '麻', '目'], 'み': ['実', '身', '美', '味', '見', '御'],
        'む': ['無', '務'], 'め': ['目', '芽'], 'も': ['喪', '藻'], 'や': ['矢', '夜', '屋', '家', '野'], 'ゆ': ['湯', '油'], 'よ': ['世', '夜', '余', '与', '予', '四'],
        'ら': ['羅'], 'り': ['理', '利', '里', '李'], 'る': ['留'], 'ろ': ['炉', '路', '呂'], 'わ': ['輪', '和', '話'], 'を': ['お', '尾', '緒']
    };
    // Dictation often writes a held isolated sound as a real word/kanji. These
    // are complete long-sound readings, enabled only for basic single kana.
    // Long e may be written ei, and long o ou:
    // https://www.coelang.tufs.ac.jp/ja/en/pmod/practical/02-02-01.php
    const HELD_KANA_FORMS = {
        'あ': ['嗚呼'], 'い': ['良い', '好い'],
        'え': ['英', '栄', '永', '映', '影', '衛', '営'], 'お': ['王', '欧', '央', '応', '黄', '負う', '生う'],
        'く': ['空', '食う'], 'け': ['計', '系', '形', '型', '軽', '敬', '景', '経'],
        'こ': ['校', '公', '工', '高', '口', '光', '交', '考', '候', '港', '講', '香', '功', '好', '甲', '航', '項', '江', '黄', '耗'],
        'す': ['数', '吸う'],
        'せ': ['正', '生', '性', '姓', '星', '声', '制', '成', '政', '精', '製', '聖', '清', '勢', '誠', '西', '井'],
        'そ': ['層', '相', '総', '想', '走', '奏', '双', '荘', '僧', '曹', '草', '葬', '巣', '喪', '藻'],
        'つ': ['通', '痛'], 'て': ['定', '低', '底', '帝', '邸', '亭', '訂', '貞', '庭', '廷', '提', '程', '鵜'],
        'と': ['等', '党', '塔', '頭', '東', '当', '投', '灯', '刀', '糖', '冬', '棟', '答', '島', '統', '盗', '闘', '陶', '湯', '納'],
        'ぬ': ['縫う'], 'の': ['能', '脳', '農', '濃', '納'], 'ふ': ['風', '封'], 'へ': ['平', '兵', '塀', '閉', '幣', '弊', '陛', '併', '丙', '柄'],
        'ほ': ['方', '法', '宝', '放', '報', '豊', '峰', '砲', '邦', '包', '奉', '胞', '訪', '芳', '縫', '封'],
        'め': ['名', '命', '明', '鳴', '銘', '盟', '迷', '姪'], 'も': ['毛', '猛', '網', '孟', '盲', '妄', '亡', '耗'],
        'ゆ': ['優', '勇', '有', '友', '由', '遊', '夕', '雄', '悠', '郵'],
        'よ': ['用', '要', '陽', '洋', '様', '葉', '曜', '容', '幼', '養', '羊', '溶', '酔う'],
        'れ': ['例', '礼', '零', '霊', '令', '冷', '齢', '隷'], 'ろ': ['労', '老', '郎', '朗', '楼', '牢', '浪', '廊', '狼', '蝋'],
        'ん': ['うん', 'うーん']
    };
    const SMALL_SPOKEN_KANA = { 'あ': 'ぁ', 'い': 'ぃ', 'う': 'ぅ', 'え': 'ぇ', 'お': 'ぉ', 'や': 'ゃ', 'ゆ': 'ゅ', 'よ': 'ょ', 'わ': 'ゎ' };

    function basicKanaFor(question) {
        if (!question || question.mode !== 'kana-read' || question.difficulty === 'special' || question.challengeKind === 'special') return null;
        const normalized = normalizeTranscript(question.prompt);
        return KANA.find(([kana]) => kana === normalized) || null;
    }

    // The longer utterance gives dictation context for a single short sound.
    // Both boundaries are required, so finding a kana inside a sentence can
    // never pass the reading. Leave the original transcript intact for feedback.
    const ANSWER_PHRASE = /^(?:答えは|こたえは)(.+)です$/u;
    function isAnswerPhrasePending(question, transcript) {
        const text = normalizeTranscript(transcript);
        return (text === '答え' || text === 'こたえ' || /^(?:答えは|こたえは)/u.test(text) && !text.includes('です')) &&
            Boolean(basicKanaFor(question));
    }

    // Dictation can write the same long vowel using kana or a chōonpu, as
    // in きょうかしょ / キョーカショ. Compare each mora in place so a missing
    // vowel, geminate, nasal, or different vowel still changes the answer.
    const KANA_VOWELS = new Map(Object.entries(ROMAJI).map(([roman, kana]) => [kana.slice(-1), roman.slice(-1)]));
    for (const [full, small] of Object.entries(SMALL_SPOKEN_KANA)) KANA_VOWELS.set(small, KANA_VOWELS.get(full));
    const LONG_VOWELS = { a: 'あ', i: 'い', u: 'う', e: 'えい', o: 'おう' };
    // These Year 1 words use えい or おう for a long vowel. The same
    // letters can be separate sounds in other words (e.g. 思う / おもう).
    const EI_OU_LONG_WORDS = new Set(['どうぶつ', 'ぞう', 'じょうぎ', 'きょうかしょ', 'ぶどう', 'ほうれんそう',
        'こうえん', 'てつぼう', 'とけい', 'きょう', 'きれい', 'せんせい']);
    function matchesLongVowelSpelling(expected, heard) {
        if (!expected || expected.length !== heard.length || (!expected.includes('ー') && !heard.includes('ー')) ||
            !/^[ぁ-ゖー]+$/u.test(expected) || !/^[ぁ-ゖー]+$/u.test(heard)) return false;
        for (let index = 0; index < heard.length; index++) {
            if (expected[index] === heard[index]) continue;
            if (expected[index] !== 'ー' && heard[index] !== 'ー') return false;
            const vowels = LONG_VOWELS[KANA_VOWELS.get(expected[index - 1])];
            const spelled = expected[index] === 'ー' ? heard[index] : expected[index];
            if (!vowels || !vowels.includes(spelled)) return false;
            if (heard[index] === 'ー' && spelled !== vowels[0] && !EI_OU_LONG_WORDS.has(expected)) return false;
        }
        return true;
    }

    function matchesIsolatedSound(entry, normalized, romanKana) {
        if (!entry) return false;
        const [kana, reading] = entry;
        const sound = kana === 'を' ? 'お' : kana;
        const candidates = [normalized, romanKana];
        for (let candidate of candidates) {
            if (!candidate) continue;
            if (kana === 'を' && candidate.startsWith('を')) candidate = 'お' + candidate.slice(1);
            if (kana === 'ん') {
                // An isolated nasal is routinely spelled as the interjection
                // うん / うーん by dictation. This never rewrites n inside words.
                if (/^(?:んー{1,4}|う[うぅー]{0,4}んー{0,4})$/u.test(candidate)) return true;
                continue;
            }
            // Small vowels/glides and a single terminal glottal stop preserve
            // this isolated sound, but small tsu alone is never spoken tsu.
            for (const [full, small] of Object.entries(SMALL_SPOKEN_KANA)) candidate = candidate.replaceAll(small, full);
            if (candidate === sound + 'っ') return true;
            if (candidate[0] !== sound) continue;
            const suffix = candidate.slice(1);
            if (!suffix || suffix.length > 4) continue;
            const vowel = ROMAJI[reading.slice(-1)];
            if ([...suffix].every(char => char === vowel || char === 'ー')) return true;
            const spellingVowel = reading.endsWith('e') ? 'い' : reading.endsWith('o') ? 'う' : '';
            if (spellingVowel && [...suffix].every(char => char === spellingVowel || char === 'ー')) return true;
        }
        return false;
    }

    function normalizeTranscript(value) {
        return String(value == null ? '' : value).normalize('NFKC').toLowerCase()
            .replace(/[’‘ʼ]/g, "'")
            .replace(/[ァ-ヶ]/g, character => String.fromCharCode(character.charCodeAt(0) - 0x60))
            .replace(/[\p{Z}\s]/gu, '')
            .replace(/^'(.*)'$/u, '$1')
            .replace(/\p{P}/gu, (character, offset, text) => {
                // Quotation and sentence punctuation are formatting. Signs and
                // separators are evidence: -2 is not 2, and ka/na is not kana.
                if (/[-/\\_]/u.test(character) || /\p{Pd}/u.test(character)) return character;
                if (character === "'") {
                    const before = text[offset - 1] || '', after = text[offset + 1] || '';
                    // A nasal boundary changes the sound (shin'ya / shinya).
                    // Keep internal roman apostrophes and terminal n', while
                    // still permitting ordinary quoted answers such as 'shi'.
                    if (/[a-zāīūēō]/u.test(before) && (/[a-zāīūēō]/u.test(after) || before === 'n')) return character;
                }
                return '';
            });
    }

    function romajiToKana(value) {
        let roman = normalizeTranscript(value)
            .replace(/ā/g, 'aa').replace(/ī/g, 'ii').replace(/ū/g, 'uu').replace(/ē/g, 'ee').replace(/ō/g, 'ou');
        if (!/^[a-z']+$/.test(roman)) return '';
        let kana = '';
        while (roman) {
            if (roman.startsWith("n'")) { kana += 'ん'; roman = roman.slice(2); continue; }
            if (roman === 'nn') { kana += 'ん'; break; }
            if (roman[0] === 'n' && (roman.length === 1 || !/[aeiouy]/.test(roman[1]))) {
                kana += 'ん'; roman = roman.slice(1); continue;
            }
            // Hepburn writes the geminate before chi/cha as t: matcha, kotchi.
            if (/^tch[aiuo]/.test(roman)) {
                kana += 'っ'; roman = roman.slice(1); continue;
            }
            if (roman.length > 1 && roman[0] === roman[1] && /[bcdfghjkmprstvwz]/.test(roman[0])) {
                kana += 'っ'; roman = roman.slice(1); continue;
            }
            let found = false;
            for (const length of [3, 2, 1]) {
                const syllable = roman.slice(0, length);
                if (!Object.prototype.hasOwnProperty.call(ROMAJI, syllable)) continue;
                kana += ROMAJI[syllable]; roman = roman.slice(syllable.length); found = true; break;
            }
            if (!found) return '';
        }
        return kana;
    }

    function romanSignature(value) {
        const roman = normalizeTranscript(value);
        if (!/^[a-zāīūēō']+$/.test(roman)) return '';
        return roman.replace(/ou|oo/g, 'ō').replace(/uu/g, 'ū').replace(/aa/g, 'ā').replace(/ii/g, 'ī').replace(/ee/g, 'ē');
    }

    function spellingsFor(question) {
        if (!question || !['kana-read', 'word-read'].includes(question.mode)) return [];
        const expected = question.mode === 'kana-read' ? question.prompt : (question.expectedKana || question.promptJapanese || question.prompt);
        const normalized = normalizeTranscript(expected);
        if (!normalized) return [];
        // Curriculum writing targets must retain their actual meaning. A speech
        // homophone or a syllable pronunciation is never a writing spelling.
        return [...new Set([normalized, ...(WORD_FORMS[normalized] || [])].map(normalizeTranscript))];
    }

    function aliasesFor(question) {
        if (!question || !['kana-read', 'word-read'].includes(question.mode)) return [];
        const expected = question.mode === 'kana-read' ? question.prompt : (question.expectedKana || question.promptJapanese || question.prompt);
        // The display script never changes a sound: both Hiragana and Katakana
        // prompts use these exact normalized aliases, including halfwidth input.
        const normalized = normalizeTranscript(expected);
        if (!normalized) return [];
        const aliases = new Set([normalized]);
        const add = value => { const alias = normalizeTranscript(value); if (alias) aliases.add(alias); };
        const roman = question.reading || (question.mode === 'kana-read' && (KANA.find(([kana]) => kana === normalized) || [])[1]);
        if (roman) {
            add(roman);
            add(romajiToKana(roman));
            // Preserve long vowels while recognizing standard macron notation.
            add(romanSignature(roman));
            if (EI_OU_LONG_WORDS.has(normalized)) add(romanSignature(normalizeTranscript(roman).replaceAll('ei', 'ē')));
        }
        // Reading specials can use a whole kana word before the word-reading
        // belts. Apply only that complete word's orthography aliases; isolated
        // kana keep their existing syllable homophones and pronunciation rules.
        const isolatedKana = question.mode === 'kana-read' && [...normalized].length === 1;
        const forms = isolatedKana ? KANA_FORMS[normalized] : WORD_FORMS[normalized];
        if (forms) forms.forEach(add);
        if (!isolatedKana && SPEECH_WORD_FORMS[normalized]) SPEECH_WORD_FORMS[normalized].forEach(add);
        if (isolatedKana && question.difficulty !== 'special' && question.challengeKind !== 'special') {
            // An isolated sound is often held naturally: "カー" / "かあ".
            // Common complete aliases are listed here; matchesIsolatedSound
            // also handles bounded longer holds and small vowel spellings.
            // Never apply this to words, where vowel length changes the answer.
            const syllable = normalized === 'を' ? 'お' : normalized;
            if (HELD_KANA_FORMS[syllable]) HELD_KANA_FORMS[syllable].forEach(add);
            const kanaReading = (KANA.find(([kana]) => kana === syllable) || [])[1];
            const vowel = kanaReading && /[aeiou]$/.test(kanaReading) ? kanaReading.slice(-1) : '';
            const vowelKana = vowel ? ROMAJI[vowel] : '';
            if (kanaReading) {
                add(syllable + 'ー');
                if (vowelKana) add(syllable + vowelKana);
                // Japanese dictation commonly writes a held o as おう, so an
                // isolated そ can become そう / sou / sō. This is the same
                // bounded hold as そお, and never applies to whole words.
                if (vowel === 'o') {
                    add(syllable + 'う');
                    add(romanSignature(kanaReading + 'u'));
                }
            }
            if (SMALL_SPOKEN_KANA[syllable]) add(SMALL_SPOKEN_KANA[syllable]);
        }
        if (question.mode === 'kana-read' && normalized === 'を') add('o');
        if (question.mode === 'kana-read' && normalized === 'ん') { add('nn'); add("n'"); }
        if (Array.isArray(question.voiceAliases)) question.voiceAliases.filter(value => typeof value === 'string').forEach(add);
        return [...aliases];
    }

    function spokenForms(transcript, allowPhrase) {
        const normalized = normalizeTranscript(transcript);
        const phrase = allowPhrase && ANSWER_PHRASE.exec(normalized);
        const text = phrase ? phrase[1] : normalized;
        return { text, romanKana: romajiToKana(text), roman: romanSignature(text) };
    }

    function matchesForms(aliases, entry, forms, dictationSpelling) {
        return Boolean(forms.text && aliases.length && (forms.text === dictationSpelling || aliases.includes(forms.text) || aliases.includes(forms.romanKana) ||
            aliases.includes(forms.roman) || matchesLongVowelSpelling(aliases[0], forms.text) ||
            matchesIsolatedSound(entry, forms.text, forms.romanKana)));
    }

    function matches(question, transcript) {
        const entry = basicKanaFor(question);
        return matchesForms(aliasesFor(question), entry, spokenForms(transcript, entry), question && question.dictationSpelling);
    }

    // Reuse the readings across alternatives. A large dictation result can
    // otherwise rebuild the same 46 sets of kana aliases for every suggestion.
    const BASIC_SOUNDS = KANA.map(entry => ({
        entry, sound: entry[0] === 'を' ? 'お' : entry[0],
        aliases: aliasesFor({ mode: 'kana-read', prompt: entry[0], reading: entry[1] })
    }));

    const ERROR_MESSAGES = {
        unsupported: 'This browser cannot recognize Japanese speech. Open the game in a browser with Web Speech recognition, such as Chrome or Edge, using localhost or HTTPS. Reading fights require a microphone and recognized speech.',
        'not-allowed': 'Allow microphone access for this site in your browser, then tap Try microphone again.',
        'service-not-allowed': 'The browser blocked its speech service. Enable speech recognition or try another supported browser. No health was lost.',
        'audio-capture': 'The microphone is unavailable. Connect or select a microphone in your browser settings, then try again. No health was lost.',
        network: 'The browser could not reach its speech service. Check your connection and try again. No health was lost.',
        'no-speech': 'The microphone did not hear a clear answer. Try the same Japanese sound again.',
        'no-match': 'The speech service could not make out the answer. Try the same card again.',
        'language-not-supported': 'This browser speech service does not support Japanese. Try another browser or install its Japanese speech support. No health was lost.',
        'recognition-timeout': 'The speech service did not finish. Tap Try microphone again to start a new session.',
        'microphone-busy': 'The previous microphone session is still closing. Tap Try microphone again. If it stays busy, use Reload saved fight.',
        'stream-history-reset': 'The speech service changed an earlier answer. Tap Try microphone again to start a new session.',
        aborted: 'Listening was interrupted. Try this card again when you are ready.',
        'invalid-question': 'This activity is not a Japanese reading question. Choose a reading fight to use the microphone.',
        'recognition-error': 'Speech recognition could not start. Check the browser microphone permission and speech settings, then retry. No health was lost.'
    };

    function needsSafariCompatibility() {
        const nav = global.navigator || {}, ua = nav.userAgent || '';
        const ios = /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
        return /AppleWebKit/.test(ua) && (ios || (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox|Android/.test(ua)));
    }

    const VOICE_BUILD = '2026-12-03 mic-4';

    function judgeAlternatives(target, alternatives, readingMs) {
        alternatives = [...new Set(alternatives.filter(text => normalizeTranscript(text)))];
        if (!alternatives.length) return { error: { code: 'no-speech' } };
        const targetSound = basicKanaFor(target), aliases = aliasesFor(target);
        const matched = alternatives.find(transcript => matchesForms(aliases, targetSound, spokenForms(transcript, targetSound), target.dictationSpelling));
        const isolated = target.mode === 'kana-read' && /^[ぁ-ゖ]$/u.test(normalizeTranscript(target.prompt));
        // Dictation can invent a word for one syllable. An unrelated transcript
        // is inconclusive; a clearly recognized different kana remains wrong.
        let knownAlternative;
        let actualReading;
        if (matched === undefined && isolated) {
            // Select the actual evidence, not an unrelated top suggestion. A
            // polyphonic spelling (火: ka/hi, 名: na/mei) cannot prove a mistake.
            for (const alternative of alternatives) {
                const forms = spokenForms(alternative, targetSound);
                const readings = BASIC_SOUNDS.filter(({ aliases, entry }) => matchesForms(aliases, entry, forms));
                if (!readings.length || readings.some(item => item.sound !== readings[0].sound)) continue;
                if (!actualReading) { knownAlternative = alternative; actualReading = readings[0]; }
                else if (actualReading.sound !== readings[0].sound) {
                    // The service suggested multiple distinct wrong sounds.
                    // It cannot identify which reading to mark as a mistake.
                    knownAlternative = undefined;
                    break;
                }
            }
            if (knownAlternative === undefined) {
                return { error: { code: 'no-match', transcript: alternatives[0],
                    message: `The recognizer did not return a clear kana sound: “${alternatives[0]}”. Try the same sound again. No energy was lost.` } };
            }
        }
        const transcript = matched === undefined ? knownAlternative === undefined ? alternatives[0] : knownAlternative : matched;
        const correct = matched !== undefined;
        const kana = correct ? normalizeTranscript(target.expectedKana || target.promptJapanese || target.prompt) :
            actualReading && actualReading.entry[0];
        const roman = correct ? target.reading || (KANA.find(([prompt]) => prompt === kana) || [])[1] :
            actualReading && actualReading.entry[1];
        // Keep the vendor's spelling unchanged for grading and debugging. The
        // phonetic label explains valid kanji dictation, such as 子 -> こ (ko).
        return { result: { correct, transcript, alternatives, normalized: normalizeTranscript(transcript), readingMs,
            recognizedKana: kana || null, recognizedRomaji: roman || null } };
    }

    class DojoVoice {
        constructor(options) {
            options = options || {};
            this.onState = typeof options.onState === 'function' ? options.onState : null;
            this.onResult = typeof options.onResult === 'function' ? options.onResult : null;
            this.onError = typeof options.onError === 'function' ? options.onError : null;
            this.supported = Boolean(global.SpeechRecognition || global.webkitSpeechRecognition) && global.isSecureContext !== false;
            this.safariMode = needsSafariCompatibility();
            this.session = null;
            this.draining = null;
            this.launchTimer = null;
            this.readyAfter = 0;
            this.stream = null;
            this.hasRequestedSafariMic = false;
            this.streamTarget = null;
            this.pendingStreamArm = false;
            this.events = [];
            this.lastStage = 'idle';
            this.generation = 0;
            this.destroyed = false;
            this.pageHide = () => this.cancel();
            this.visibilityChange = () => { if (global.document && global.document.hidden) this.cancel(); };
            if (global.addEventListener) global.addEventListener('pagehide', this.pageHide);
            if (global.document && global.document.addEventListener) global.document.addEventListener('visibilitychange', this.visibilityChange);
        }

        static normalizeTranscript(value) { return normalizeTranscript(value); }
        static spellingsFor(question) { return spellingsFor(question); }
        static aliasesFor(question) { return aliasesFor(question); }
        static matches(question, transcript) { return matches(question, transcript); }

        get captureActive() {
            return Boolean(this.draining || this.session && this.session.nativeRequested && !this.session.nativeEnded || this.stream && this.stream.active);
        }

        get captureState() {
            if (this.stream && this.stream.active) {
                const state = this.stream.getDiagnostics();
                return state.releasing || state.stopping ? 'closing' : state.captureReady ? 'on' : 'opening';
            }
            if (this.draining) return 'closing';
            if (this.streamTarget && this.pendingStreamArm) return 'opening';
            if (this.session) return this.session.stopping ? 'closing' : this.session.startedAt === null ? 'opening' : 'on';
            return 'off';
        }

        record(stage, details = {}) {
            this.lastStage = stage;
            // Only call with event metadata: never store audio, answers, or
            // transcripts in diagnostics. Sharing is an explicit user action.
            this.events.push({ ms: Math.round(this.now()), stage, ...details });
            if (this.events.length > 48) this.events.shift();
            try {
                if (global.DojoMicDiagnostics && typeof global.DojoMicDiagnostics.record === 'function') {
                    const { nativeMessage, ...metadata } = details;
                    global.DojoMicDiagnostics.record(stage, { ...metadata, build: VOICE_BUILD,
                        profile: this.safariMode ? 'Safari' : 'standard', captureState: this.captureState });
                }
            } catch (_) { /* Diagnostic storage must never interrupt a reading turn. */ }
        }

        getDiagnostics() {
            const nav = global.navigator || {};
            return { build: VOICE_BUILD, profile: this.safariMode ? 'Safari' : 'standard', language: 'ja-JP',
                browser: String(nav.userAgent || '').slice(0, 320), platform: String(nav.platform || '').slice(0, 40),
                secureContext: global.isSecureContext !== false, online: nav.onLine !== false, standalone: nav.standalone === true,
                supported: this.supported, captureActive: this.captureActive, captureState: this.captureState, stage: this.lastStage,
                mode: this.streamTarget || this.stream && this.stream.active ? 'hands-free live' : 'single answer',
                stream: this.stream ? this.stream.getDiagnostics() : null, events: this.events.map(event => ({ ...event })) };
        }

        emitState(status, transcript, details = {}) {
            if (!this.destroyed && this.onState) this.onState({ status, captureState: this.captureState, ...(transcript === undefined ? {} : { transcript }), ...details });
        }

        emitError(code, details) {
            this.record('error', { code, ...(details && details.nativeMessage ? { nativeMessage: String(details.nativeMessage).slice(0, 160) } : {}) });
            let message = ERROR_MESSAGES[code] || ERROR_MESSAGES['recognition-error'];
            if (this.safariMode && ['not-allowed', 'service-not-allowed', 'language-not-supported', 'recognition-timeout'].includes(code)) {
                message += ' In Safari, allow this site’s microphone and enable Siri in Settings. If using a Home Screen shortcut, try the game in a normal Safari tab.';
            }
            if (!this.destroyed && this.onError) this.onError(Object.assign({ code, message,
                retryable: this.safariMode && code === 'aborted', requiresGesture: code === 'microphone-busy' }, details));
        }

        current(session) { return !this.destroyed && this.session === session && !session.settled; }

        now() { return global.performance && typeof global.performance.now === 'function' ? global.performance.now() : Date.now(); }

        clearEndpoint(session) {
            global.clearTimeout(session.endpointTimer);
            session.endpointTimer = null;
            session.endpointCandidate = '';
        }

        prepareEndpoint(session, transcript) {
            const candidate = normalizeTranscript(transcript);
            if (session.stopping || session.startedAt === null || !candidate || isAnswerPhrasePending(session.target, transcript) ||
                !this.safariMode && !matches(session.target, transcript)) {
                this.clearEndpoint(session);
                return;
            }
            if (session.endpointCandidate === candidate) return;
            this.clearEndpoint(session);
            session.endpointCandidate = candidate;
            // A stable complete hypothesis can ask the service to finish sooner.
            // It cannot score: only the service's final result below can do that.
            session.endpointTimer = global.setTimeout(() => {
                if (this.current(session) && session.endpointCandidate === candidate && normalizeTranscript(session.interim) === candidate) this.stop();
            }, this.safariMode ? 900 : 200);
        }

        markReady(session, stage) {
            if (!this.current(session) || session.stopping) return;
            this.record(stage);
            if (session.startedAt === null) {
                session.startedAt = this.now();
                global.clearTimeout(session.startTimer);
                global.clearTimeout(session.recordTimer);
                session.recordTimer = global.setTimeout(() => { if (this.current(session)) this.stop(); }, 10000);
            }
            this.emitState('listening', undefined, { captureReady: true, speechDetected: session.speechDetected });
        }

        dispose(session, abort) {
            session.settled = true;
            for (const timer of [session.startTimer, session.recordTimer, session.processTimer, session.endpointTimer]) if (timer != null) global.clearTimeout(timer);
            for (const event of ['onstart', 'onaudiostart', 'onspeechstart', 'onresult', 'onerror', 'onend', 'onnomatch', 'onspeechend', 'onaudioend']) session.rec[event] = null;
            if (this.session === session) this.session = null;
            if (this.safariMode && session.nativeRequested && !session.nativeEnded && !this.destroyed) {
                // A final result precedes native end in WebKit. Keep the release
                // callback even though answer callbacks are already invalidated.
                this.draining = session;
                session.rec.onend = () => this.releaseDrain(session);
                this.watchDrain(session);
                try {
                    if (abort) session.rec.abort();
                    else if (!session.nativeStopRequested) { session.nativeStopRequested = true; session.rec.stop(); }
                } catch (_) { /* The bounded release watchdog handles missing end. */ }
            } else if (abort && (!this.safariMode || session.nativeRequested && !session.nativeEnded)) {
                try { session.rec.abort(); } catch (_) { try { session.rec.stop(); } catch (_) {} }
            }
        }

        watchDrain(session) {
            global.clearTimeout(session.drainAbortTimer); global.clearTimeout(session.drainTimer);
            session.drainTimedOut = false;
            session.drainAbortTimer = global.setTimeout(() => {
                if (this.draining === session) { try { session.rec.abort(); } catch (_) {} }
            }, 1500);
            session.drainTimer = global.setTimeout(() => {
                if (this.draining !== session) return;
                session.drainTimedOut = true;
                // Never overlap a still-owned native mic just to hide a timeout.
                if (this.session && !this.session.nativeRequested) this.fail(this.session, 'microphone-busy');
                else if (this.streamTarget && this.pendingStreamArm) this.failStream('microphone-busy');
            }, 4000);
        }

        releaseDrain(session) {
            if (this.draining !== session) return;
            session.nativeEnded = true; session.rec.onend = null;
            global.clearTimeout(session.drainAbortTimer); global.clearTimeout(session.drainTimer);
            this.draining = null;
            this.readyAfter = this.now() + 120;
            this.record('released');
            if (this.session) this.queueLaunch(this.session);
            else if (this.streamTarget && this.pendingStreamArm) this.queueStreamArm();
            else this.emitState('idle');
        }

        queueLaunch(session) {
            if (!this.current(session)) return false;
            if (this.draining) {
                if (this.draining.drainTimedOut) this.watchDrain(this.draining);
                return true;
            }
            if (this.stream && this.stream.active) {
                if (session.streamWaitAt === undefined) session.streamWaitAt = this.now();
                if (this.now() - session.streamWaitAt >= 4000) { this.fail(session, 'microphone-busy'); return false; }
                this.launchTimer = global.setTimeout(() => { this.launchTimer = null; this.queueLaunch(session); }, 100);
                return true;
            }
            const delay = this.safariMode ? Math.max(0, this.readyAfter - this.now()) : 0;
            if (delay) {
                this.launchTimer = global.setTimeout(() => { this.launchTimer = null; this.queueLaunch(session); }, delay);
                return true;
            }
            session.startTimer = global.setTimeout(() => this.fail(session, 'recognition-timeout'), 15000);
            session.nativeRequested = true;
            this.record('start-request', { mode: 'single answer' });
            try { session.rec.start(); return true; }
            catch (error) {
                session.nativeRequested = false;
                this.fail(session, error && error.name === 'NotAllowedError' ? 'not-allowed' : 'recognition-error', { nativeMessage: error && error.message });
                return false;
            }
        }

        fail(session, code, details) {
            if (!this.current(session)) return;
            this.dispose(session, true);
            this.emitState('idle');
            if (this.generation === session.generation) this.emitError(code, details);
        }

        startStream(question, fromTap) {
            // iOS can freeze the page while closing its mic, then omit onend.
            // Use the returning child's tap to replace an overdue capture.
            if (fromTap && this.stream && this.stream.releaseStalled) this.reset();
            this.disarm();
            if (!this.supported) { this.emitError('unsupported'); return false; }
            if (!aliasesFor(question).length) { this.emitError('invalid-question'); return false; }
            try { if (global.speechSynthesis && (global.speechSynthesis.speaking || global.speechSynthesis.pending)) global.speechSynthesis.cancel(); } catch (_) {}
            if (!this.stream) {
                try {
                    this.stream = new global.DojoSafariStream({ Recognition: global.SpeechRecognition || global.webkitSpeechRecognition,
                        isAnswerPhrasePending,
                        onEvent: (stage, details) => {
                            if (stage === 'request') this.hasRequestedSafariMic = true;
                            this.record('live-' + stage, details);
                            if (['released', 'cancel'].includes(stage) && !this.streamTarget && !this.session) this.emitState('idle');
                        },
                        onState: state => {
                            const entry = this.streamTarget;
                            if (entry && entry.epoch === state.epoch && this.generation === entry.epoch) {
                                this.emitState(state.status, state.transcript, { captureReady: Boolean(state.captureReady), awaitingPermission: state.awaitingPermission, speechDetected: Boolean(state.speechDetected), live: true });
                            }
                        },
                        onResult: value => {
                            const entry = this.streamTarget;
                            if (!entry || entry.epoch !== value.epoch || this.generation !== entry.epoch || this.destroyed) return;
                            this.streamTarget = null; this.pendingStreamArm = false;
                            const judged = judgeAlternatives(entry.target, value.alternatives, value.readingMs);
                            this.emitState('idle', judged.result && judged.result.transcript, { live: true, captureReady: this.captureActive });
                            if (this.generation !== entry.epoch || this.destroyed) return;
                            if (judged.error) this.emitError(judged.error.code, judged.error);
                            else if (this.onResult) this.onResult(judged.result);
                        },
                        onError: error => {
                            if (this.destroyed || this.session) return;
                            const entry = this.streamTarget;
                            if (error.epoch != null && (!entry || entry.epoch !== error.epoch || this.generation !== entry.epoch)) return;
                            this.streamTarget = null; this.pendingStreamArm = false;
                            const generation = this.generation;
                            this.emitState('idle');
                            if (generation === this.generation) this.emitError(error.code, { ...(error.nativeMessage ? { nativeMessage: error.nativeMessage } : {}) });
                        }
                    });
                } catch (error) { this.emitError('recognition-error', { nativeMessage: error && error.message }); return false; }
            }
            const target = { ...question, voiceAliases: Array.isArray(question.voiceAliases) ? question.voiceAliases.slice() : [] };
            this.streamTarget = { target, epoch: this.generation, fromTap };
            if (fromTap && !this.draining) this.readyAfter = 0;
            this.pendingStreamArm = true;
            this.emitState('starting', undefined, { captureReady: false, live: true });
            return this.queueStreamArm();
        }

        queueStreamArm() {
            if (!this.streamTarget || !this.pendingStreamArm || this.destroyed) return false;
            if (this.draining) {
                if (this.draining.drainTimedOut) this.watchDrain(this.draining);
                return true;
            }
            const delay = Math.max(0, this.readyAfter - this.now());
            if (delay) {
                this.launchTimer = global.setTimeout(() => { this.launchTimer = null; this.queueStreamArm(); }, delay);
                return true;
            }
            const entry = this.streamTarget;
            this.pendingStreamArm = false;
            return this.stream.arm(entry.target, entry.epoch, entry.fromTap, !this.hasRequestedSafariMic);
        }

        failStream(code) {
            const entry = this.streamTarget;
            if (!entry) return;
            this.streamTarget = null; this.pendingStreamArm = false;
            this.emitState('idle');
            if (!this.destroyed && this.generation === entry.epoch) this.emitError(code);
        }

        start(question, options = {}) {
            if (this.destroyed) return false;
            if (this.safariMode && options.keepAlive && global.DojoSafariStream) return this.startStream(question, options.fromTap === true);
            this.cancel();
            if (!this.supported) { this.emitError('unsupported'); return false; }
            if (!aliasesFor(question).length) { this.emitError('invalid-question'); return false; }
            const Recognition = global.SpeechRecognition || global.webkitSpeechRecognition;
            let rec;
            try { rec = new Recognition(); } catch (_) { this.emitError('recognition-error'); return false; }
            // Snapshot the target: mutating/navigating the controller cannot turn
            // speech from the previous activity into a new activity's answer.
            const target = Object.assign({}, question, { voiceAliases: Array.isArray(question.voiceAliases) ? question.voiceAliases.slice() : [] });
            const session = { rec, target, generation: this.generation, settled: false, stopping: false, nativeStopRequested: false, nativeRequested: false, nativeEnded: false, speechDetected: false, interim: '', startedAt: null, endedAt: null, endpointCandidate: '', endpointTimer: null };
            this.session = session;
            rec.lang = 'ja-JP';
            rec.interimResults = true;
            rec.continuous = false;
            rec.maxAlternatives = 10;
            rec.onstart = () => {
                if (!this.current(session) || session.stopping) return;
                this.record('service-start');
                if (!this.safariMode) this.markReady(session, 'ready');
                else if (session.startedAt === null) this.emitState('starting', undefined, { captureReady: false });
            };
            rec.onaudiostart = () => this.markReady(session, 'audio-start');
            rec.onspeechstart = () => { session.speechDetected = true; this.markReady(session, 'speech-start'); };
            rec.onresult = event => {
                if (!this.current(session)) return;
                const groups = [];
                const completeHypothesis = [];
                let unfinished = false;
                for (let index = 0; index < event.results.length; index++) {
                    const result = event.results[index];
                    if (!result || !result.length) continue;
                    if (result[0] && typeof result[0].transcript === 'string') completeHypothesis.push(result[0].transcript);
                    if (!result.isFinal) { unfinished = true; continue; }
                    const alternatives = [];
                    for (let alternative = 0; alternative < Math.min(10, result.length); alternative++) {
                        if (result[alternative] && typeof result[alternative].transcript === 'string') alternatives.push(result[alternative].transcript.trim());
                    }
                    if (alternatives.length) groups.push(alternatives);
                }
                const top = completeHypothesis.join(' ').trim();
                if (unfinished || !groups.length || isAnswerPhrasePending(target, top)) {
                    if (top) session.speechDetected = true;
                    if (this.safariMode && top && session.startedAt === null) this.markReady(session, 'speech-evidence');
                    session.interim = top;
                    this.record('interim', { groups: event.results.length, characters: session.interim.length });
                    this.prepareEndpoint(session, session.interim);
                    this.emitState(session.stopping ? 'processing' : session.startedAt === null ? 'starting' : 'listening', session.interim, { captureReady: session.startedAt !== null, speechDetected: session.speechDetected });
                    return;
                }
                this.clearEndpoint(session);
                // Non-continuous recognition normally has one final group. If a
                // vendor emits several, grade complete joined hypotheses only.
                let alternatives = [''];
                for (const group of groups) alternatives = alternatives.flatMap(prefix => group.map(text => (prefix + ' ' + text).trim())).slice(0, 100);
                const finishedAt = this.now();
                const readingMs = session.startedAt === null ? null : Math.max(1, (session.endedAt === null ? finishedAt : session.endedAt) - session.startedAt);
                const judged = judgeAlternatives(target, alternatives, readingMs);
                this.record('final', { groups: groups.length, alternatives: alternatives.length });
                if (judged.error) { this.fail(session, judged.error.code, judged.error); return; }
                this.dispose(session, !this.safariMode);
                this.emitState('idle', judged.result.transcript);
                if (!this.destroyed && this.generation === session.generation && this.onResult) this.onResult(judged.result);
            };
            rec.onerror = event => this.fail(session, event && event.error ? event.error : 'recognition-error', { nativeMessage: event && event.message });
            rec.onnomatch = () => this.fail(session, 'no-match');
            rec.onend = () => {
                session.nativeEnded = true;
                this.record('native-end');
                if (this.current(session)) this.fail(session, session.interim ? 'no-match' : 'no-speech');
            };
            rec.onspeechend = () => { if (this.current(session)) this.finishCapture(session, true); };
            rec.onaudioend = () => { if (this.current(session)) this.finishCapture(session, true); };
            // Cancel target audio first, as in activities.js. The app must never
            // earn a hit by recognizing its own speech synthesis.
            try { if (global.speechSynthesis && (global.speechSynthesis.speaking || global.speechSynthesis.pending)) global.speechSynthesis.cancel(); } catch (_) {}
            this.emitState('starting');
            if (!this.current(session)) return false;
            return this.queueLaunch(session);
        }

        finishCapture(session, stopNative) {
            if (!this.current(session)) return false;
            if (!session.stopping) {
                session.stopping = true;
                session.endedAt = this.now();
                this.clearEndpoint(session);
                global.clearTimeout(session.startTimer);
                global.clearTimeout(session.recordTimer);
                this.record('processing', { requestedStop: stopNative });
                this.emitState('processing', session.interim, { captureReady: session.startedAt !== null });
                if (!this.current(session)) return false;
                session.processTimer = global.setTimeout(() => this.fail(session, session.interim ? 'no-match' : 'no-speech'), this.safariMode ? 8000 : 3000);
            }
            // Native speechend can precede finalization. The Finish button must
            // still send stop once even when the UI already says Checking.
            if (stopNative && !session.nativeStopRequested) {
                session.nativeStopRequested = true;
                this.record('stop-request');
                try { session.rec.stop(); } catch (_) { this.fail(session, 'recognition-error'); }
            }
            return true;
        }

        stop() {
            if (this.streamTarget && this.stream) return this.stream.stop();
            const session = this.session;
            if (!session || !this.current(session)) return false;
            if (!session.nativeRequested) { this.cancel(); return true; }
            return this.finishCapture(session, true);
        }

        disarm() {
            this.generation++;
            global.clearTimeout(this.launchTimer); this.launchTimer = null;
            this.streamTarget = null; this.pendingStreamArm = false;
            if (this.stream) this.stream.disarm();
            const session = this.session;
            if (session) this.dispose(session, true);
            this.emitState('idle', undefined, { live: Boolean(this.stream && this.stream.active), captureReady: this.captureActive });
        }

        cancel() {
            this.disarm();
            if (this.stream) this.stream.cancel();
        }

        reset() {
            if (this.destroyed) return false;
            this.cancel();
            if (this.stream) { this.stream.destroy(); this.stream = null; }
            if (this.draining) {
                const old = this.draining;
                global.clearTimeout(old.drainAbortTimer); global.clearTimeout(old.drainTimer);
                old.rec.onend = null;
                try { old.rec.abort(); } catch (_) {}
                this.draining = null;
            }
            this.readyAfter = this.now() + 400;
            this.record('manual-reset');
            return true;
        }

        destroy() {
            if (this.destroyed) return;
            this.destroyed = true;
            this.generation++;
            global.clearTimeout(this.launchTimer); this.launchTimer = null;
            if (this.session) this.dispose(this.session, true);
            if (this.stream) { this.stream.destroy(); this.stream = null; }
            this.streamTarget = null; this.pendingStreamArm = false;
            if (this.draining) {
                const session = this.draining;
                global.clearTimeout(session.drainAbortTimer); global.clearTimeout(session.drainTimer);
                session.rec.onend = null;
                try { session.rec.abort(); } catch (_) {}
                this.draining = null;
            }
            if (global.removeEventListener) global.removeEventListener('pagehide', this.pageHide);
            if (global.document && global.document.removeEventListener) global.document.removeEventListener('visibilitychange', this.visibilityChange);
            this.onState = this.onResult = this.onError = null;
        }
    }

    global.DojoVoice = DojoVoice;
    if (typeof module !== 'undefined' && module.exports) module.exports = DojoVoice;
})(typeof window !== 'undefined' ? window : globalThis);
