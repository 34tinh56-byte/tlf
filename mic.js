/* TLF V6.8 – micro cho phần Luyện nói (dùng chung cho app iPhone và cửa sổ noi.html trên máy tính).
   TLFMic.listen: nhận giọng nói của trình duyệt → chữ. TLFMic.record: ghi âm để tự nghe lại. TLFMic.pitch: đường thanh điệu.
   Âm thanh chỉ được gửi về khung TLF đang mở, không lưu ở đâu cả. */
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
  /** answers the messages of TLF; say(m, transfer) sends back to the window that asked */
  function handle(d, say) {
    var id = d.id, on = function (s, t) { say({ tlf: 1, type: 'mic-state', id: id, s: s, text: t || '' }); }, bad = function (e) { say({ tlf: 1, type: 'mic-error', id: id, code: (e && e.code) || 'unsupported' }); }, max = Math.max(2000, Math.min(20000, Number(d.max) || 9000));
    if (d.type === 'mic-stop') { if (busy) busy.stop(); return true; }
    if (d.type === 'mic-listen') { listen({ lang: d.lang === 'zh-CN' ? 'zh-CN' : 'en-US', max: max, on: on }).then(function (r) { say({ tlf: 1, type: 'mic-result', id: id, alts: r.alts.slice(0, 8) }); }).catch(bad); return true; }
    if (d.type === 'rec-start') { record({ max: max, on: on }).then(function (r) { return new Response(r.blob).arrayBuffer().then(function (b) { say({ tlf: 1, type: 'rec-result', id: id, buf: b, mime: r.mime, dur: r.dur }, [b]); }); }).catch(bad); return true; }
    if (d.type === 'pitch-start') { pitch({ max: max, on: on }).then(function (r) { say({ tlf: 1, type: 'pitch-result', id: id, f: r.f }); }).catch(bad); return true; }
    return false;
  }
  window.TLFMic = { listen: listen, record: record, pitch: pitch, handle: handle, caps: function () { return { mic: SR ? 1 : 0, rec: gum && window.MediaRecorder ? 1 : 0, pitch: gum && AC ? 1 : 0 }; }, f0: f0, version: '6.8' };
})();
