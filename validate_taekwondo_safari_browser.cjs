// Safari lifecycle contracts in isolated Chromium, with real CDP touch input.
// Native audio and cumulative recognizer events are synthetic. This does not
// establish physical Safari, iPad microphone, speech-service, or audio quality.
// DOJO_CACHE_ONLY=1 runs only the generated-worker offline runtime check.
// DOJO_DIAGNOSTICS_ONLY=1 runs only report persistence and user-driven export.
// DOJO_SYLLABLES_ONLY=1 runs dictation regressions and the Chrome endpoint check.
// DOJO_MIC_ONLY=1 exercises the iPhone mic controls, stalled finals, quiet
// capture recovery, and keeping the same card across interruptions.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = __dirname;
const output = process.env.AUDIT_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(), 'dojo-safari-live-'));
fs.mkdirSync(output, { recursive: true });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [], exceptions = [], requests = [];
const cacheOnly = process.env.DOJO_CACHE_ONLY === '1';
const diagnosticsReviewOnly = process.env.DOJO_DIAGNOSTICS_REVIEW_ONLY === '1';
const diagnosticsOnly = process.env.DOJO_DIAGNOSTICS_ONLY === '1' || diagnosticsReviewOnly;
const syllablesOnly = process.env.DOJO_SYLLABLES_ONLY === '1';
const micOnly = process.env.DOJO_MIC_ONLY === '1';
const currentBuild = '2026-12-03 mic-4';
const runtimeFiles = ['taekwondo.css','taekwondo-engine.js','taekwondo-writing.js','taekwondo-safari-stream.js','taekwondo-diagnostics.js','taekwondo-voice.js','taekwondo-scene.js','taekwondo.js'];
let controls = [], cacheEvidence = null, diagnosticsEvidence = null;
const server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { requests.push({ path: pathname, status: 403 }); response.writeHead(403).end(); return; }
    fs.readFile(file, (error, bytes) => {
        requests.push({ path: pathname, status: error ? 404 : 200 });
        if (error) { response.writeHead(404).end(); return; }
        response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
        response.end(bytes);
    });
});
let browser, socket, send, evaluate;
function pass(name) { checks.push(name); console.log('PASS ' + name); }
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const profile = fs.mkdtempSync(path.join(output, 'isolated-profile-'));
    browser = spawn(process.env.BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
        '--headless=new', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox',
        '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
        '--remote-allow-origins=*', '--user-data-dir=' + profile, 'about:blank'
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let launchError;
    browser.on('error', error => { launchError = error; }); browser.stderr.on('data', () => {});
    let port;
    for (let index = 0; index < 120; index++) {
        if (launchError) throw launchError;
        try { port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; break; } catch (_) {}
        await pause(250);
    }
    assert.ok(port, 'Isolated browser starts');
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json')).json();
    const auditTarget = targets.find(target => target.type === 'page');
    socket = new WebSocket(auditTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let serial = 0; const pending = new Map();
    socket.onmessage = event => {
        const message = JSON.parse(event.data), item = pending.get(message.id);
        if (item) { pending.delete(message.id); clearTimeout(item.timer); message.error ? item.reject(Error(JSON.stringify(message.error))) : item.resolve(message.result); }
        else if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails);
    };
    socket.onclose = () => { for (const item of pending.values()) { clearTimeout(item.timer); item.reject(Error('Browser closed')); } pending.clear(); };
    send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++serial, timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 30000);
        pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
    });
    evaluate = async expression => {
        const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (response.exceptionDetails) throw Error(JSON.stringify(response.exceptionDetails));
        return response.result.value;
    };
    const waitFor = async (expression, label = expression, timeout = 10000) => {
        const deadline = Date.now() + timeout;
        do { if (await evaluate(expression)) return; await pause(50); } while (Date.now() < deadline);
        throw Error('Timed out: ' + label);
    };
    const tap = async selector => {
        await evaluate(`new Promise(resolve=>{const button=document.querySelector(${JSON.stringify(selector)});if(!button||button.disabled||!button.getClientRects().length)throw Error('Unavailable '+${JSON.stringify(selector)});button.scrollIntoView({behavior:'instant',block:'nearest',inline:'nearest'});requestAnimationFrame(()=>requestAnimationFrame(resolve));})`);
        const point = await evaluate(`(() => {const button=document.querySelector(${JSON.stringify(selector)}),r=button.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!button.contains(hit))throw Error('Touch target obscured '+${JSON.stringify(selector)}+' by '+(hit?.id||hit?.tagName));return {x,y};})()`);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 81, radiusX: 3, radiusY: 3, force: .7 }] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const snapshot = () => evaluate(`({save:JSON.parse(localStorage.getItem(DojoGame.SAVE_VERSION)),player:Number(document.querySelector('#player-health').getAttribute('aria-valuenow')),opponent:Number(document.querySelector('#opponent-health').getAttribute('aria-valuenow')),starts:__native.starts,constructed:__native.instances.length,stops:__native.stops,aborts:__native.aborts,overlaps:__native.overlaps,handsfree:document.querySelector('#handsfree-toggle').getAttribute('aria-pressed')==='true',status:document.querySelector('#voice-status').textContent,recovery:!document.querySelector('#voice-recovery').hidden,capture:__voice.captureActive,audioResumes:__audio.resumes,diagnostics:__voice.getDiagnostics()})`);
    const result = (groups, resultIndex = 0, instance = -1) => evaluate(`__native.instances.at(${instance}).emit(${JSON.stringify(groups)},${resultIndex})`);
    const ready = starts => waitFor(`__native.starts===${starts}&&__native.instances.at(-1).ready&&/^Listening/i.test(document.querySelector('#voice-status').textContent)`, 'Audio capture ready after ' + starts + ' native starts');
    const nextQuestion = id => waitFor(`JSON.parse(localStorage.getItem(DojoGame.SAVE_VERSION)).phase==='question'&&JSON.parse(localStorage.getItem(DojoGame.SAVE_VERSION)).question.id!==${JSON.stringify(id)}&&__voice.getDiagnostics().stream?.armed===true`, 'A new question armed for its own speech');
    const openVoiceOptions = async () => {
        if (!await evaluate(`document.querySelector('#voice-options').open`)) {
            await tap('#voice-options > summary');
            await waitFor(`document.querySelector('#voice-options').open`);
        }
    };
    const tapVoiceOption = async selector => {
        await openVoiceOptions();
        await tap(selector);
    };
    const screenshot = async name => {
        const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(image.data, 'base64'));
    };
    await send('Page.enable'); await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', platform: 'MacIntel' });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const query=new URL(location.href).searchParams;
        if(location.pathname.endsWith('/taekwondo.html')&&query.get('preserve')!=='1')localStorage.clear();
        Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5});
        window.DOJO_MIC_REPORT_URL='https://fionas-dojo-mic-reports.bumnumber1.chatgpt.site/import';
        window.__native={instances:[],starts:0,stops:0,aborts:0,overlaps:0,audioDelay:180,dropEnd:false,holdAudioAfterAbort:false,finalizeOnStop:false,deafRestarts:false,scriptedPrompts:[]};
        document.addEventListener('click', event => {
            if (event.isTrusted) __native.buttonTap = event.target.closest('button')?.id;
        }, true);
        window.addEventListener('click', () => { __native.buttonTap = undefined; });
        // Only this fixture's lesson selection is deterministic. The real
        // canonical generator, move metadata, fight rules, and saves still run.
        let Game;Object.defineProperty(window,'DojoGame',{configurable:true,get:()=>Game,set:G=>{Game=Object.freeze({...G,createQuestion(...args){
            const prompt=__native.scriptedPrompts.shift();if(!prompt)return G.createQuestion(...args);
            for(let seed=0;seed<1000;seed++){const fixture=G.createQuestion(args[0],args[1],args[2],()=>seed/1000,args[4],args[5]);if(fixture.prompt===prompt)return fixture;}
            throw Error('Canonical fixture unavailable: '+prompt);
        }});
        const fixture=query.get('fixture');
        if(fixture&&fixture.startsWith('reset-')){
            const progress=G.createProgress();
            for(let belt=0;belt<(fixture==='reset-syllables'?1:fixture==='reset-writing'?4:2);belt++){const win=G.startFight(progress,belt);for(let turn=0;turn<32&&win.status==='fighting';turn++)G.resolveAnswer(win,{correct:true,assisted:false,move:'front-kick',challengeKind:'basic'});if(win.status!=='won')throw Error('Earned fixture failed');G.completeFight(progress,win);}
            if(fixture!=='reset-syllables'){progress.rewards.reading.claimed=true;progress.rewards.reading.flavor='matcha';}
            let fight=null,question=null,phase='lobby',answerResolved=false;
            if(fixture!=='reset-lobby'&&fixture!=='reset-syllables'){
                const belt=fixture==='reset-writing'?4:0;fight=G.startFight(progress,belt);question=G.createQuestion(belt,{},[],()=>.4,'front-kick',progress.belt);
                if(fixture==='reset-loss'){for(let turn=0;turn<40&&fight.status==='fighting';turn++)G.resolveAnswer(fight,{correct:false,assisted:false,move:'front-kick',challengeKind:'basic'});if(fight.status!=='lost')throw Error('Loss fixture failed');phase='answered';answerResolved=true;}
                else if(fixture==='reset-terminal-manual'){for(let turn=0;turn<32&&fight.opponentHp>7&&fight.status==='fighting';turn++)G.resolveAnswer(fight,{correct:true,assisted:true,move:'front-kick',challengeKind:'basic'});if(fight.status!=='fighting'||fight.opponentHp>7)throw Error('Terminal manual fixture failed');phase='question';}
                else{G.resolveAnswer(fight,{correct:false,move:'front-kick'});G.resolveAnswer(fight,{correct:false,move:'front-kick'});G.resolveAnswer(fight,{correct:true,move:'front-kick'});phase='question';}
            }
            localStorage.setItem(G.SAVE_VERSION,JSON.stringify({progress,fight,question,phase,answerResolved,answerWasBlock:false,assisted:false,writingIndex:0,selectedMove:'front-kick',recent:question?[question.id]:[],challengeSet:null,writingDraft:null,soundEnabled:true,reducedMotion:true}));
            localStorage.setItem('lesson-other-sentinel','keep this lesson');
            localStorage.setItem('fiona-year1-review-weeks1-13-v1',JSON.stringify({sentinel:'keep selected words'}));
        }
        }});
        window.__audio={resumes:0,constructs:0,suspends:0};
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(Audio){window.AudioContext=class extends Audio{constructor(...args){super(...args);__audio.constructs++;}resume(){__audio.resumes++;return super.resume();}suspend(){__audio.suspends++;return super.suspend();}};}
        class NativeRecognition {
            constructor(){this.active=false;this.ready=false;this.history=[];__native.instances.push(this);}
            start(){if(__native.instances.some(rec=>rec!==this&&rec.active)){__native.overlaps++;throw new DOMException('Synthetic audio lease is still held','InvalidStateError');}this.active=true;this.hearsAudio=!__native.deafRestarts||__native.starts===0;this.activated=Boolean(navigator.userActivation?.isActive);this.startButton=__native.buttonTap;__native.starts++;setTimeout(()=>{if(this.active)this.onstart?.();},30);setTimeout(()=>{if(this.active&&this.hearsAudio){this.ready=true;this.onaudiostart?.();}},__native.audioDelay);}
            emit(groups,resultIndex=0){if(!this.hearsAudio)return;this.history=groups;const results=groups.map(([words,final=true])=>Object.assign((Array.isArray(words)?words:[words]).map(transcript=>({transcript,confidence:.8})),{isFinal:final}));this.onresult?.({resultIndex,results});}
            stop(){__native.stops++;this.ready=false;if(__native.finalizeOnStop){setTimeout(()=>this.emit(this.history.map(([words])=>[words,true]),Math.max(0,this.history.length-1)),40);setTimeout(()=>this.end(),160);}}
            abort(){__native.aborts++;this.ready=false;if(!__native.holdAudioAfterAbort)this.active=false;if(!__native.dropEnd)setTimeout(()=>this.end(),20);}
            end(){this.active=false;this.ready=false;this.onaudioend?.();this.onend?.();}
        }
        if (navigator.userAgent.includes('Version/')) {
            window.SpeechRecognition=undefined;
            window.webkitSpeechRecognition=NativeRecognition;
        } else {
            window.SpeechRecognition=NativeRecognition;
            window.webkitSpeechRecognition=undefined;
        }
        let Voice;Object.defineProperty(window,'DojoVoice',{configurable:true,get:()=>Voice,set:Ctor=>{Voice=class extends Ctor{constructor(options){super(options);window.__voice=this;}};}});
        let Writing;Object.defineProperty(window,'DojoWriting',{configurable:true,get:()=>Writing,set:Ctor=>{Writing=class extends Ctor{constructor(...args){super(...args);window.__writing=this;}};}});
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedMicDetails=text;}}});
    ` });
    const address = 'http://127.0.0.1:' + server.address().port + '/taekwondo.html';
    async function fresh(safari = true, scriptedPrompts = [], fixture = '', enter = true) {
        await send('Page.navigate', { url: address + (fixture ? '?fixture=' + encodeURIComponent(fixture) : '') });
        await waitFor(`document.documentElement.dataset.dojoReady==='true'`);
        await evaluate(`__native.scriptedPrompts=${JSON.stringify(scriptedPrompts)}`);
        if (enter) { await tap('#start-button'); await waitFor(`!document.querySelector('#challenge-panel').hidden`); }
        assert.equal(await evaluate('__voice.safariMode'), safari);
    }

    async function verifyChildMicrophone() {
        const primary = '#handsfree-toggle';
        await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone' });
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
        await fresh(true, ['こ', 'さ', 'し']);
        assert.equal((await snapshot()).starts, 0);
        assert.equal(await evaluate(`document.querySelector('#voice-options').open`), false);
        assert.match(await evaluate(`document.querySelector('#handsfree-toggle').textContent`), /Start microphone/i);
        const firstCard = await evaluate(`['#question-glyph', '#handsfree-toggle'].map(selector => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return {selector, width:r.width, height:r.height, left:r.left, top:r.top, right:r.right, bottom:r.bottom};
        })`);
        for (const rect of firstCard) {
            assert.ok(rect.width >= 44 && rect.height >= 44, rect.selector + ' is large enough to read or tap');
            assert.ok(rect.left >= 0 && rect.top >= 0 && rect.right <= 390.5 && rect.bottom <= 844.5,
                rect.selector + ' is visible upon entering a phone fight: ' + JSON.stringify(rect));
        }
        await screenshot('iphone-first-reading-card');
        await evaluate('__native.audioDelay=1100');
        await tap(primary);
        assert.equal(await evaluate('__native.instances[0].startButton'), 'handsfree-toggle');
        const opening = await snapshot();
        assert.match(opening.status, /Getting the microphone ready/i);
        assert.equal(opening.diagnostics.captureState, 'opening');
        await ready(1);
        assert.match(await evaluate(`document.querySelector('#handsfree-toggle').textContent`), /Stop microphone/i);
        let before = await snapshot();
        // A service can report silence and close during the feedback animation,
        // after a valid final has been scored but before the next prompt is armed.
        await evaluate(`(() => { const rec = __native.instances[0]; rec.emit([['こ',true]]); rec.onerror?.({error:'no-speech'}); rec.end(); })()`);
        await nextQuestion(before.save.question.id);
        await ready(2);
        let after = await snapshot();
        assert.equal(after.save.question.prompt, 'さ'); assert.ok(after.opponent < before.opponent);
        assert.equal(after.handsfree, true); assert.equal(after.player, before.player); assert.equal(after.overlaps, 0);
        pass('One iPhone-sized touch starts reading, waits for audio, and keeps the next question playable when Safari closes during feedback');

        before = after;
        await tap('#pause-button');
        await waitFor('!__voice.captureActive');
        await pause(250);
        await tap('#resume-button'); await ready(3);
        assert.equal(await evaluate('__native.instances.at(-1).startButton'), 'resume-button');
        assert.deepEqual((await snapshot()).save, before.save);
        // Safari sometimes drops onend when iOS suspends a tab immediately
        // after abort. Keep its callback to simulate a delayed native final.
        await evaluate('__native.dropEnd=true; window.__beforeHideResult=__native.instances.at(-1).onresult;');
        const other = await send('Target.createTarget', { url: 'about:blank' });
        await send('Target.activateTarget', { targetId: other.targetId });
        await waitFor('document.hidden && !__native.instances.some(rec => rec.active)');
        await pause(4500);
        assert.equal(await evaluate('__native.starts'), 3, 'The hidden tab never reopens a cancelled microphone');
        await send('Target.activateTarget', { targetId: auditTarget.id });
        await send('Target.closeTarget', { targetId: other.targetId });
        await waitFor('!document.hidden');
        await pause(1100);
        after = await snapshot();
        assert.equal(after.starts, 3); assert.equal(after.handsfree, false); assert.deepEqual(after.save, before.save);
        assert.doesNotMatch(after.status, /^Listening/i);
        assert.equal(await evaluate('__native.instances.some(rec => rec.active)'), false);
        await evaluate('__native.dropEnd=false');
        await tap(primary); await ready(4);
        assert.equal(await evaluate('__native.instances.at(-1).startButton'), 'handsfree-toggle');
        await evaluate(`__beforeHideResult({resultIndex:0, results:[Object.assign([{transcript:${JSON.stringify(before.save.question.prompt)}}],{isFinal:true})]})`);
        assert.deepEqual((await snapshot()).save, before.save, 'Late speech from the cancelled capture cannot score');
        await result([[before.save.question.prompt, true]]);
        after = await snapshot();
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player); assert.equal(after.overlaps, 0);
        await nextQuestion(before.save.question.id); before = await snapshot();
        await tap(primary); await waitFor('!__voice.captureActive');
        await pause(1100);
        after = await snapshot();
        assert.equal(after.starts, 4); assert.equal(after.capture, false); assert.deepEqual(after.save, before.save);
        pass('Returning from an app switch with a missing native end stays quiet; the first primary tap accepts fresh speech for the saved card and rejects the late callback');

        before = await snapshot();
        await evaluate('__native.audioDelay=60000; __native.dropEnd=true');
        await tap(primary);
        await waitFor(`/Try microphone again/i.test(document.querySelector('#handsfree-toggle').textContent)`, 'A stalled native startup offers the primary retry', 40000);
        const failed = await snapshot();
        assert.equal(failed.handsfree, false); assert.doesNotMatch(failed.status, /^Listening/i);
        assert.deepEqual(failed.save, before.save); assert.equal(failed.overlaps, 0);
        assert.equal(await evaluate(`document.querySelector('#voice-options').open`), false);
        await evaluate('__native.audioDelay=180; __native.dropEnd=false');
        await tap(primary); await ready(failed.starts + 1);
        assert.equal(await evaluate('__native.instances.at(-1).startButton'), 'handsfree-toggle');
        await result([[before.save.question.prompt, true]]);
        after = await snapshot();
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player); assert.equal(after.overlaps, 0);
        await tap(primary); await waitFor('!__voice.captureActive');
        pass('A native recognizer that starts without audio and drops its end event times out safely; one primary retry accepts the same answer with microphone options closed');

        await fresh(true, ['し', 'こ', 'さ']);
        await tap(primary); await ready(1);
        before = await snapshot();
        await evaluate('window.__retiredResult=__native.instances[0].onresult');
        await result([['し', false]]);
        // No speechend, audioend, or natural final. Wait for the application
        // to request native finalization, then provide the service's final.
        await waitFor('__native.stops===1', 'A stalled interim requests its final', 8000);
        assert.deepEqual((await snapshot()).save, before.save, 'An interim and a stop request cannot score');
        await result([['詩', true]]);
        await evaluate('__native.instances[0].end()');
        await nextQuestion(before.save.question.id); await ready(2);
        after = await snapshot();
        assert.equal(after.save.question.prompt, 'こ');
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.ok(after.opponent < before.opponent);
        assert.equal(after.player, before.player);
        before = after;
        await evaluate(`__retiredResult({resultIndex:0,results:[Object.assign([{transcript:'こ',confidence:.9}],{isFinal:true})]})`);
        assert.deepEqual((await snapshot()).save, before.save, 'The retired microphone cannot answer the next card');
        await evaluate(`(() => {
            const rec = __native.instances[1];
            rec.emit([['こ', true]]);
            rec.emit([['こ', true], ['猫', false]], 1);
            rec.emit([['こ', true]], 1);
        })()`);
        after = await snapshot();
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.ok(after.opponent < before.opponent);
        assert.equal(after.handsfree, true);
        assert.equal(after.overlaps, 0);
        pass('A stalled iPhone interim requests a final, scores once on delivery and accepts fresh speech on the next card');

        await nextQuestion(before.save.question.id); await ready(3);
        before = await snapshot();
        assert.equal(before.save.question.prompt, 'さ');
        assert.equal(before.save.fight.journal.length, 2, 'Retracting a feedback interim cannot answer or penalize the next card');
        await result([['差', true]]);
        after = await snapshot();
        assert.equal(after.save.fight.journal.length, 3);
        assert.ok(after.opponent < before.opponent);
        assert.equal(after.player, before.player);
        assert.equal(after.overlaps, 0);
        pass('Safari can withdraw a feedback interim and reuse index zero on a fresh microphone for the next card');

        await fresh(true, ['こ']);
        await tap(primary); await ready(1); before = await snapshot();
        // Deliver the simulated service's final on the first microtask after the
        // quiet callback. An 850 ms retry timer used to leave this card unarmed.
        await evaluate(`new Promise((resolve, reject) => {
            const stream = __voice.stream, previous = stream.onError;
            const timeout = setTimeout(() => reject(Error('No quiet window expired')), 15000);
            stream.onError = function(error) {
                previous.call(this, error);
                if (error.code !== 'no-speech') return;
                stream.onError = previous;
                queueMicrotask(() => {
                    __native.instances[0].emit([['子', true]]);
                    clearTimeout(timeout);
                    resolve();
                });
            };
        })`);
        after = await snapshot();
        assert.equal(after.starts, 1); assert.equal(after.stops, 0); assert.equal(after.aborts, 0);
        assert.deepEqual(after.save.question, before.save.question);
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.equal(after.player, before.player); assert.ok(after.opponent < before.opponent);
        assert.equal(after.save.fight.journal.at(-1).readingMs, undefined);
        pass('Speech arriving immediately after the first quiet window scores on the same warm microphone without a speed bonus');

        await fresh(true, ['こ']);
        await tap(primary); await ready(1); before = await snapshot();
        // The recognizer reported audio capture, but delivers no speech,
        // silence, or end events for two complete listening windows.
        await waitFor('__native.stops===1', 'A persistently silent microphone is asked to finish for the last hands-free retry', 28000);
        assert.deepEqual((await snapshot()).save, before.save);
        await evaluate('__native.instances[0].end()');
        await ready(2);
        after = await snapshot();
        assert.deepEqual(after.save, before.save);
        assert.equal(after.handsfree, true);
        assert.equal(after.overlaps, 0);
        await result([['子', true]]);
        after = await snapshot();
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.ok(after.opponent < before.opponent);
        assert.equal(after.player, before.player);
        assert.equal(after.save.fight.journal.at(-1).readingMs, undefined, 'Reconnecting cannot restart the speed clock');
        pass('Two silent listening windows recover on a fresh iPhone microphone with the same card and health');

        await fresh(true, ['こ', 'さ']);
        await tapVoiceOption('#listen-button'); await ready(1);
        before = await snapshot();
        await result([['こ', false]]);
        await tapVoiceOption('#stop-listening');
        after = await snapshot();
        assert.equal(after.stops, 1);
        assert.equal(after.aborts, 0);
        assert.deepEqual(after.save, before.save, 'Finishing one answer waits for its native final');
        await result([['子', true]]);
        await evaluate('__native.instances[0].end()');
        await waitFor('!__voice.captureActive');
        after = await snapshot();
        assert.ok(after.opponent < before.opponent);
        assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
        assert.equal(after.handsfree, false);
        await tap('#next-button');
        await waitFor(`JSON.parse(localStorage.getItem(DojoGame.SAVE_VERSION)).question.prompt==='さ'`);
        assert.equal((await snapshot()).starts, 1);
        pass('Finish speaking lets an iPhone learner end a manual answer and waits for its final before scoring');

        await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', platform: 'MacIntel' });
        await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 2, mobile: true });
    }
    if (!cacheOnly && !diagnosticsOnly && !syllablesOnly) await verifyChildMicrophone();

    if (!cacheOnly && !diagnosticsOnly && !micOnly) {
    await verifySyllableDictation();
    if (!syllablesOnly) {
    await fresh(true, ['こ','さ','し','そ']); await evaluate('__native.audioDelay=900'); await tap('#handsfree-toggle');
    await pause(100); let state = await snapshot();
    assert.equal(state.starts, 1); assert.doesNotMatch(state.status, /^Listening/);
    assert.equal(await evaluate('__native.instances[0].activated'), true, 'First capture opens inside a real CDP touch activation');
    await ready(1); assert.equal(await evaluate('__native.instances[0].continuous'), true); assert.equal(await evaluate('__native.instances[0].lang'), 'ja-JP');
    pass('A real touch starts one Japanese continuous session; task start is not presented as audio readiness');

    let before = await snapshot(), groups = [['子', true]];
    assert.equal(before.save.question.prompt, 'こ');
    await result(groups);
    let after = await snapshot(); assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
    assert.match(await evaluate(`document.querySelector('#voice-transcript').textContent`), /こ.*ko.*子/);
    groups.push(['ねこ', false]); await result(groups, 1);
    await nextQuestion(before.save.question.id); before = await snapshot();
    groups[1][1] = true; await result(groups, 1); after = await snapshot();
    assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    assert.equal(before.save.question.prompt, 'さ'); groups.push(['差', true]); await result(groups, 2);
    after = await snapshot(); assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
    await nextQuestion(before.save.question.id); before = await snapshot();
    await result(groups, 0); after = await snapshot(); assert.equal(after.opponent, before.opponent);
    assert.equal(before.save.question.prompt, 'し'); groups.push(['市', true]); await result(groups, 3); after = await snapshot();
    assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
    assert.equal(after.starts, 1); assert.equal(after.constructed, 1); assert.equal(after.stops, 0); assert.equal(after.aborts, 0); assert.equal(after.overlaps, 0);
    assert.equal(after.handsfree, true);
    pass('Three final-only kanji spellings answer successive kana on one microphone; replays and previously seen feedback speech stay quarantined');

    await nextQuestion(before.save.question.id); before = await snapshot(); assert.equal(before.save.question.prompt, 'そ');
    groups.push(['sou', true]); await result(groups, groups.length - 1); after = await snapshot();
    assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
    assert.match(await evaluate(`document.querySelector('#voice-transcript').textContent`), /そ.*so.*sou/);
    assert.equal(after.starts, 1);
    pass('A native sou result reads isolated そ as a held O sound and the UI shows the accepted phonetic reading');

    await nextQuestion(before.save.question.id); before = await snapshot();
    const wrong = before.save.question.prompt === 'あ' ? 'か' : 'あ';
    groups.push([wrong, false]); await result(groups, groups.length - 1); groups.at(-1)[1] = true; await result(groups, groups.length - 1); after = await snapshot();
    assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.ok(after.save.fight.pendingDamage > 0);
    await nextQuestion(before.save.question.id); before = await snapshot();
    groups.push([before.save.question.prompt, false]); await result(groups, groups.length - 1); groups.at(-1)[1] = true; await result(groups, groups.length - 1); after = await snapshot();
    assert.equal(after.player, before.player); assert.equal(after.save.fight.pendingDamage, 0); assert.equal(after.starts, 1);
    pass('A genuine wrong kana still queues a block, and a new final in the same stream blocks without damage');

    await nextQuestion(before.save.question.id); before = await snapshot();
    await tap('#pause-button'); await waitFor(`document.querySelector('#pause-dialog').open`); await pause(100);
    assert.equal((await snapshot()).capture, false); assert.ok((await snapshot()).aborts > 0);
    await tap('#resume-button'); await ready(2); after = await snapshot();
    assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    pass('Pause aborts the persistent capture; resume starts one new lease with the same question and health');

    await fresh(); await tap('#sound-toggle');
    assert.equal((await snapshot()).save.soundEnabled, true);
    await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    const resumesBefore = before.audioResumes;
    await result([[before.save.question.prompt, true]]); await nextQuestion(before.save.question.id);
    before = await snapshot(); assert.equal(before.save.soundEnabled, true); assert.equal(before.audioResumes, resumesBefore);
    await evaluate('__native.dropEnd=true;window.__staleSpeech=__native.instances[0].onresult');
    await result([['rewritten immutable result', true]]); await waitFor(`!document.querySelector('#voice-recovery').hidden`);
    after = await snapshot(); assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    await tapVoiceOption('#reconnect-mic'); await ready(2); after = await snapshot();
    assert.equal(after.save.soundEnabled, true); assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    await evaluate(`__staleSpeech({resultIndex:0,results:[Object.assign([{transcript:${JSON.stringify(before.save.question.prompt)},confidence:.8}],{isFinal:true})]})`);
    assert.equal((await snapshot()).opponent, before.opponent);
    assert.equal(after.overlaps, 0); assert.equal(after.audioResumes, resumesBefore);
    pass('History corruption offers a real reconnect that clears a dropped-end lock, preserves health/question, and retains Sound on without output/mic churn');

    await tapVoiceOption('#mic-details-button'); await waitFor(`document.querySelector('#mic-details-dialog').open`);
    const details = await evaluate(`document.querySelector('#mic-diagnostics').value`);
    assert.equal(JSON.parse(details).build, currentBuild); assert.equal(details.includes(before.save.question.prompt), false);
    await tap('#copy-mic-details'); assert.equal(await evaluate('__copiedMicDetails'), details);
    await screenshot('safari-microphone-diagnostics');
    await tap('#mic-details-dialog .text-button[data-close]');
    pass('Microphone details identify the deployed build and copy lifecycle metadata without the answer or recorded audio');

    await fresh(); await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    const priorPrompt = before.save.question.prompt;
    await result([[priorPrompt, false]]); await result([[priorPrompt, true]]); await nextQuestion(before.save.question.id);
    before = await snapshot();
    await result([[priorPrompt, true]], 0); after = await snapshot(); assert.equal(after.opponent, before.opponent); assert.equal(after.player, before.player);
    await result([[priorPrompt, true], [before.save.question.prompt, true]], 1);
    after = await snapshot(); assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player); assert.equal(after.starts, 1);
    pass('A genuinely new final-only result can answer the next question while the old cumulative prefix cannot score again');

    await fresh(); await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    await result([[before.save.question.prompt, false]]); await result([[before.save.question.prompt, true]]);
    await evaluate('__native.instances[0].end()'); await ready(2); after = await snapshot();
    assert.equal(after.handsfree, true); assert.equal(after.recovery, false); assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player); assert.equal(after.overlaps, 0);
    pass('A Safari service that cleanly ends after a correct answer can open the next capture without stopping hands-free');

    await fresh(); await evaluate('__native.deafRestarts=true'); await tap('#handsfree-toggle'); await ready(1);
    const continuousHistory = [];
    for (let turn = 0; turn < 3; turn++) {
        before = await snapshot(); continuousHistory.push([before.save.question.prompt, false]); await result(continuousHistory, turn); await pause(1200);
        after = await snapshot(); assert.equal(after.opponent, before.opponent); assert.equal(after.player, before.player);
        assert.equal(after.starts, 1); assert.equal(after.stops, 0); assert.equal(after.aborts, 0);
        continuousHistory[turn][1] = true; await result(continuousHistory, turn); after = await snapshot();
        assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
        if (turn < 2) await nextQuestion(before.save.question.id);
    }
    assert.equal((await snapshot()).starts, 1);
    pass('Hands-free survives three healthy 1.2-second interim-to-final delays without reopening a native capture that would be deaf on restart');

    await nextQuestion(before.save.question.id); before = await snapshot();
    await tap('#handsfree-toggle'); await waitFor(`!__voice.captureActive`); after = await snapshot();
    assert.equal(after.handsfree, false); assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    assert.match(await evaluate(`document.querySelector('#mic-capture-status').textContent`), /off/i); assert.ok(after.aborts > 0);
    pass('Stop mic closes a persistent capture without grading or losing the assigned question');

    await fresh(); await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    await evaluate(`__native.dropEnd=true;__native.holdAudioAfterAbort=true;__native.instances[0].onerror?.({error:'network',message:'Synthetic speech service unavailable'})`);
    await waitFor(`!document.querySelector('#voice-recovery').hidden`); await tapVoiceOption('#reconnect-mic'); await pause(900);
    after = await snapshot(); assert.equal(after.starts, 1); assert.equal(after.handsfree, false); assert.equal(after.recovery, true);
    assert.doesNotMatch(after.status, /^Listening/); assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent); assert.deepEqual(after.save.question, before.save.question);
    pass('If native audio truly remains busy, reconnect reports failure instead of manufacturing Listening or consuming an answer');

    await fresh(true, ['こ','さ','し']); await evaluate('__native.deafRestarts=true'); await tapVoiceOption('#listen-button'); await ready(1);
    const manualHistory = [];
    for (let turn = 0; turn < 3; turn++) {
        before = await snapshot(); manualHistory.push([['子','差','市'][turn], false]); await result(manualHistory, turn); await pause(1200);
        after = await snapshot(); assert.equal(after.starts, 1); assert.equal(after.stops, 0); assert.equal(after.aborts, 0); assert.equal(after.opponent, before.opponent);
        assert.equal(await evaluate(`document.querySelector('#stop-listening').hidden`), false, 'Finish speaking is available while waiting for the final');
        manualHistory[turn][1] = true; await result(manualHistory, turn); after = await snapshot();
        assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player); assert.equal(after.handsfree, false); assert.equal(after.capture, true);
        assert.equal(after.diagnostics.captureState, 'on');
        assert.equal(after.diagnostics.stream.armed, false, 'A manual answer leaves the open mic disarmed until the next Speak tap');
        if (!turn) await screenshot('safari-manual-mic-on-between-answers');
        if (turn < 2) {
            await tap('#next-button'); await waitFor(`JSON.parse(localStorage.getItem(DojoGame.SAVE_VERSION)).phase==='question'`);
            assert.equal(await evaluate('__voice.getDiagnostics().stream.armed'), false);
            assert.equal((await snapshot()).diagnostics.captureState, 'on');
            await tapVoiceOption('#listen-button'); await ready(1);
        }
    }
    assert.equal((await snapshot()).starts, 1);
    pass('Speak one answer survives three delayed native finals on one capture, which stays disarmed until the next manual turn');

    await fresh(); await tapVoiceOption('#listen-button'); await ready(1); before = await snapshot(); const priorStarts = before.starts;
    const otherTarget = await send('Target.createTarget', { url: 'about:blank' }); await send('Target.activateTarget', { targetId: otherTarget.targetId });
    await waitFor('document.hidden', 'Native tab visibility becomes hidden'); await waitFor('!__voice.captureActive', 'Hidden tab closes microphone');
    await send('Target.activateTarget', { targetId: auditTarget.id }); await send('Target.closeTarget', { targetId: otherTarget.targetId });
    await waitFor('!document.hidden'); await pause(350); after = await snapshot();
    assert.equal(after.starts, priorStarts); assert.equal(after.capture, false); assert.equal(after.player, before.player); assert.deepEqual(after.save.question, before.save.question);
    pass('Leaving the actual tab closes even a manual persistent microphone and returning cannot silently restart it');

    await fresh(true, [], 'reset-terminal-manual'); await tapVoiceOption('#listen-button'); await ready(1); before = await snapshot(); assert.ok(before.opponent <= 7);
    await result([[before.save.question.prompt, true]]); await waitFor('!__voice.captureActive'); after = await snapshot();
    assert.equal(after.save.fight.status, 'won'); assert.equal(after.opponent, 0); assert.equal(after.handsfree, false); assert.ok(after.aborts > 0);
    assert.match(await evaluate(`document.querySelector('#mic-capture-status').textContent`), /off/i);
    pass('A winning manual answer closes the actual microphone immediately instead of leaving an idle capture after the bout');

    await send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 2, mobile: true });
    await fresh(); await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    await evaluate(`__native.instances[0].onerror?.({error:'not-allowed',message:'Synthetic permission refusal'})`);
    await waitFor(`!document.querySelector('#voice-recovery').hidden`);
    await openVoiceOptions();
    controls = await evaluate(`['#question-glyph','#handsfree-toggle','#listen-button','#voice-status','#reconnect-mic','#reload-fight','#mic-details-button'].map(selector=>{const element=document.querySelector(selector),rect=element.getBoundingClientRect();return {selector,x:rect.x,y:rect.y,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height};})`);
    for (const control of controls) assert.ok(control.width > 0 && control.height > 0, control.selector + ' visible');
    const recoveryAccess = await evaluate(`(() => {const card=document.querySelector('.practice-card'),button=document.querySelector('#mic-details-button');button.scrollIntoView({block:'nearest'});const r=button.getBoundingClientRect();return {bottom:r.bottom,top:r.top,scrollY,overflow:getComputedStyle(card).overflowY};})()`);
    assert.ok(recoveryAccess.top >= 0 && recoveryAccess.bottom <= 768.5); assert.equal(recoveryAccess.scrollY, 0); assert.equal(recoveryAccess.overflow, 'auto');
    for (const target of controls.filter(control => ['#reconnect-mic','#reload-fight','#mic-details-button'].includes(control.selector))) assert.ok(target.height >= 43.5 && target.width >= 43.5);
    await screenshot('safari-ipad-recovery-1024x768');
    pass('Safari recovery remains reachable inside the 1024 by 768 lesson panel with 44px actions and no page scroll');

    async function resetDialog(label) {
        await waitFor(`document.querySelector('#reset-game-dialog').open`, label + ' confirmation opens');
        const geometry = await evaluate(`(() => {const dialog=document.querySelector('#reset-game-dialog'),box=element=>{const r=element.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};return {width:innerWidth,height:innerHeight,dialog:box(dialog),focus:document.activeElement.id,buttons:['#cancel-reset-game','#confirm-reset-game'].map(selector=>({selector,...box(document.querySelector(selector))}))};})()`);
        assert.equal(geometry.focus, 'cancel-reset-game', label + ' defaults to Cancel');
        assert.ok(geometry.dialog.x >= 0 && geometry.dialog.y >= 0 && geometry.dialog.right <= geometry.width + .5 && geometry.dialog.bottom <= geometry.height + .5, label + ' fits the screen');
        for (const button of geometry.buttons) assert.ok(button.width >= 43.5 && button.height >= 43.5 && button.bottom <= geometry.height + .5, label + ' has reachable 44px actions');
    }
    async function assertFreshDojo(label) {
        const state = await snapshot();
        assert.equal(state.save.phase, 'lobby', label); assert.equal(state.save.fight, null, label); assert.equal(state.save.question, null, label);
        assert.equal(state.save.progress.belt, 0, label); assert.equal(state.save.progress.mastered, false, label);
        for (const key of ['wins','losses','totalCorrect','totalMistakes','bestStreak']) assert.equal(state.save.progress[key], 0, label + ' resets ' + key);
        for (const reward of Object.values(state.save.progress.rewards)) assert.deepEqual(reward, { unlocked: false, claimed: false, flavor: '' }, label + ' resets rewards');
        assert.equal(state.save.selectedMove, 'front-kick'); assert.equal(await evaluate(`DojoGame.availableMoves(0).filter(move=>move.kind==='special').length`), 0);
        assert.equal(state.handsfree, false); assert.equal(state.capture, false);
        assert.equal(state.save.soundEnabled, true); assert.equal(state.save.reducedMotion, true);
        assert.equal(await evaluate(`localStorage.getItem('lesson-other-sentinel')`), 'keep this lesson');
        assert.equal(await evaluate(`JSON.parse(localStorage.getItem('fiona-year1-review-weeks1-13-v1')).sentinel`), 'keep selected words');
        return state;
    }

    await fresh(true, [], 'reset-active'); await tap('#handsfree-toggle'); await ready(1); before = await snapshot();
    assert.equal(before.save.progress.wins, 2); assert.equal(before.save.progress.belt, 2); assert.equal(before.save.progress.rewards.reading.claimed, true); assert.ok(before.player < 100);
    await tap('#reset-game-button'); await resetDialog('Active-fight reset'); await pause(100);
    assert.equal((await snapshot()).capture, false);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await waitFor(`!document.querySelector('#reset-game-dialog').open`); await ready(2); after = await snapshot();
    assert.deepEqual(after.save, before.save, 'Escape keeps the exact saved question, damaged HP, earned progress, preferences and reward');
    await tap('#pause-button'); await waitFor(`document.querySelector('#pause-dialog').open`); const pausedStarts = (await snapshot()).starts;
    await tap('#pause-reset-game'); await resetDialog('Paused-fight reset'); await tap('#cancel-reset-game'); await pause(250);
    assert.equal(await evaluate(`document.querySelector('#pause-dialog').open`), true); assert.equal((await snapshot()).starts, pausedStarts);
    await tap('#resume-button'); await ready(3); after = await snapshot(); assert.deepEqual(after.save, before.save);
    pass('Reset cancellation and Escape preserve an active earned fight exactly; cancel inside Pause keeps the microphone paused');

    await evaluate('window.__beforeGameResetResult=__native.instances.at(-1).onresult;window.__beforeGameResetError=__native.instances.at(-1).onerror');
    await tap('#reset-game-button'); await resetDialog('Confirmed active reset'); await screenshot('dojo-reset-confirmation-1024x768');
    await tap('#confirm-reset-game'); await waitFor(`!document.querySelector('#reset-game-dialog').open&&!document.querySelector('#welcome-panel').hidden`); await pause(100);
    const resetState = await assertFreshDojo('Confirmed active reset');
    await evaluate(`__beforeGameResetResult?.({resultIndex:0,results:[Object.assign([{transcript:${JSON.stringify(before.save.question.prompt)},confidence:.9}],{isFinal:true})]});__beforeGameResetError?.({error:'network'})`);
    await pause(500); assert.deepEqual((await snapshot()).save, resetState.save, 'Old microphone callbacks cannot restore or damage the reset game');
    await send('Page.navigate', { url: address + '?preserve=1' }); await waitFor(`document.documentElement.dataset.dojoReady==='true'`); await pause(250);
    await assertFreshDojo('Reset survives pagehide and reload'); assert.equal((await snapshot()).starts, 0);
    pass('Confirmed reset clears only dojo progress and live state, keeps other lessons/preferences, rejects stale speech, and survives pagehide/reload with microphone off');

    await send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 2, mobile: true });
    await fresh(true, [], 'reset-lobby', false); before = await snapshot(); assert.equal(before.save.progress.wins, 2);
    await tap('#reset-game-button'); await resetDialog('Portrait lobby reset'); await screenshot('dojo-reset-confirmation-820x1180');
    await tap('#cancel-reset-game'); await waitFor(`!document.querySelector('#reset-game-dialog').open`); assert.deepEqual((await snapshot()).save, before.save);
    await tap('#reset-game-button'); await resetDialog('Confirmed portrait lobby reset'); await tap('#confirm-reset-game'); await pause(100); await assertFreshDojo('Lobby reset');
    pass('The lobby offers a reversible reset confirmation in portrait and clears earned rank/rewards only after confirmation');

    await fresh(true, [], 'reset-loss', false); await tap('#start-button'); await waitFor(`document.querySelector('#result-dialog').open`); before = await snapshot();
    assert.equal(before.save.progress.losses, 1); assert.equal(await evaluate(`document.querySelector('#result-reset-game').hidden`), false);
    await tap('#result-reset-game'); await resetDialog('Loss-result reset'); await tap('#cancel-reset-game'); await pause(100);
    assert.equal(await evaluate(`document.querySelector('#result-dialog').open`), true); assert.deepEqual((await snapshot()).save, before.save);
    await tap('#result-reset-game'); await resetDialog('Confirmed loss-result reset'); await tap('#confirm-reset-game'); await pause(100);
    await assertFreshDojo('Loss-result reset'); assert.equal(await evaluate(`document.querySelector('#result-dialog').open`), false);
    pass('A lost match also offers Reset game; Cancel retains its result and confirmation returns to a fresh white-belt lobby');

    await fresh(true, [], 'reset-writing');
    assert.equal((await snapshot()).save.question.mode, 'kana-write');
    await evaluate(`new Promise(resolve => { document.querySelector('#writing-canvas').scrollIntoView({behavior:'instant',block:'center'}); requestAnimationFrame(() => requestAnimationFrame(resolve)); })`);
    const pad = await evaluate(`(() => {const r=document.querySelector('#writing-canvas').getBoundingClientRect();return {x:r.left+r.width*.3,y:r.top+r.height*.4,step:r.width*.2};})()`);
    assert.equal(await evaluate(`document.elementFromPoint(${pad.x}, ${pad.y})?.id`), 'writing-canvas');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x, y: pad.y, id: 82, radiusX: 3, radiusY: 3, force: .7 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pad.x + pad.step, y: pad.y + pad.step, id: 82, radiusX: 3, radiusY: 3, force: .7 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    before = await snapshot(); assert.equal(before.save.writingDraft.strokes.length, 1); assert.equal(before.save.challengeSet.locked, true);
    await tap('#reset-game-button'); await resetDialog('Writing reset'); await tap('#cancel-reset-game'); await pause(100);
    assert.deepEqual((await snapshot()).save, before.save); assert.equal(await evaluate('__writing.strokes.length'), 1);
    await tap('#reset-game-button'); await resetDialog('Confirmed writing reset'); await tap('#confirm-reset-game'); await pause(100);
    await assertFreshDojo('Writing reset'); assert.equal(await evaluate('__writing.strokes.length'), 0); assert.equal(await evaluate('Boolean(__writing.reference)'), false);
    assert.equal((await snapshot()).save.writingDraft, null); assert.equal((await snapshot()).save.challengeSet, null);
    pass('Reset cancellation preserves native touch ink; confirmation clears the actual writing pad and draft without saving an old challenge');
    }

    async function verifySyllableDictation() {
    let before, after;
    // Earn white belt through the real rules before selecting yellow's complete
    // kana inventory. Script only prompt selection; no targets or hits are forged.
    for (const nasal of ['un', 'うーん']) {
        await fresh(true, ['ん','せ','こ','ら','か'], 'reset-syllables');
        await tap('#handsfree-toggle'); await ready(1);
        const syllableHistory = [];
        for (const [prompt, transcript] of [['ん', nasal], ['せ', 'せい'], ['こ', '校']]) {
            before = await snapshot();
            assert.equal(before.save.progress.belt, 1); assert.equal(before.save.progress.wins, 1);
            assert.equal(before.save.question.prompt, prompt); assert.equal(before.save.question.challengeKind, 'basic');
            syllableHistory.push([transcript, false]); await result(syllableHistory, syllableHistory.length - 1);
            const interim = await snapshot();
            assert.equal(interim.opponent, before.opponent); assert.equal(interim.player, before.player); assert.deepEqual(interim.save.question, before.save.question);
            syllableHistory.pop();
            syllableHistory.push([transcript, true]); await result(syllableHistory, syllableHistory.length - 1);
            after = await snapshot();
            assert.ok(after.opponent < before.opponent); assert.equal(after.player, before.player);
            const heard = await evaluate(`document.querySelector('#voice-transcript').textContent`);
            assert.ok(heard.includes(prompt) && heard.includes(transcript), 'Feedback identifies the intended sound and preserves ' + transcript);
            assert.equal(after.starts, 1); assert.equal(after.overlaps, 0);
            await nextQuestion(before.save.question.id);
        }
        before = await snapshot(); assert.equal(before.save.question.prompt, 'ら');
        syllableHistory.push(['火', true]); await result(syllableHistory, syllableHistory.length - 1);
        after = await snapshot();
        assert.equal(after.opponent, before.opponent); assert.equal(after.player, before.player);
        assert.deepEqual(after.save.question, before.save.question); assert.equal(after.save.phase, 'question');
        assert.equal(after.save.fight.pendingDamage, before.save.fight.pendingDamage);
        assert.match(await evaluate(`document.querySelector('#voice-transcript').textContent`), /火/);
        assert.match(after.status, /try that card again/i);
        await waitFor(`__voice.getDiagnostics().stream?.armed===true`, 'Ambiguous dictation re-arms the same assigned question');
        syllableHistory.push(['ら', true]); await result(syllableHistory, syllableHistory.length - 1);
        await nextQuestion(before.save.question.id); before = await snapshot(); assert.equal(before.save.question.prompt, 'か');
        syllableHistory.push([['意味不明', 'し'], true]); await result(syllableHistory, syllableHistory.length - 1);
        after = await snapshot();
        assert.equal(after.player, before.player); assert.equal(after.opponent, before.opponent);
        assert.ok(after.save.fight.pendingDamage > 0); assert.equal(after.save.phase, 'answered');
        const wrongHeard = await evaluate(`document.querySelector('#voice-transcript').textContent`);
        assert.match(wrongHeard, /し/); assert.equal(wrongHeard.includes('意味不明'), false);
        assert.equal(after.starts, 1); assert.equal(after.overlaps, 0);
        pass('Yellow-belt Safari stream accepts ん as ' + nasal + ', held せい and 校, retries ambiguous 火 without damage, and shows the known wrong alternative');
    }

    await fresh(true, ['し', 'こ']);
    await tap('#handsfree-toggle'); await ready(1);
    before = await snapshot();
    const phrase = [['答えは', true]];
    await result(phrase);
    after = await snapshot();
    assert.deepEqual(after.save, before.save);
    assert.equal(after.diagnostics.stream.armed, true, 'A finalized prefix still belongs to this card');
    phrase.push(['詩です。', true]);
    await result(phrase, 1);
    after = await snapshot();
    assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
    assert.ok(after.opponent < before.opponent);
    assert.equal(after.player, before.player);
    await nextQuestion(before.save.question.id);
    before = await snapshot();
    assert.equal(before.save.question.prompt, 'こ');
    phrase.push(['答えは蚊です。', true]);
    await result(phrase, 2);
    after = await snapshot();
    assert.equal(after.save.fight.journal.length, before.save.fight.journal.length + 1);
    assert.ok(after.save.fight.pendingDamage > 0, 'A clear wrong sound inside the phrase still counts as a mistake');
    assert.equal(after.opponent, before.opponent);
    assert.equal(after.starts, 1);
    assert.equal(after.overlaps, 0);
    pass('A Japanese answer phrase split across two native finals scores once, and a wrong sound in the same phrase still queues a block');
    }

    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Win32' });
    await fresh(false); await evaluate('__native.finalizeOnStop=true'); await tap('#handsfree-toggle'); await ready(1); let before = await snapshot();
    assert.equal(await evaluate('__native.instances[0].continuous'), false);
    await result([[before.save.question.prompt, false]]); await ready(2); let after = await snapshot();
    assert.equal(after.handsfree, true); assert.equal(after.player, before.player); assert.ok(after.opponent < before.opponent); assert.equal(after.overlaps, 0);
    pass('Desktop Chrome retains its fast one-shot endpoint and automatic next microphone after the final');
    }

    if (diagnosticsOnly && !diagnosticsReviewOnly) {
        // The native speech service and Share sheet remain synthetic; every
        // export action is initiated by a real CDP touch, not element.click().
        const privateBase = 'https://fionas-dojo-mic-reports.bumnumber1.chatgpt.site/import';
        const navigations = [], statuses=[], previousHandler = socket.onmessage;
        socket.onmessage = event => { const message=JSON.parse(event.data);if(message.method==='Fetch.requestPaused')navigations.push(message.params);if(message.method==='Runtime.bindingCalled'&&message.params.name==='__auditReportStatus')statuses.push(message.params.payload);previousHandler(event); };
        await send('Fetch.enable', { patterns: [{ urlPattern: privateBase + '*', requestStage: 'Request' }] });
        const downloads = path.join(output, 'downloads'); fs.mkdirSync(downloads, { recursive: true });
        await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
        await fresh(true, ['こ','さ','し']);
        await evaluate(`localStorage.setItem('other-lesson-diagnostic-sentinel','keep this unrelated lesson');
            window.__clipboardCalls=0;window.__shares=[];window.__abortShare=false;
            Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{__clipboardCalls++;throw new DOMException('Synthetic denied clipboard','NotAllowedError');}}});
            Object.defineProperty(navigator,'canShare',{configurable:true,value:data=>Boolean(data.files?.length===1&&data.files[0] instanceof File)});
            Object.defineProperty(navigator,'share',{configurable:true,value:data=>{const call={active:navigator.userActivation.isActive,keys:Object.keys(data),name:data.files?.[0]?.name,type:data.files?.[0]?.type};__shares.push(call);return data.files[0].text().then(text=>{call.text=text;if(__abortShare)throw new DOMException('User cancelled the share sheet','AbortError');});}});`);
        await tap('#handsfree-toggle'); await ready(1);
        let previous = await snapshot();
        await result([['子', true]]); await nextQuestion(previous.save.question.id); previous = await snapshot();
        await result([['子', true], ['差', true]], 1); await nextQuestion(previous.save.question.id);
        const healthy = await snapshot();
        await evaluate(`__native.instances[0].onerror({error:'network',message:'PRIVATE_VENDOR_MESSAGE_MUST_NOT_SURVIVE'})`);
        await waitFor(`!document.querySelector('#voice-recovery').hidden&&DojoMicDiagnostics.getSavedReport()?.snapshot.errorCode==='network'`, 'The native fault is saved before cleanup');
        const failed = await snapshot(), fault = await evaluate('DojoMicDiagnostics.getSavedReport()');
        assert.equal(failed.player, healthy.player); assert.equal(failed.opponent, healthy.opponent);
        assert.deepEqual(failed.save, healthy.save, 'Service failure does not consume the assigned question or health');
        assert.equal(fault.reason, 'error'); assert.equal(fault.snapshot.errorCode, 'network'); assert.equal(fault.build, currentBuild);
        await send('Emulation.setDeviceMetricsOverride', {width:1024,height:768,deviceScaleFactor:2,mobile:true});
        await tapVoiceOption('#mic-details-button'); await waitFor(`document.querySelector('#mic-details-dialog').open`);
        const initialLayout=await evaluate(`(()=>{const button=document.querySelector('#send-mic-report'),r=button.getBoundingClientRect(),dialog=document.querySelector('#mic-details-dialog');return {x:r.x,y:r.y,bottom:r.bottom,height:r.height,viewportHeight:innerHeight,visible:r.top>=0&&r.bottom<=innerHeight,dialogScrollTop:dialog.scrollTop,dialogHeight:dialog.clientHeight,dialogScrollHeight:dialog.scrollHeight};})()`);
        await screenshot('safari-mic-report-initial-landscape');
        assert.deepEqual((await snapshot()).save, failed.save);
        const shown = JSON.parse(await evaluate(`document.querySelector('#mic-diagnostics').value`));
        assert.equal(shown.reportId, fault.reportId);
        assert.equal(JSON.stringify(shown).includes('PRIVATE_VENDOR_MESSAGE_MUST_NOT_SURVIVE'), false);
        for (const field of ['transcript','answer','target','audio','nativeMessage']) assert.equal(Object.hasOwn(shown, field), false);
        assert.match(await evaluate(`document.querySelector('#mic-report-retained').textContent`), /retained.*reload/);
        await tap('#copy-mic-details');
        await waitFor(`document.querySelector('#mic-copy-status').textContent.includes('Details selected')`);
        assert.equal(await evaluate('__clipboardCalls'), 1);
        pass('A genuine native-error callback freezes a private metadata report before cleanup; denied clipboard access preserves the fight and leaves independent exports available');

        await tap('#share-mic-report'); await waitFor(`__shares.length===1&&Boolean(__shares[0].text)`);
        await waitFor(`document.querySelector('#mic-copy-status').textContent.includes('Share sheet completed')`);
        const shared = await evaluate('__shares[0]');
        assert.equal(shared.active, true, 'Share is called during the touch gesture, before asynchronous preparation consumes activation');
        assert.equal(shared.type, 'text/plain'); assert.match(shared.name, /^fionas-dojo-mic-[a-f0-9-]+\.txt$/);
        const sharedReport = JSON.parse(shared.text); assert.equal(sharedReport.reportId, fault.reportId); assert.equal(sharedReport.snapshot.errorCode, 'network');
        assert.equal(await evaluate('__clipboardCalls'), 1); assert.equal(fs.readdirSync(downloads).length, 0);
        pass('A real touch calls native Share with a prebuilt plain-text File while user activation is live and never requires the clipboard');

        await evaluate('__abortShare=true'); await tap('#share-mic-report');
        await waitFor(`document.querySelector('#mic-copy-status').textContent.includes('Sharing cancelled')`);
        assert.equal(await evaluate('DojoMicDiagnostics.getSavedReport().reportId'), fault.reportId);
        assert.equal(fs.readdirSync(downloads).length, 0, 'Share cancellation must not trigger a surprise download');
        assert.doesNotMatch(await evaluate(`document.querySelector('#mic-copy-status').textContent`), /completed|uploaded|sent successfully/i);
        pass('Cancelling Share reports cancellation, retains the saved fault, and neither claims delivery nor downloads a file');

        await tap('#download-mic-report');
        let downloaded;
        for (let index = 0; index < 100; index++) { downloaded = fs.readdirSync(downloads).find(file => file.endsWith('.txt')); if (downloaded) break; await pause(50); }
        assert.ok(downloaded, 'A separate real touch downloads the report');
        const downloadPath = path.join(downloads, downloaded), downloadedText = fs.readFileSync(downloadPath, 'utf8');
        assert.ok(downloadedText.length > 100); assert.equal(JSON.parse(downloadedText).reportId, fault.reportId);
        assert.deepEqual(JSON.parse(downloadedText), sharedReport);
        assert.match(await evaluate(`document.querySelector('#mic-copy-status').textContent`), /file prepared/i);
        pass('Download file writes a nonempty valid report independently of rejected clipboard and cancelled Share');

        const exportControls = [];
        for (const viewport of [{width:1024,height:768},{width:744,height:1133}]) {
            await send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 2, mobile: true });
            for (const selector of ['#send-mic-report','#download-mic-report','#share-mic-report','#copy-mic-details']) {
                await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest'})`);
                const rect = await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight};})()`);
                assert.ok(rect.width >= 43.5 && rect.height >= 43.5, selector + ' has a usable touch target');
                assert.ok(rect.x >= -1 && rect.y >= -1 && rect.right <= rect.viewportWidth + 1 && rect.bottom <= rect.viewportHeight + 1, selector + ' is reachable within the dialog');
                exportControls.push({ viewport, selector, ...rect });
            }
        }
        await screenshot('safari-mic-report-portrait');
        pass('All independent report controls remain reachable with 44-pixel touch targets in landscape and portrait tablet layouts');

        // Navigation reload is deliberate; the native stream is already off.
        const beforeReload = (await snapshot()).save;
        await send('Page.navigate', { url: address + '?preserve=1' });
        await waitFor(`document.documentElement.dataset.dojoReady==='true'`);
        await tap('#mic-report-button'); await waitFor(`document.querySelector('#mic-details-dialog').open`);
        const retained = JSON.parse(await evaluate(`document.querySelector('#mic-diagnostics').value`));
        assert.equal(retained.reportId, fault.reportId); assert.equal(retained.snapshot.errorCode, 'network');
        const learnerState = value => {const copy=structuredClone(value);if(copy.fight)delete copy.fight.id;delete copy.phase;copy.soundEnabled=Boolean(copy.soundEnabled);return copy;};
        assert.deepEqual(learnerState((await snapshot()).save), learnerState(beforeReload));
        assert.equal(await evaluate(`localStorage.getItem('other-lesson-diagnostic-sentinel')`), 'keep this unrelated lesson');
        assert.equal((await snapshot()).starts, 0); assert.equal((await snapshot()).capture, false);
        pass('Reload and opening the lobby Mic report retain the original native fault, saved fight, and unrelated lessons without silently reopening the microphone');

        assert.equal(navigations.length, 0, 'Viewing or exporting a report must not contact the inbox');
        const frame = (await send('Page.getFrameTree')).frameTree.frame.id;
        await send('Runtime.addBinding',{name:'__auditReportStatus'});
        await evaluate(`new MutationObserver(()=>__auditReportStatus(document.querySelector('#mic-copy-status').textContent)).observe(document.querySelector('#mic-copy-status'),{childList:true,subtree:true,characterData:true})`);
        await tap('#send-mic-report');
        for (let index=0;index<100&&!navigations.length;index++)await pause(50);
        assert.equal(navigations.length, 1, 'Only the explicit Send touch initiates a private navigation');
        const navigation=navigations[0], destination=new URL(navigation.request.url);
        assert.equal(destination.origin+destination.pathname, privateBase); assert.equal(navigation.resourceType, 'Document'); assert.equal(navigation.frameId, frame);
        assert.equal(navigation.request.method, 'GET'); assert.equal(destination.username, ''); assert.equal(destination.password, '');
        const transmitted=destination.searchParams.get('report'); assert.equal(JSON.parse(transmitted).reportId, fault.reportId);
        assert.ok(encodeURIComponent(transmitted).length<=6000); assert.ok(destination.href.length<12000);
        assert.equal(destination.href.includes('PRIVATE_VENDOR_MESSAGE_MUST_NOT_SURVIVE'), false);
        // Fail at request interception: not one byte reaches the real private inbox.
        await send('Fetch.failRequest', { requestId:navigation.requestId, errorReason:'Aborted' });
        await send('Fetch.disable'); socket.onmessage=previousHandler;
        const status=statuses.find(value=>value.includes('Opening the private report page'))||'';
        assert.match(status,/Opening the private report page/); assert.doesNotMatch(status,/uploaded|delivered|sent successfully/i);
        diagnosticsEvidence={faultReportId:fault.reportId,faultCode:fault.snapshot.errorCode,clipboardRejected:true,sharedFile:{...shared,text:undefined},shareCancelled:true,download:{path:downloadPath,bytes:Buffer.byteLength(downloadedText),reportId:JSON.parse(downloadedText).reportId},initialLayout,exportControls,reloadPreserved:true,reloadReturnsToLobby:true,send:{origin:destination.origin,path:destination.pathname,resourceType:navigation.resourceType,method:navigation.request.method,payloadEncodedLength:encodeURIComponent(transmitted).length,urlLength:destination.href.length,topLevel:true,interceptedBeforeNetwork:true,status}};
        pass('Only Send report navigates the top-level window to the configured private review page with a bounded metadata query; interception prevents actual transmission and the game claims no upload receipt');
    }

    if (diagnosticsReviewOnly) {
        const privateBase='https://fionas-dojo-mic-reports.bumnumber1.chatgpt.site/import',navigations=[],statuses=[],priorHandler=socket.onmessage;
        socket.onmessage=event=>{const message=JSON.parse(event.data);if(message.method==='Fetch.requestPaused')navigations.push(message.params);if(message.method==='Runtime.bindingCalled'&&message.params.name==='__auditReportStatus')statuses.push(message.params.payload);priorHandler(event);};
        await send('Fetch.enable',{patterns:[{urlPattern:privateBase+'*',requestStage:'Request'}]});
        await send('Emulation.setDeviceMetricsOverride',{width:1024,height:768,deviceScaleFactor:2,mobile:true});
        await fresh(true,[],'',false);
        await evaluate(`DojoMicDiagnostics.record('live-error',{code:'network'});DojoMicDiagnostics.capture({...__voice.getDiagnostics(),stage:'error',stream:{lastErrorCode:'network'}},{reason:'error',mode:'manual',phase:'lobby'})`);
        const report=await evaluate('DojoMicDiagnostics.getSavedReport()');
        await tap('#mic-report-button');await waitFor(`document.querySelector('#mic-details-dialog').open`);
        const layouts=[];
        for(const viewport of [{width:1024,height:768},{width:744,height:1133}]){
            await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:2,mobile:true});
            await evaluate(`document.querySelector('#mic-details-dialog').scrollTop=0;document.querySelector('#mic-details-dialog .dialog-close').focus({preventScroll:true})`);
            await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
            const geometry=await evaluate(`['#send-mic-report','#download-mic-report','#share-mic-report'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {selector,x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,viewportWidth:innerWidth,viewportHeight:innerHeight,scrollTop:document.querySelector('#mic-details-dialog').scrollTop};})`);
            for(const r of geometry){assert.ok(r.width>=43.5&&r.height>=43.5,r.selector+' has a 44px target');assert.ok(r.x>=-1&&r.y>=-1&&r.right<=r.viewportWidth+1&&r.bottom<=r.viewportHeight+1,r.selector+' is visible without scrolling on '+viewport.width+'x'+viewport.height);assert.equal(r.scrollTop,0);}
            layouts.push({viewport,controls:geometry});await screenshot('safari-mic-report-initial-'+viewport.width+'x'+viewport.height);
        }
        pass('Send report, Download file, and Share report are visible immediately without scrolling and have 44-pixel targets at 1024×768 and 744×1133');
        assert.equal(navigations.length,0,'No report is sent merely by opening the dialog');
        await send('Runtime.addBinding',{name:'__auditReportStatus'});
        await evaluate(`new MutationObserver(()=>__auditReportStatus(document.querySelector('#mic-copy-status').textContent)).observe(document.querySelector('#mic-copy-status'),{childList:true,subtree:true,characterData:true})`);
        const frame=(await send('Page.getFrameTree')).frameTree.frame.id;
        await tap('#send-mic-report');for(let index=0;index<100&&!navigations.length;index++)await pause(50);
        assert.equal(navigations.length,1);const navigation=navigations[0],destination=new URL(navigation.request.url),transport=destination.searchParams.get('report');
        assert.equal(destination.origin+destination.pathname,privateBase);assert.equal(navigation.resourceType,'Document');assert.equal(navigation.frameId,frame);assert.equal(navigation.request.method,'GET');
        assert.equal(JSON.parse(transport).reportId,report.reportId);assert.ok(encodeURIComponent(transport).length<=6000);assert.ok(destination.href.length<12000);
        await send('Fetch.failRequest',{requestId:navigation.requestId,errorReason:'Aborted'});await send('Fetch.disable');socket.onmessage=priorHandler;
        const status=statuses.find(value=>value.includes('Opening the private report page'))||'';
        assert.match(status,/Opening the private report page/);assert.doesNotMatch(status,/uploaded|delivered|sent successfully/i);
        diagnosticsEvidence={reviewOnly:true,layouts,reportId:report.reportId,reportFixture:'Synthetic metadata seed only; native-error freeze, persistence, Share, and download are covered separately.',send:{origin:destination.origin,path:destination.pathname,method:navigation.request.method,resourceType:navigation.resourceType,topLevel:true,payloadEncodedLength:encodeURIComponent(transport).length,urlLength:destination.href.length,interceptedBeforeNetwork:true,status}};
        pass('An explicit touch opens the private review URL as a bounded top-level GET and updates truthful status; interception prevents any report transmission');
    }

    // This continuation can run alone with DOJO_CACHE_ONLY=1. It verifies cached
    // runtime bytes and save restoration, not speech recognition while offline.
    if (!diagnosticsOnly && !syllablesOnly && !micOnly) {
    const workerSource = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const expectedCache = /const CACHE = '([^']+)'/.exec(workerSource)[1];
    const expectedAssets = JSON.parse(/const ASSETS = (\[[^\n]+\]);/.exec(workerSource)[1]);
    const expectedRuntimeHashes = Object.fromEntries(runtimeFiles.map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex')]));
    const responses = [];
    const originalMessageHandler = socket.onmessage;
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.method === 'Network.responseReceived') responses.push({ url: message.params.response.url, status: message.params.response.status, fromServiceWorker: Boolean(message.params.response.fromServiceWorker) });
        originalMessageHandler(event);
    };
    await send('Network.enable');
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', platform: 'MacIntel' });
    await fresh(true, ['こ']); await tapVoiceOption('#listen-button'); await ready(1);
    await result([['子', true]]); await tap('#stop-microphone'); await waitFor('!__voice.captureActive');
    await tap('#pause-button'); await waitFor(`document.querySelector('#pause-dialog').open`); await tap('#leave-button');
    await send('Page.navigate', { url: address + '?preserve=1' }); await waitFor(`document.documentElement.dataset.dojoReady==='true'`);
    await evaluate('navigator.serviceWorker.ready');
    await waitFor(`Boolean(navigator.serviceWorker.controller)`, 'The generated worker controls this page');
    await waitFor(`(async()=>{if(!await caches.has(${JSON.stringify(expectedCache)}))return false;const cache=await caches.open(${JSON.stringify(expectedCache)});return (await cache.keys()).length>=${expectedAssets.length};})()`, 'Every generated course asset is precached');
    const onlineSave = (await snapshot()).save;
    assert.ok(onlineSave.fight && onlineSave.fight.journal.length === 1 && onlineSave.fight.opponentHp < onlineSave.fight.opponentMaxHp, 'Offline restoration uses a real nonempty fight, not a blank save');
    const cached = await evaluate(`(async()=>{const cache=await caches.open(${JSON.stringify(expectedCache)}),missing=[];for(const asset of ${JSON.stringify(expectedAssets)})if(!await cache.match(new URL(asset,location.href).href))missing.push(asset);return {name:${JSON.stringify(expectedCache)},expected:${expectedAssets.length},keys:(await cache.keys()).length,missing,worker:navigator.serviceWorker.controller.scriptURL};})()`);
    assert.ok(expectedAssets.includes('custom-practice.html')); assert.deepEqual(cached.missing, []);
    const offlineMarker = 'offline-' + Date.now();
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__offlineCacheMarker=' + JSON.stringify(offlineMarker) });
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    const responseOffset = responses.length;
    await send('Page.reload', { ignoreCache: false });
    await waitFor(`window.__offlineCacheMarker===${JSON.stringify(offlineMarker)}&&document.documentElement.dataset.dojoReady==='true'`, 'Offline reload boots the current dojo runtime');
    const offlineSave = (await snapshot()).save;
    const learnerState = value => { const copy = structuredClone(value); if (copy.fight) delete copy.fight.id; return copy; };
    assert.deepEqual(learnerState(offlineSave), learnerState(onlineSave), 'Offline pagehide/reload preserves the fight journal, health, question, answer lock, preferences, and progress');
    const offlineRuntime = await evaluate(`(async()=>{const urls=[...document.querySelectorAll('script[src],link[rel="stylesheet"]')].map(element=>element.src||element.href).filter(url=>${JSON.stringify(runtimeFiles)}.includes(new URL(url).pathname.split('/').pop()));
        const files={};for(const url of urls){const response=await fetch(url);if(!response.ok)throw Error('Uncached dojo asset '+url);const source=(await response.text()).replace(/\\r\\n/g,'\\n');const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));files[new URL(url).pathname.split('/').pop()]=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
        return {urls,files,build:__voice.getDiagnostics().build,micUI:Boolean(document.querySelector('#mic-session-controls')&&document.querySelector('#mic-capture-status')&&document.querySelector('#stop-microphone')),capture:__voice.captureActive,starts:__native.starts};})()`);
    assert.equal(offlineRuntime.urls.length, 8);
    for (const url of offlineRuntime.urls) {
        const asset = new URL(url);
        assert.equal(asset.searchParams.get('v'), 'practice-20261203-2');
    }
    assert.deepEqual(offlineRuntime.files, expectedRuntimeHashes, 'All eight offline query URLs return current source bytes');
    assert.equal(offlineRuntime.build, currentBuild); assert.equal(offlineRuntime.micUI, true); assert.equal(offlineRuntime.capture, false); assert.equal(offlineRuntime.starts, 0);
    const offlineResponses = responses.slice(responseOffset).filter(response => runtimeFiles.includes(new URL(response.url).pathname.split('/').pop()));
    for (const file of runtimeFiles) assert.ok(offlineResponses.some(response => new URL(response.url).pathname.endsWith('/' + file) && response.status === 200 && response.fromServiceWorker), file + ' is served by the worker while HTTP cache and network are unavailable');
    assert.equal(responses.some(response => response.status === 404 && /taekwondo/.test(response.url)), false);
    // Cache verification uses the existing button listener directly; native
    // touch behavior is covered by the separate 23 UI checks above.
    await evaluate(`document.querySelector('#start-button').click()`); await waitFor(`!document.querySelector('#challenge-panel').hidden`);
    assert.equal((await snapshot()).capture, false); assert.equal((await snapshot()).starts, 0);
    await screenshot('safari-current-runtime-offline');
    cacheEvidence = { ...cached, offlineRuntime, offlineResponses, savePreserved: true, regeneratedInternalFightId: offlineSave.fight.id !== onlineSave.fight.id, httpCacheDisabled: true, networkOffline: true,
        scope: 'Current cached game runtime and saved fight restoration only. Live browser speech service and microphone availability offline are not tested.' };
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await send('Network.setCacheDisabled', { cacheDisabled: false });
    pass('All generated assets are cached; offline reload serves the current revision through the worker and preserves the saved fight without activating a microphone');
    }
    assert.equal(exceptions.length, 0);
    const sources = Object.fromEntries([...runtimeFiles, 'taekwondo.html', 'sw.js', 'generate_sw.js'].map(file => [file, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex')]));
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ passed: true, cacheOnly, diagnosticsOnly, diagnosticsReviewOnly, syllablesOnly, micOnly, checks, exceptions, controls, cacheEvidence, diagnosticsEvidence, scope: micOnly ? 'Synthetic iPhone Safari lifecycle in isolated Chromium. Uses real CDP touches and tab switching with a simulated speech service.' : syllablesOnly ? 'Focused synthetic Safari cumulative final/interim dictation in an earned yellow-belt fight plus the Chrome one-shot endpoint, using real CDP touch controls in isolated Chromium. Covers nasal/held kana/kanji, ambiguity retries, and alternative feedback. Excludes handwriting, WebGL, general reset/report/cache checks, physical Safari, live microphones, and vendor speech accuracy.' : 'Synthetic Safari native audio/lifecycle and cumulative results in isolated Chromium; real CDP touch input. Share is a native-API contract stub; Save verifies a Chromium download; Send is intercepted before any network transmission. Offline runtime caching is separate from live speech-service availability. No physical WebKit or real microphone claim.', sources }, null, 2));
    console.log('\n' + checks.length + ' focused Safari controller checks passed. Evidence: ' + output);
})().catch(async error => {
    console.error(error.stack || error);
    let state=null;
    if(evaluate)try{state=await Promise.race([evaluate(`({body:document.body.innerText,diagnostics:window.__voice?.getDiagnostics(),native:window.__native&&{starts:__native.starts,stops:__native.stops,aborts:__native.aborts,overlaps:__native.overlaps}})`),pause(2000).then(()=>null)]);}catch(_){}
    try { fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ error: String(error.stack || error), checks, exceptions, failedRequests: requests.filter(request => request.status >= 400), state }, null, 2)); } catch (_) {}
    process.exitCode = 1;
}).finally(async () => {
    if (socket) socket.close(); if (browser && browser.exitCode === null) browser.kill();
    await new Promise(resolve => server.close(resolve));
});
