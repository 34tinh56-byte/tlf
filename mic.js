/* TLF V8.0 – micro cho phần Luyện nói (dùng chung cho app iPhone và cửa sổ noi.html trên máy tính).
   TLFMic.hear: bộ nghe riêng của TLF (thư mục tai/) chấm từng âm ngay trên máy, không gửi giọng nói đi đâu.
   TLFMic.listen: bộ nhận giọng của trình duyệt (chỉ dùng khi chưa có thư mục tai/). TLFMic.record: ghi âm để tự nghe lại. TLFMic.pitch: đường thanh điệu. */
(function () {
  'use strict';
  if (window.TLFMic) return;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, AC = window.AudioContext || window.webkitAudioContext, busy = null;
  var ua = navigator.userAgent, isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), iosV = +((/OS (\d+)[_.]/.exec(ua) || [])[1] || 0), touchy = isIOS && iosV >= 27;
  var gum = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  var CODE = { 'not-allowed': 'denied', 'service-not-allowed': 'denied', 'audio-capture': 'denied', 'no-speech': 'nospeech', 'network': 'network', 'aborted': 'cancel', 'language-not-supported': 'unsupported' };
  function err(c) { var e = new Error(c); e.code = c; return e; }
  /* iOS 27: the recogniser only hears something when it starts right after a spoken sound, and must not be stopped by hand */
  function prime(lang) {
    return new Promise(function (ok) {
      if (!touchy || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { ok(); return; }
      var done = false, end = function () { if (!done) { done = true; ok(); } }, u = new SpeechSynthesisUtterance(lang.indexOf('zh') === 0 ? '好' : 'ok');
      u.lang = lang; u.volume = 0.05; u.rate = 1.8; u.onend = end; u.onerror = end; setTimeout(end, 1500);
      try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (x) { end(); }
    });
  }
  /** o = { lang, max, on(state, text) } → Promise<{ alts: [...] }> */
  function listen(o) {
    if (!SR) return Promise.reject(err('unsupported'));
    if (busy) { try { busy.drop(); } catch (x) {} }
    return prime(o.lang).then(function () {
      return new Promise(function (ok, no) {
        var r = new SR(), alts = [], part = '', code = '', over = false, on = o.on || function () {};
        function end() { if (over) return; over = true; clearTimeout(t1); clearTimeout(t2); busy = null; var a = alts.length ? alts : part ? [part] : []; if (a.length) ok({ alts: a }); else no(err(code || 'nospeech')); }
        var t1 = setTimeout(function () { if (!touchy) { try { r.stop(); } catch (x) {} } }, o.max || 9000), t2 = setTimeout(function () { end(); try { r.abort(); } catch (x) {} }, (o.max || 9000) + 7000);
        r.lang = o.lang; r.continuous = false; r.interimResults = true; r.maxAlternatives = 5;
        r.onstart = function () { on('ready'); }; r.onspeechstart = function () { on('sound'); };
        r.onresult = function (e) { for (var i = e.resultIndex; i < e.results.length; i++) { var x = e.results[i]; if (x.isFinal) { for (var j = 0; j < x.length; j++) alts.push(x[j].transcript); } else part = x[0].transcript; } on('part', alts[0] || part); };
        r.onerror = function (e) { code = CODE[e.error] || 'unsupported'; };
        r.onend = end;
        busy = { stop: function () { if (touchy) { if (alts.length || part) end(); } else { try { r.stop(); } catch (x) {} } }, drop: function () { code = 'cancel'; end(); try { r.abort(); } catch (x) {} } };
        try { r.start(); } catch (x) { code = 'busy'; end(); }
      });
    });
  }
  function open() { return gum ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }).catch(function () { throw err('denied'); }) : Promise.reject(err('unsupported')); }
  /** → Promise<{ blob, mime, dur }> */
  function record(o) {
    if (!window.MediaRecorder) return Promise.reject(err('unsupported'));
    if (busy) { try { busy.drop(); } catch (x) {} }
    return open().then(function (st) {
      return new Promise(function (ok, no) {
        var kinds = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'], k = kinds.filter(function (m) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0], m = new MediaRecorder(st, k ? { mimeType: k } : undefined), parts = [], t0 = Date.now();
        var off = function () { st.getTracks().forEach(function (t) { t.stop(); }); busy = null; };
        m.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data); };
        m.onstop = function () { off(); ok({ blob: new Blob(parts, { type: m.mimeType || k || 'audio/mp4' }), mime: m.mimeType || k || 'audio/mp4', dur: (Date.now() - t0) / 1000 }); };
        m.onerror = function () { off(); no(err('unsupported')); };
        var stop = function () { try { if (m.state !== 'inactive') m.stop(); } catch (x) {} };
        busy = { stop: stop, drop: stop }; m.start(); if (o && o.on) o.on('ready'); setTimeout(stop, (o && o.max) || 8000);
      });
    });
  }
  /* the pitch of a voice in Hz (0 = no voice), by autocorrelation */
  function f0(b, rate) {
    var n = b.length, s = 0, i, k; for (i = 0; i < n; i++) s += b[i] * b[i]; if (Math.sqrt(s / n) < 0.012) return 0;
    var lo = Math.floor(rate / 480), hi = Math.min(n - 2, Math.floor(rate / 75)), best = 0, at = 0, c = [], e0 = s;
    for (k = lo; k <= hi; k++) { var a = 0; for (i = 0; i < n - k; i++) a += b[i] * b[i + k]; a = a / e0 * n / (n - k); c[k] = a; if (a > best) { best = a; at = k; } }
    if (best < 0.45) return 0;
    for (k = lo + 1; k < at; k++) if (c[k] > best * 0.9 && c[k] > c[k - 1] && c[k] >= c[k + 1]) { at = k; break; }
    var y1 = c[at - 1] || 0, y2 = c[at], y3 = c[at + 1] || 0, d = y1 - 2 * y2 + y3, sh = d ? 0.5 * (y1 - y3) / d : 0; return rate / (at + sh);
  }
  /** listens to one word and gives its melody back → Promise<{ f: [Hz per 12 ms] }> */
  function pitch(o) {
    if (!AC) return Promise.reject(err('unsupported'));
    if (busy) { try { busy.drop(); } catch (x) {} }
    return open().then(function (st) {
      return new Promise(function (ok) {
        var ac = new AC(), an = ac.createAnalyser(), src = ac.createMediaStreamSource(st), f = [], voiced = 0, quiet = 0, t0 = Date.now(), over = false; an.fftSize = 1024; src.connect(an); if (ac.state === 'suspended') ac.resume();
        var buf = new Float32Array(an.fftSize), end = function () { if (over) return; over = true; clearInterval(t); st.getTracks().forEach(function (x) { x.stop(); }); try { ac.close(); } catch (x) {} busy = null; ok({ f: f }); };
        var t = setInterval(function () { an.getFloatTimeDomainData(buf); var h = f0(buf, ac.sampleRate); if (h) { voiced++; quiet = 0; } else if (voiced > 6) quiet++; if (voiced || h) f.push(Math.round(h)); if ((voiced > 6 && quiet > 34) || Date.now() - t0 > ((o && o.max) || 5000)) end(); }, 12);
        busy = { stop: end, drop: end }; if (o && o.on) o.on('ready');
      });
    });
  }
  /* ---------- bộ nghe riêng: micro → tai/tai.js (chạy trong luồng phụ) ---------- */
  var VER = 800, here = (function () { try { return document.currentScript.src.replace(/[^/]*$/, ''); } catch (x) { return ''; } })(), W = null, wOk = 0, wP = null, wErr = '', job = null, jid = 0;
  function route(m) { if (m.k === 'load') { if (m.ok) wOk = 1; else wErr = m.msg || 'load'; if (wP) { var q = wP; if (m.ok) q.ok(m); else { wP = null; q.no(err('engine')); } } return; } if (job && m.id === job.id) job.on(m.k, m.d || {}); }
  var DIR = '', dP = null;
  /** the five files sit right beside the app (since 8.0) or in the folder tai/ (7.0); the ones beside the app are newer */
  function dir() {
    if (DIR) return Promise.resolve(DIR); if (dP) return dP; var has = function (d) { return fetch(d + 'tai.js?v=' + VER, { method: 'HEAD' }).then(function (r) { return r.ok; }); }, keep = '';
    dP = has(here).then(function (y) { return y ? here : has(here + 'tai/').then(function (z) { return z ? here + 'tai/' : ''; }); }).then(function (d) { if (d) { try { localStorage.setItem('tlf-tai-dir', d); } catch (x) {} } return d; }, function () { try { keep = localStorage.getItem('tlf-tai-dir') || ''; } catch (x) {} return keep; }).then(function (d) { DIR = d; dP = null; return d || here + 'tai/'; });
    return dP;
  }
  /** starts the listener once; the first time it downloads about 3.5 MB and keeps it */
  function load() {
    if (wP) return wP.p; var h = {}; h.p = new Promise(function (ok, no) { h.ok = ok; h.no = no; }); wP = h; h.p.catch(function () {});
    dir().then(function (D) { var ask = { k: 'load', dir: D, ver: VER }, plain = function () { var s = document.createElement('script'); s.src = D + 'tai.js?v=' + VER; s.onload = function () { var d = window.TLFTai.Desk(route); W = { postMessage: d }; d(ask); }; s.onerror = function () { wErr = 'tai.js'; wP = null; h.no(err('engine')); }; document.head.appendChild(s); };
    try { var w = new Worker(D + 'tai.js?v=' + VER), alive = false; w.onmessage = function (e) { alive = true; route(e.data || {}); }; w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); if (alive) { wErr = 'worker'; W = null; wP = null; wOk = 0; if (job) job.on('end', { why: 'engine' }); } else { try { w.terminate(); } catch (x) {} plain(); } }; W = w; w.postMessage(ask); } catch (x) { plain(); } });
    return h.p;
  }
  var CODES = { NotAllowedError: 'denied', SecurityError: 'denied', PermissionDeniedError: 'denied', NotFoundError: 'nomic', DevicesNotFoundError: 'nomic', NotReadableError: 'inuse', TrackStartError: 'inuse', AbortError: 'inuse' };
  function sess(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (x) {} }
  var PROC = 'class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1920);this.n=0}process(i){const c=i[0]&&i[0][0];if(c)for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===1920){this.port.postMessage(this.b,[this.b.buffer]);this.b=new Float32Array(1920);this.n=0}}return true}}registerProcessor("tlf-mic",P)';
  /** opens the microphone and hands over blocks of sound; first block = really listening */
  function tap(onBlock) {
    if (!gum || !AC) return Promise.reject(err('unsupported')); sess('play-and-record');
    var ask = function (a) { return navigator.mediaDevices.getUserMedia({ audio: a }); };
    return ask({ channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true }).catch(function (e) { if (e && (e.name === 'OverconstrainedError' || e.name === 'TypeError')) return ask(true); throw e; }).catch(function (e) { sess('auto'); throw err(CODES[e && e.name] || 'denied'); }).then(function (st) {
      var ac, node = null, sp = null, src = null, z = null, dead = false, got = 0, t1 = 0, me = { rate: 0, close: function () { if (dead) return; dead = true; clearTimeout(t1); try { if (node) { node.port.onmessage = null; node.disconnect(); } if (sp) { sp.onaudioprocess = null; sp.disconnect(); } if (src) src.disconnect(); if (z) z.disconnect(); } catch (x) {} st.getTracks().forEach(function (t) { t.onended = null; t.stop(); }); try { ac.close(); } catch (x) {} sess('playback'); } };
      var block = function (b) { if (dead) return; got++; onBlock(b, me.rate); };
      try { ac = new AC({ latencyHint: 'interactive' }); } catch (x) { ac = new AC(); } me.rate = ac.sampleRate; me.ac = ac; if (ac.state !== 'running') ac.resume().catch(function () {});
      st.getAudioTracks().forEach(function (t) { t.onended = function () { if (!dead && me.lost) me.lost(); }; });
      src = ac.createMediaStreamSource(st); z = ac.createGain(); z.gain.value = 0; z.connect(ac.destination);
      var old = function () { if (dead || sp || !ac.createScriptProcessor) return; sp = ac.createScriptProcessor(2048, 1, 1); sp.onaudioprocess = function (e) { block(new Float32Array(e.inputBuffer.getChannelData(0))); }; src.connect(sp); sp.connect(z); };
      var mod = ac.audioWorklet && window.AudioWorkletNode ? ac.audioWorklet.addModule(URL.createObjectURL(new Blob([PROC], { type: 'text/javascript' }))).then(function () { if (dead) return; node = new AudioWorkletNode(ac, 'tlf-mic', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 }); node.port.onmessage = function (e) { block(e.data); }; src.connect(node); node.connect(z); }).catch(old) : Promise.resolve(old());
      // no sound at all after a moment: wake the audio up, then try the older way
      t1 = setTimeout(function () { if (got || dead) return; ac.resume().catch(function () {}); t1 = setTimeout(function () { if (!got && !dead) { try { if (node) { node.disconnect(); node = null; } } catch (x) {} old(); } }, 700); }, 900);
      return mod.then(function () { return me; });
    });
  }
  /** o = { lang, sets, words, max, idle, hush, C, on(state, data) } → Promise<result of the listener> */
  function hear(o) {
    if (busy) { try { busy.drop(); } catch (x) {} } if (job) { try { job.drop(); } catch (x) {} }
    var on = o.on || function () {}, id = ++jid, mic = null, over = false, first = false, tries = 0, wd = 0, fin, bad, out = new Promise(function (ok, no) { fin = ok; bad = no; });
    var shut = function () { clearTimeout(wd); if (mic) mic.close(); mic = null; if (job && job.id === id) job = null; if (busy === hold) busy = null; };
    var fail = function (c) { if (over) return; over = true; if (W) W.postMessage({ k: 'drop' }); shut(); bad(err(c)); }, hold = { stop: function () { if (W && first) { W.postMessage({ k: 'stop', id: id }); clearTimeout(wd); wd = setTimeout(function () { fail('engine'); }, 6000); } else fail('cancel'); }, drop: function () { fail('cancel'); } };
    var open = function () { return tap(function (b, rate) { if (over || !job) return; if (!first) { first = true; W.postMessage({ k: 'start', id: id, o: { lang: o.lang, sets: o.sets, words: o.words, max: o.max, idle: o.idle, hush: o.hush, C: o.C, rate: rate } }); on('ready', {}); clearTimeout(wd); wd = setTimeout(function () { hold.stop(); }, (o.max || 12000) + 4000); } W.postMessage({ k: 'pcm', id: id, b: b }, W.terminate ? [b.buffer] : undefined); }).then(function (m) { if (over) { m.close(); return; } mic = m; m.lost = function () { if (first) hold.stop(); else fail('inuse'); }; clearTimeout(wd); if (!first) wd = setTimeout(function () { again('mute'); }, 4200); }); };
    var again = function (c) { if (over) return; if (tries++) { fail(c); return; } if (mic) mic.close(); mic = null; first = false; on('open', {}); id = ++jid; job.id = id; setTimeout(function () { if (!over) open().catch(function (e) { fail(e.code || 'denied'); }); }, 350); };
    job = { id: id, drop: hold.drop, on: function (k, d) { if (over) return; if (k === 'end') { if (d.why === 'mute') { again('mute'); return; } over = true; shut(); if (d.why === 'engine') bad(err('engine')); else setTimeout(function () { fin(d); }, isIOS ? 140 : 0); } else on(k, d); } }; busy = hold;
    if (!wOk) on('load', {});
    var t0 = setTimeout(function () { if (!wOk) fail('engine'); }, 45000);
    load().then(function () { clearTimeout(t0); if (over) return; on('open', {}); return open(); }).catch(function (e) { clearTimeout(t0); fail((e && e.code) || 'engine'); });
    return out;
  }
  /* the big dictionary (126 000 English words), only when a sentence has words the course does not know */
  var LEX = null;
  function lex(w) { if (!LEX) { LEX = dir().then(function (D) { return fetch(D + 'tu.txt?v=' + VER); }).then(function (r) { if (!r.ok) throw err('engine'); return r.text(); }); LEX.catch(function () { LEX = null; }); } return LEX.then(function (t) { var o = {}; w.forEach(function (x) { x = String(x).toLowerCase(); if (!/^[a-z][a-z'-]{0,40}$/.test(x)) return; var i = t.indexOf('\n' + x + ' '); if (i >= 0) o[x] = t.slice(i + x.length + 2, t.indexOf('\n', i + 1) < 0 ? undefined : t.indexOf('\n', i + 1)); }); return o; }); }
  document.addEventListener('visibilitychange', function () { if (document.hidden && job && isIOS) job.drop(); });
  /** answers the messages of TLF; say(m, transfer) sends back to the window that asked */
  function handle(d, say) {
    var id = d.id, on = function (s, t) { say({ tlf: 1, type: 'mic-state', id: id, s: s, text: t || '' }); }, bad = function (e) { say({ tlf: 1, type: 'mic-error', id: id, code: (e && e.code) || 'unsupported' }); }, max = Math.max(2000, Math.min(20000, Number(d.max) || 9000));
    if (d.type === 'mic-stop') { if (busy) busy.stop(); return true; }
    if (d.type === 'mic-tai') { var st = function () { say({ tlf: 1, type: 'mic-tai', id: id, ver: VER, on: wOk, err: wErr, gum: gum && AC ? 1 : 0 }); }; if (!gum || !AC || !window.WebAssembly) { say({ tlf: 1, type: 'mic-tai', id: id, ver: VER, on: 0, err: 'unsupported', gum: 0 }); return true; } if (d.load) load().then(st, st); else st(); return true; }
    if (d.type === 'mic-lex') { lex((Array.isArray(d.w) ? d.w : []).slice(0, 80)).then(function (r) { say({ tlf: 1, type: 'mic-lex', id: id, v: r }); }, function () { say({ tlf: 1, type: 'mic-lex', id: id, v: {} }); }); return true; }
    if (d.type === 'mic-hear') { hear({ lang: d.lang === 'zh' ? 'zh' : 'en', sets: d.sets, words: d.words, max: Math.max(2000, Math.min(60000, Number(d.max) || 12000)), idle: Number(d.idle) || 0, hush: Number(d.hush) || 0, C: d.C, on: function (s, x) { say({ tlf: 1, type: 'mic-state', id: id, s: s, d: x }); } }).then(function (r) { var tr = r.wav ? [r.wav] : []; say({ tlf: 1, type: 'hear-result', id: id, r: r }, tr); }).catch(bad); return true; }
    if (d.type === 'mic-listen') { listen({ lang: d.lang === 'zh-CN' ? 'zh-CN' : 'en-US', max: max, on: on }).then(function (r) { say({ tlf: 1, type: 'mic-result', id: id, alts: r.alts.slice(0, 8) }); }).catch(bad); return true; }
    if (d.type === 'rec-start') { record({ max: max, on: on }).then(function (r) { return new Response(r.blob).arrayBuffer().then(function (b) { say({ tlf: 1, type: 'rec-result', id: id, buf: b, mime: r.mime, dur: r.dur }, [b]); }); }).catch(bad); return true; }
    if (d.type === 'pitch-start') { pitch({ max: max, on: on }).then(function (r) { say({ tlf: 1, type: 'pitch-result', id: id, f: r.f }); }).catch(bad); return true; }
    return false;
  }
  window.TLFMic = { listen: listen, record: record, pitch: pitch, handle: handle, caps: function () { return { mic: SR ? 1 : 0, rec: gum && window.MediaRecorder ? 1 : 0, pitch: gum && AC ? 1 : 0 }; }, f0: f0, load: load, hear: hear, ver: VER, version: '7.0' };
})();
