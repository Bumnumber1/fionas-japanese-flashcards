"""Play the checked-out dojo using native iPad taps in an ordinary Mobile Safari tab."""
import functools
import json
import os
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import subprocess
import threading
import time
from urllib.parse import urlsplit

from ipad_audio import NativeAudio, _nodes


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "artifacts/ipad-safari"
UDID = os.environ["IPAD_UDID"]
TOKEN = secrets.token_hex(16)
REPORT = {"test": "ordinary Mobile Safari, native recognition, loopback origin", "taps": [],
          "captureEvents": [], "nativeAnswers": [], "completed": False}
latest = {}
meter_events = []

# Only the first match-click RNG is seeded to select a canonical white-belt card.
# Native speech is observed without changing results, recognition settings or grading.
OBSERVER = r"""
<script>
(() => {
  const ids = ['start-button','handsfree-toggle','pause-button','resume-button','voice-options','stop-listening'];
  let serial = 0, lastTap = null, lastTouch = null;
  const errors = [];
  let seeded=false, previousRandom;
  function endSeed() { if(previousRandom){Math.random=previousRandom; previousRandom=undefined;} }
  document.addEventListener('click', event=>{
    if (!seeded && event.isTrusted && event.target.closest?.('#start-button')) {
      seeded=true; previousRandom=Math.random; Math.random=()=>.4; setTimeout(endSeed,0);
    }
  },true);
  window.addEventListener('click',endSeed);
  const nativeProto=(window.SpeechRecognition||window.webkitSpeechRecognition)?.prototype;
  if (nativeProto) {
    const nativeStart=nativeProto.start, observed=new WeakSet();
    nativeProto.start=function(...args) {
      if (!observed.has(this)) {
        observed.add(this);
        this.addEventListener('result',event=>{
          const changed=[];
          for(let i=event.resultIndex;i<event.results.length && changed.length<4;i++) {
            const result=event.results[i];
            changed.push({index:i,final:result.isFinal,alternatives:Array.from(result).slice(0,10)
              .map(a=>String(a.transcript).slice(0,120))});
          }
          const save=JSON.parse(localStorage.getItem(window.DojoGame?.SAVE_VERSION)||'null');
          const record={ms:Math.round(performance.now()),card:save?.question?.id,trusted:event.isTrusted,changed};
          fetch('/__fixture_results/__TOKEN__',{method:'POST',body:JSON.stringify(record)}).catch(()=>{});
        });
      }
      return Reflect.apply(nativeStart,this,args);
    };
  }
  window.addEventListener('error', e => { if (errors.length<8) errors.push([e.message,e.error?.stack?.slice(0,600)]); });
  function observeInput(event) {
    if (!event.isTrusted) return;
    const pointer = event.changedTouches?.[0] || event;
    const previous = event.type === 'click' ? lastTap : lastTouch;
    const evidence = {number:(previous?.number || 0)+1,type:event.type,
      id:event.target.closest?.('summary')?.parentElement.id || event.target.closest?.('button')?.id || '',x:pointer.clientX,y:pointer.clientY};
    if(event.type === 'click') lastTap=evidence; else lastTouch=evidence;
  }
  for(const type of ['touchstart','pointerdown','click'])
    document.addEventListener(type, observeInput, {capture:true,passive:true});
  function tick() {
    const el = id => document.getElementById(id);
    const viewport = window.visualViewport;
    const controls = {};
    for (const id of ids) {
      const button = id==='voice-options' ? el(id)?.querySelector('summary') : el(id);
      if (!button || button.disabled || !button.getClientRects().length) continue;
      const r = button.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
      if (document.elementFromPoint(x,y)?.closest('button,summary') === button)
        controls[id] = {x,y,label:button.textContent.trim()};
    }
    let saved, diagnostics;
    try { saved = JSON.parse(localStorage.getItem(window.DojoGame?.SAVE_VERSION)); } catch (_) {}
    try { diagnostics = JSON.parse(localStorage.getItem(window.DojoMicDiagnostics?.STORAGE_KEY)); } catch (_) {}
    const nativeEvents=(diagnostics?.events||[]).filter(e=>e.stage.startsWith('live-')).slice(-60)
      .map(e=>({ms:e.ms,stage:e.stage,...(e.code?{code:e.code}:{})}));
    const chrome = Math.max(0,screen.height-(viewport?.height||innerHeight));
    let neutral = null;
    // An initial native touch on this corridor cannot hit a link or form control
    // anywhere between the fully expanded and collapsed Safari toolbar positions.
    for (let y = chrome+28; !neutral && y < innerHeight-chrome-28; y += 24) {
      for (const x of [innerWidth*.50,innerWidth*.30,innerWidth*.70]) {
        let safe = true;
        for (let dy = -chrome-12; dy <= 12; dy += 3) {
          const node = document.elementFromPoint(x,y+dy);
          if (!node?.closest('main, dialog[open]') ||
              node.closest('button,a,input,select,textarea,summary,[role=button],#writing-canvas')) {
            safe = false; break;
          }
        }
        if (safe) {neutral={x,y};break;}
      }
    }
    const state = {serial:++serial,ready:document.documentElement.dataset.dojoReady==='true',
      ua:navigator.userAgent,touchPoints:navigator.maxTouchPoints,provider:typeof(window.SpeechRecognition||window.webkitSpeechRecognition),
      secure:isSecureContext,controls,neutral,lastTap,lastTouch,scale:viewport?.scale||1,
      screenWidth:screen.width,screenHeight:screen.height,viewportHeight:viewport?.height||innerHeight,
      pause:el('pause-dialog')?.open,options:el('voice-options')?.open,cue:el('voice-status')?.textContent,
      fixtureFeedback:el('voice-transcript')?.hidden?'':el('voice-transcript')?.textContent.slice(0,160),
      mic:el('mic-session-controls')?.dataset.captureState,on:el('handsfree-toggle')?.getAttribute('aria-pressed')==='true',
      fault:diagnostics?.errorCode||window.DojoMicDiagnostics?.getSavedReport()?.snapshot?.errorCode||'',
      buildLabel:el('mic-build')?.textContent,build:diagnostics?.build,nativeEvents,timeMs:Math.round(performance.now()),
      errors,phase:saved?.phase,card:saved?.question?.id,kana:saved?.question?.prompt,
      turns:saved?.fight?.journal?.length,lastCorrect:saved?.fight?.journal?.at(-1)?.correct,
      hp:saved?.fight?.playerHp,opponent:saved?.fight?.opponentHp};
    fetch('/__observe/__TOKEN__',{method:'POST',body:JSON.stringify(state)}).catch(()=>{});
  }
  setInterval(tick,400);
})()
</script>"""


class ObserverServer(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if urlsplit(self.path).path != "/taekwondo.html":
            return super().do_GET()
        html = (ROOT / "taekwondo.html").read_text(encoding="utf-8")
        body = html.replace("</body>", OBSERVER.replace("__TOKEN__", TOKEN) + "</body>").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        global latest
        n = int(self.headers.get("Content-Length") or 0)
        if self.path == "/__fixture_results/" + TOKEN and 0 < n < 26000:
            event=json.loads(self.rfile.read(n))
            answer=next((a for a in reversed(REPORT["nativeAnswers"]) if a["card"]==event.get("card") and
                         a["startMs"]<=event.get("ms",0)),None)
            if answer:
                answer.setdefault("nativeResults",[]).append(event)
                if any(result.get("final") for result in event.get("changed",[])):
                    print("Native "+answer["style"]+" fixture final: "+json.dumps(event,ensure_ascii=False),flush=True)
            else:
                REPORT.setdefault("unassignedFixtureResults",[]).append(event)
            self.send_response(204)
            self.end_headers()
            return
        if self.path == "/__meter/" + TOKEN and 0 < n < 512:
            meter_events.append((time.monotonic(), json.loads(self.rfile.read(n))))
            self.send_response(204)
            self.end_headers()
            return
        if self.path != "/__observe/" + TOKEN or not 0 < n < 15000:
            self.send_error(404)
            return
        state = json.loads(self.rfile.read(n))
        if state["serial"] > latest.get("serial", 0):
            latest = state
            if state.get("errors"):
                REPORT["pageErrors"] = state["errors"]
            feedback=state.get("fixtureFeedback")
            lines=REPORT.setdefault("displayedFixtureSpeech",[])
            if feedback and (not lines or feedback!=lines[-1]["text"]):
                lines.append({"ms":state.get("timeMs"), "text":feedback})
            evidence = REPORT.setdefault("nativeEvents", [])
            for event in state.get("nativeEvents", []):
                if event not in evidence:
                    evidence.append(event)
            summary = {k:state.get(k) for k in ("mic","cue","fault","on","turns")}
            events = REPORT["captureEvents"]
            if not events or any(events[-1].get(k) != v for k,v in summary.items()):
                events.append({**summary, "timeMs": state.get("timeMs")})
        self.send_response(204)
        self.end_headers()


def save(message):
    OUTPUT.mkdir(exist_ok=True, parents=True)
    (OUTPUT / "normal-tab.json").write_text(json.dumps(REPORT, indent=2, ensure_ascii=False), encoding="utf-8")
    print(message, flush=True)


def wait_for(predicate, label, timeout=20):
    end = time.monotonic()+timeout
    while time.monotonic() < end:
        s = latest
        if s and predicate(s):
            return s
        time.sleep(.15)
    raise RuntimeError("No observation of " + label)


class Touch:
    def __init__(self, audio):
        self.audio = audio
        self.offset = None
        self.viewport_height = None

    def send(self, x, y, kind, expected_id=None):
        previous = (latest.get(kind) or {}).get("number", 0)
        item = {"point":[round(x),round(y)],"await":kind}
        REPORT.setdefault("nativeInput",[]).append(item)
        proc = subprocess.Popen(["idb","ui","tap",str(round(x)),str(round(y))],
                                env=self.audio.env, stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,text=True)
        try:
            def received(state):
                if proc.poll() not in (None,0):
                    raise RuntimeError("idb tap exited " + str(proc.returncode) + ": " + proc.stderr.read()[-500:])
                event = state.get(kind) or {}
                if event.get("number", 0) <= previous:
                    return False
                # Mobile Safari may deliver the delayed click from a neutral
                # calibration touch after this button tap has been issued.
                return expected_id is None or event.get("id") == expected_id
            event = wait_for(received, "trusted "+(expected_id or kind), 35)[kind]
            item["received"] = event
            self.offset = (x-event["x"], y-event["y"])
            self.viewport_height = latest["viewportHeight"]
            return event
        finally:
            try:
                _, stderr=proc.communicate(timeout=2)
            except subprocess.TimeoutExpired:
                proc.kill()
                _, stderr=proc.communicate()
            item.update(exit=proc.returncode,stderr=stderr[-500:],lastTouch=latest.get("lastTouch"))

    def ax_point(self, control, label):
        status = {"requested":control}
        REPORT.setdefault("accessibility",[]).append(status)
        try:
            tree = json.loads(self.audio.run(["idb","ui","describe-all","--nested"],40))
            nodes=list(_nodes(tree))
            buttons=[n for n in nodes if n.get("type")=="Button" and n.get("frame")]
            status.update(elements=len(nodes),buttons=[n.get("AXLabel","") for n in buttons][:60])
            def clean(s):
                return (s or "").strip(" →←›●■").casefold()
            for n in buttons:
                if n.get("AXIdentifier")==control or clean(n.get("AXLabel"))==clean(label):
                    f=n["frame"]
                    if f.get("width",0)>0 and f.get("height",0)>0:
                        return f["x"]+f["width"]/2,f["y"]+f["height"]/2
        except (OSError,ValueError,RuntimeError,subprocess.TimeoutExpired) as error:
            status["error"]=str(error)[:500]
        return None

    def tap(self, control):
        state = wait_for(lambda s:control in s["controls"], "visible " + control)
        point = state["controls"][control]
        if self.offset is None or abs(state["viewportHeight"]-self.viewport_height)>1:
            if abs(state["scale"]-1)>.01:
                raise RuntimeError("Native screen calibration requires a 1x viewport")
            point_on_screen = self.ax_point(control, point["label"])
            if point_on_screen:
                self.offset = (point_on_screen[0]-point["x"],point_on_screen[1]-point["y"])
            else:
                neutral = latest.get("neutral")
                if not neutral:
                    raise RuntimeError("No safe coordinate calibration or accessible button for " + control)
                for attempt in range(2):
                    try:
                        event=self.send(neutral["x"],neutral["y"],"lastTouch")
                        break
                    except RuntimeError:
                        if attempt:
                            raise
                if event["id"]:
                    raise RuntimeError("Expected a neutral touch during screen calibration")
        state = wait_for(lambda s:control in s["controls"], control)
        point = state["controls"][control]
        self.send(point["x"]+self.offset[0],point["y"]+self.offset[1],"lastTap",control)
        REPORT["taps"].append(control)


def turn(state):
    return [state.get(key) for key in ("card","turns","hp","opponent")]


def listening(state):
    return (state.get("phase")=="question" and state["on"] and state["mic"]=="on" and
            state["cue"].startswith("Listening") and state.get("kana"))


def retry_button(state):
    return not state["on"] and state["controls"].get("handsfree-toggle",{}).get("label","").startswith("Try")


def play_native_cards(audio, touch, state):
    answers=REPORT["nativeAnswers"]
    for style in ("standalone", "carrier", "standalone"):
        before=state
        if style=="standalone" and not state.get("options"):
            touch.tap("voice-options")
            state=wait_for(lambda s:s.get("options"), "open microphone options")
            assert turn(state)==turn(before)
        kana=before["kana"]
        utterance=(f"こたえわ、{kana}です" if audio.voice=="espeak-ng/ja" else f"答えは、{kana}です。") if style=="carrier" else kana
        answer={"card":before["card"], "kana":kana, "style":style, "fixture":utterance,
                "before":turn(before), "startMs":before["timeMs"]}
        answers.append(answer)
        answer["injection"]=audio.inject(utterance)
        if not answer["injection"].get("ok"):
            break
        if style=="standalone" and turn(latest)==turn(before) and "stop-listening" in latest["controls"]:
            try:
                touch.tap("stop-listening")
                answer["finishedByTap"]=True
            except RuntimeError as error:
                answer["finishControl"]=str(error)[:220]
        try:
            state=wait_for(lambda s:s["turns"]>before["turns"] or retry_button(s),
                           "a native graded answer or retry", 45)
        except RuntimeError:
            state=latest
        answer["after"]=turn(state)
        answer["endMs"]=state["timeMs"]
        answer["fixtureFeedback"]=state.get("fixtureFeedback","")
        if state["turns"]==before["turns"]:
            assert turn(before)==turn(state), (turn(before),turn(state))
            answer["outcome"]="no graded response; same card and energy"
            save(f"Native {style} audio: "+answer["outcome"])
            if len(answers)==3:
                break
            # The primary button changes from Stop to Retry during automated
            # recovery. Let it settle before tapping so slow native input can
            # never turn a planned Stop into another microphone request.
            if state["on"]:
                state=wait_for(lambda s:not s["on"] or s["turns"]>before["turns"],
                               "end of automatic retries or a late graded final",25)
            state=wait_for(lambda s:not s["on"] and (s["mic"]=="off" or retry_button(s)),
                           "released microphone or explicit retry", 15)
            if turn(state)!=turn(before):
                answer["outcome"]="late grading during microphone release"
                answer["after"]=turn(state)
                break
            touch.tap("handsfree-toggle")
            state=wait_for(lambda s:listening(s) or retry_button(s), "same card restarted for the next fixture", 30)
            if not listening(state):
                answer["retryCue"]=state["cue"]
                break
            assert turn(state)==turn(before), (turn(state),turn(before))
            continue
        assert state["turns"]==before["turns"]+1, (turn(before),turn(state))
        assert isinstance(state.get("lastCorrect"),bool), state.get("lastCorrect")
        answer["outcome"]="correct" if state["lastCorrect"] else "incorrect"
        save(f"Native {style} audio graded: "+answer["outcome"])
        if len(answers)==3:
            break
        try:
            state=wait_for(lambda s:s["turns"]==before["turns"]+1 and listening(s),
                           "next card ready for Japanese audio", 12)
        except RuntimeError:
            REPORT["nextCardCue"]=latest.get("cue")
            break
    return answers


def measure_simulator_input(audio, server, screen):
    """Measure native microphone levels on a separate page after the dojo is finished."""
    evidence=REPORT["inputCalibration"]={}
    screen_point=[str(round(value/2)) for value in screen]
    def meter(stage):
        return any(event.get("stage")==stage for _,event in meter_events)
    def tap_meter():
        audio.run(["idb","ui","tap",*screen_point], 20)
    try:
        location=f"http://127.0.0.1:{server.server_port}/tests/ipad_input_meter.html#{TOKEN}"
        subprocess.run(["xcrun","simctl","openurl",UDID,location],check=True,timeout=30,capture_output=True)
        wait_for(lambda _:meter("ready"), "input meter page", 30)
        stop=threading.Event()
        with ThreadPoolExecutor(max_workers=1) as pool:
            permission=pool.submit(audio.allow_prompt,stop,screen,delay_first=0)
            try:
                tap_meter()
                wait_for(lambda _:meter("level") or meter("error"), "native input level samples", 35)
            finally:
                stop.set()
                evidence["permission"]=permission.result()
        if meter("error"):
            evidence["error"]=next(event for _,event in meter_events if event.get("stage")=="error")
            return
        time.sleep(1.5)
        start=time.monotonic()
        evidence["injection"]=audio.inject("こたえはあです")
        time.sleep(.65)
        stop=time.monotonic()
        readings=[(at,e["rms"]) for at,e in meter_events if e.get("stage")=="level"]
        baseline=[rms for at,rms in readings if start-1.3<=at<start]
        stimulus=[rms for at,rms in readings if start<=at<=stop]
        evidence.update(baselineSamples=len(baseline),fixtureSamples=len(stimulus),
                        baselinePeakRMS=max(baseline,default=0),fixturePeakRMS=max(stimulus,default=0))
        threshold=max(.004,4*max(baseline,default=0))
        evidence["raisedInputLevel"]=bool(evidence["injection"].get("ok") and len(baseline)>=4 and
                                          sum(rms>threshold for rms in stimulus)>=3)
    except (RuntimeError,OSError,subprocess.SubprocessError) as error:
        evidence["error"]=str(error)[:350]
    finally:
        if meter("measuring") and not meter("closed"):
            try:
                tap_meter()
                wait_for(lambda _:meter("closed"),"released calibration microphone",5)
            except (RuntimeError,OSError,subprocess.SubprocessError):
                pass
        save("Independent Safari microphone levels: " + json.dumps({k:v for k,v in evidence.items() if k!="permission"}))
    # Safari's single-utterance API provides a comparison when a measured
    # microphone signal has failed to produce a graded dojo answer.
    if evidence.get("raisedInputLevel") and meter("closed") and not REPORT.get("nativeReading",{}).get("correct"):
        control=REPORT["oneShotControl"]={"fixture":"こたえはあです"}
        try:
            tap_meter()
            wait_for(lambda _:meter("oneshot-audio") or meter("oneshot-error") or meter("oneshot-end"),
                     "native Japanese dictation capture",15)
            if meter("oneshot-audio") and not meter("oneshot-end"):
                control["injection"]=audio.inject(control["fixture"])
                time.sleep(3)
                if not meter("oneshot-end"):
                    tap_meter()
                wait_for(lambda _:meter("oneshot-end") or meter("oneshot-error"),"native dictation endpoint",12)
        except (RuntimeError,OSError,subprocess.SubprocessError) as error:
            control["error"]=str(error)[:350]
        control["events"]=[event for _,event in meter_events if event.get("stage","").startswith("oneshot-")]
        save("Single-utterance native recognition control: "+json.dumps(control,ensure_ascii=False))


def open_game(url):
    # A newly booted simulator can report ready before Safari handles openurl.
    # No match or microphone request has begun while waiting for this page.
    for attempt in range(2):
        launch = subprocess.Popen(["xcrun", "simctl", "openurl", UDID, url],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        try:
            return wait_for(lambda s: s["ready"], "ordinary Safari loading the dojo", 100)
        except RuntimeError:
            if attempt:
                raise
        finally:
            if launch.poll() is None:
                launch.kill()
            _, stderr = launch.communicate()
            REPORT.setdefault("navigation", []).append({"exit": launch.returncode,
                                                       "detail": stderr[-400:], "pageObserved": bool(latest)})
        save("Safari did not load the first tab; reopening the still-unstarted game")
        try:
            subprocess.run(["xcrun", "simctl", "terminate", UDID, "com.apple.mobilesafari"],
                           timeout=25, check=False)
        except subprocess.TimeoutExpired:
            pass


def main():
    audio = NativeAudio(UDID)
    REPORT["audioSetup"] = audio.prepare()
    server = ThreadingHTTPServer(("127.0.0.1",0), functools.partial(ObserverServer,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/taekwondo.html"
    state = open_game(url)
    REPORT["environment"] = {k:state[k] for k in ("ua","screenWidth","screenHeight","touchPoints","secure","provider","buildLabel")}
    assert state["touchPoints"]>0 and "Safari/" in state["ua"] and state["secure"], REPORT["environment"]
    assert "2026-12-03 mic-4" in state["buildLabel"], state["buildLabel"]
    device_list=json.loads(subprocess.check_output(["xcrun","simctl","list","devices","--json"]))["devices"]
    runtime,device=next((r,d) for r,ds in device_list.items() for d in ds if d["udid"]==UDID)
    assert "iPad" in device["deviceTypeIdentifier"] and device["state"]=="Booted", device
    REPORT["device"]={"model":device["name"],"runtime":runtime}
    save("Ordinary iPad Safari loaded the local dojo")
    touch = Touch(audio)
    touch.tap("start-button")
    card = wait_for(lambda s:s.get("phase")=="question" and s.get("card"),"first reading card")
    assert card["kana"]=="こ", "Expected a seeded canonical こ card"
    touch.tap("pause-button")
    wait_for(lambda s:s["pause"],"pause dialog")
    touch.tap("resume-button")
    assert turn(card)==turn(wait_for(lambda s:not s["pause"],"resumed card"))
    REPORT["pauseResume"]=True
    save("Start, Pause and Resume verified by trusted native clicks")
    touch.tap("voice-options")
    wait_for(lambda s:s.get("options"),"microphone options before the speaking window")
    if not state["provider"] or state["provider"]=="undefined":
        raise RuntimeError("Ordinary Safari did not expose a speech recognition provider")
    fixture_error=None
    for attempt in range(2):
        card=latest
        if attempt and not retry_button(card):
            break
        stop_monitor=threading.Event()
        delay=int(os.environ.get("IPAD_CONSENT_DELAY","20")) if not attempt else 0
        starts=lambda:sum(e["stage"]=="live-request" for e in REPORT.get("nativeEvents",[]))
        baseline=starts()
        with ThreadPoolExecutor(max_workers=1) as pool:
            touch.tap("handsfree-toggle")
            permission=pool.submit(audio.allow_prompt,stop_monitor,(card["screenWidth"],card["screenHeight"]),
                                   delay_first=delay)
            try:
                state=wait_for(lambda s:s["serial"]>card["serial"] and (listening(s) or retry_button(s)),
                               "native readiness or retry cue",90)
                stop_monitor.set()
                save("Trusted microphone tap observed: "+state["cue"])
                if listening(state):
                    if REPORT["audioSetup"].get("ok"):
                        try:
                            play_native_cards(audio,touch,state)
                        except (RuntimeError,AssertionError) as error:
                            fixture_error=error
                            REPORT["nativeFixtureFailure"]=str(error)[:350]
                    if latest["on"]:
                        touch.tap("handsfree-toggle")
                    # Persistence of the built-in diagnostics is debounced.
                    time.sleep(.8)
                    attempts=REPORT["nativeAnswers"]
                    correct=sum(a.get("outcome")=="correct" for a in attempts)
                    REPORT["nativeReading"]={"correct":correct,"correctStyles":sorted({a["style"] for a in attempts if a.get("outcome")=="correct"}),
                                              "nativeRequests":starts()-baseline,
                                              "threeOnOneStream":correct==3 and starts()-baseline==1}
                    break
            finally:
                stop_monitor.set()
                REPORT.setdefault("permissions",[]).append(permission.result())
        assert turn(state)==turn(card), (turn(card),turn(state))
        REPORT["retryKeptCard"]=True
    subprocess.run(["xcrun","simctl","io",UDID,"screenshot",str(OUTPUT/"normal-tab.png")],
                   timeout=30,check=False)
    if REPORT["audioSetup"].get("ok"):
        measure_simulator_input(audio,server,(state["screenWidth"],state["screenHeight"]))
    if fixture_error is not None:
        raise fixture_error
    REPORT["completed"]=True
    save("Finished ordinary-tab microphone playtest")


if __name__=="__main__":
    try:
        main()
    except Exception as error:
        REPORT["failure"]=str(error)[:500]
        save("Ordinary-tab playtest stopped: "+REPORT["failure"])
        raise
    finally:
        try:
            if not (OUTPUT/"normal-tab.png").exists():
                subprocess.run(["xcrun","simctl","io",UDID,"screenshot",str(OUTPUT/"normal-tab.png")],
                               timeout=30,check=False)
        except (OSError,subprocess.TimeoutExpired):
            pass
