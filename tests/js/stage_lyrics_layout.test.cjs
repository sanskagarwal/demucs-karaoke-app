const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

function loadController(storage = {}) {
    const window = {
        matchMedia: () => ({matches: false}),
        localStorage: {getItem: (key) => storage[key] ?? null, setItem() {}},
        addEventListener() {},
    };
    const context = vm.createContext({window, document: {}});
    vm.runInContext(fs.readFileSync('static/stage-lyrics.js', 'utf8'), context);
    return new window.StageLyricsController({});
}

function timedCue(time, text, wordSeconds = 0.4) {
    const words = text.split(' ').map((word, index) => ({
        word, start: time + index * wordSeconds, end: time + (index + 1) * wordSeconds,
    }));
    return {time, end: words[words.length - 1].end, text, words};
}

test('two-line layout alternates slots and restarts on top after a break', () => {
    const lyrics = loadController();
    lyrics.setCues([timedCue(10, 'one a'), timedCue(12, 'two b'), timedCue(14, 'three c'), timedCue(40, 'four d')]);
    const texts = lyrics.cues.map((cue) => (cue.countdown ? '....' : `${cue.text}@${cue.slot}`)).join(' | ');
    assert.equal(texts, '.... | one a@0 | two b@1 | three c@0 | .... | four d@0');

    lyrics.activeCueIndex = 0; // countdown before the first line
    assert.equal(JSON.stringify(lyrics.getTwoLineLayout()), JSON.stringify({slots: [1, 2], countdownIndex: 0}));
    lyrics.activeCueIndex = 2; // singing the bottom line: the top already shows the next one
    assert.deepEqual([...lyrics.getTwoLineLayout().slots], [3, 2]);
    lyrics.activeCueIndex = 3; // next line is after a break, so it is not previewed
    assert.deepEqual([...lyrics.getTwoLineLayout().slots], [3, null]);
});

test('break pill counts down to singing only for long gaps', () => {
    const lyrics = loadController();
    lyrics.setCues([timedCue(30, 'intro over'), timedCue(32, 'short gap'), timedCue(50, 'after break')]);
    const first = lyrics.cues.findIndex((cue) => cue.text === 'intro over');
    assert.equal(lyrics.getBreakLabel(5, -1), '0:25');
    assert.equal(lyrics.getBreakLabel(27, -1), null); // countdown dots take over
    assert.equal(lyrics.getBreakLabel(31, first), null); // 1.2 s gap
    const beforeBreak = lyrics.cues.findIndex((cue) => cue.text === 'short gap');
    assert.equal(lyrics.getBreakLabel(40, beforeBreak), '0:10');
});

test('untimed lines get a sweep and runaway lines are split into timed chunks', () => {
    const lyrics = loadController();
    const verse = Array.from({length: 30}, (_, index) => `word${index}`).join(' ');
    lyrics.setCues([{time: 1, text: 'no word timings here'}, timedCue(10, verse, 0.5)]);
    const plain = lyrics.cues.find((cue) => cue.text === 'no word timings here');
    assert.equal(plain.words.length, 4);
    assert.ok(plain.words[3].end > plain.words[0].start && plain.end <= 1 + 6);

    const chunks = lyrics.cues.filter((cue) => cue.text.startsWith('word'));
    assert.ok(chunks.length > 1);
    assert.equal(chunks.map((cue) => cue.text).join(' '), verse);
    chunks.forEach((cue) => assert.ok(cue.text.length <= 60, cue.text));
    assert.equal(chunks[1].time, chunks[1].words[0].start);
});

test('bracketed backing vocals are marked, whole-line brackets are not', () => {
    const lyrics = loadController();
    const words = (text) => text.split(' ').map((word) => ({word}));
    assert.deepEqual([...lyrics.findAsideWordIndexes(words('Hello (oh oh), world [yeah]'))], [1, 2, 4]);
    assert.deepEqual([...lyrics.findAsideWordIndexes(words('(all of it)'))], []);
    assert.deepEqual([...lyrics.findAsideWordIndexes(words('open (never closed'))], []);
});

test('saved v2/v3 settings keep size but move to the scroll layout', () => {
    const fromV2 = loadController({
        karaoke_stage_lyrics_settings_v2: JSON.stringify({sizeVw: 3.2, lineBehavior: 'rolling', animation: 'fade'}),
    });
    assert.equal(fromV2.settings.sizeVw, 3.2);
    assert.equal(fromV2.settings.lineBehavior, 'rolling_scroll');
    assert.equal(fromV2.settings.animation, 'crop');

    const fromV3 = loadController({
        karaoke_stage_lyrics_settings_v3: JSON.stringify({sizeVw: 5, lineBehavior: 'two_line', previousLines: 1, nextLines: 2}),
    });
    assert.deepEqual(
        [fromV3.settings.sizeVw, fromV3.settings.lineBehavior, fromV3.settings.previousLines, fromV3.settings.nextLines],
        [5, 'rolling_scroll', 0, 1],
    );
});

test('looks change layout fields only and ignore unknown names', () => {
    const lyrics = loadController();
    lyrics.applySettingsObject = (settings) => { lyrics.settings = lyrics.normalizeSettings(settings); return true; };
    lyrics.settings = {...lyrics.settings, textColor: '#ff0000'};
    assert.equal(lyrics.applyLook('big'), true);
    assert.deepEqual([lyrics.settings.sizeVw, lyrics.settings.textColor], [6, '#ff0000']);
    assert.equal(lyrics.applyLook('toString'), false);
});
