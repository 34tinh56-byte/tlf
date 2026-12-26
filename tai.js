/* TLF: bộ nghe chạy ngay trên máy. Âm thanh 16 kHz -> từng âm nghe được -> so với câu cần đọc.
   Works in a page, in a worker and in Node. Needs tai.wasm (the numbers) and tai.bin (what it has learned). */
(function (root) {
'use strict';
var LN = Math.log, EX = Math.exp;
function ladd(a, b) { if (a < b) { var c = a; a = b; b = c; } var d = b - a; return d < -20 ? a : a + Math.log1p(EX(d)); }
var TOK = '<blk> <sos/eos> <unk> AA0 AA1 AA2 AE0 AE1 AE2 AH0 AH1 AH2 AO0 AO1 AO2 AW0 AW1 AW2 AY0 AY1 AY2 B CH D DH EH0 EH1 EH2 ER0 ER1 ER2 EY0 EY1 EY2 F G HH IH0 IH1 IH2 IY0 IY1 IY2 JH K L M N NG OW0 OW1 OW2 OY0 OY1 OY2 P R S SH T TH UH0 UH1 UH2 UW0 UW1 UW2 V W Y Z ZH a ai an ang ao b c ch d e ei en eng er f g h hm i ia ian iang iao ie in ing iu ià iàn iàng iào iá ián iáng iáo iè ié iòng ióng iù iú iā iān iāng iāo iē iě iōng iū iǎ iǎn iǎng iǎo iǒng iǔ j k l m n o ong ou p q r s sh t u ua uai uan uang ue ui un uo uà uài uàn uàng uá uái uán uáng uè ué uì uí uò uó uā uāi uān uāng uē uě uī uō uǎ uǎi uǎn uǎng uǐ uǒ w x y z zh à ài àn àng ào á ái án áng áo è èi èn èng èr é éi én éng ér ì ìn ìng í ín íng ò òng òu ó óng óu ù ùn ú ún üè üě ā āi ān āng āo ē ēi ēn ēng ě ěi ěn ěng ěr ī īn īng ń ň ō ōng ōu ū ūn ǎ ǎi ǎn ǎng ǎo ǐ ǐn ǐng ǒ ǒng ǒu ǔ ǔn ǘ ǚ ǜ ǹ ḿ'.split(' ');
var ID = {}; TOK.forEach(function (t, i) { ID[t] = i; });
var VOW = 'AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' '), CON = 'B CH D DH F G HH JH K L M N NG P R S SH T TH V W Y Z ZH'.split(' ');
var isV = {}; VOW.forEach(function (v) { isV[v] = 1; });
var base = function (p) { return p.replace(/\d$/, ''); };
/* ---------------------------------------------------------------- the sounds of a language: units made of tokens */
function inventory(names, idsOf) { var U = { n: names.length, name: names, at: {}, keep: [0], pos: [] }; names.forEach(function (x, i) { U.at[x] = i; var p = []; idsOf(x).forEach(function (id) { p.push(U.keep.length); U.keep.push(id); }); U.pos.push(p); }); return U; }
var EN = inventory(VOW.concat(CON), function (x) { return isV[x] ? [ID[x + '0'], ID[x + '1'], ID[x + '2']] : [ID[x]]; });
var MARK = { 'ā': 'a1', 'á': 'a2', 'ǎ': 'a3', 'à': 'a4', 'ē': 'e1', 'é': 'e2', 'ě': 'e3', 'è': 'e4', 'ī': 'i1', 'í': 'i2', 'ǐ': 'i3', 'ì': 'i4', 'ō': 'o1', 'ó': 'o2', 'ǒ': 'o3', 'ò': 'o4', 'ū': 'u1', 'ú': 'u2', 'ǔ': 'u3', 'ù': 'u4', 'ǘ': 'v2', 'ǚ': 'v3', 'ǜ': 'v4', 'ń': 'n2', 'ň': 'n3', 'ǹ': 'n4', 'ḿ': 'm2', 'ü': 'v0' };
/** 'iǎng' -> ['iang', 3] */
function untone(s) { var t = 0, o = ''; for (var i = 0; i < s.length; i++) { var m = MARK[s[i]]; if (m) { o += m[0]; if (+m[1]) t = +m[1]; } else o += s[i]; } return [o, t]; }
var ZHI = 'b c ch d f g h j k l m n p q r s sh t w x y z zh'.split(' '), isI = {}; ZHI.forEach(function (x) { isI[x] = 1; });
var ZHF = {}, ZHN = []; for (var zi = 72; zi < TOK.length; zi++) { var zt = TOK[zi]; if (zt === 'hm' || zt === 'ḿ' || zt === 'ń' || zt === 'ň' || zt === 'ǹ') continue; ZHN.push(zt); if (!isI[zt]) { var zu = untone(zt); (ZHF[zu[0]] || (ZHF[zu[0]] = []))[zu[1]] = zt; } }
var ZH = inventory(ZHN, function (x) { return [ID[x]]; });
/* ---------------------------------------------------------------- what is often said instead */
var NEAR = { TH: 'T S F D', DH: 'D Z T V L', S: 'SH Z TH', SH: 'S CH', Z: 'S JH D', ZH: 'SH Z JH S', CH: 'SH T JH S', JH: 'CH Z D Y ZH', V: 'F W B Y', F: 'P V', W: 'V', P: 'B F', B: 'P V', T: 'D CH TH K', D: 'T DH', K: 'G T', G: 'K', L: 'N R W', N: 'L NG M', NG: 'N K', M: 'N', R: 'Z L W', Y: 'JH Z', HH: 'K',
  IY: 'IH', IH: 'IY EH AH', EH: 'AE EY IH', AE: 'EH AA AH', AA: 'AH AO OW', AO: 'OW AA', AH: 'AA AO EH', UH: 'UW AH', UW: 'UH', EY: 'EH IY AE', AY: 'AA EY IH', OW: 'AO AA AH AW', AW: 'AA OW AO', OY: 'AO', ER: 'AH AO EH AA' };
Object.keys(NEAR).forEach(function (k) { NEAR[k] = NEAR[k].split(' '); });
var BATH = {}; "class glass pass fast last past ask bath path half can't answer after dance chance plant castle laugh aunt branch demand example afternoon classroom master rather staff grass basket".split(' ').forEach(function (w) { BATH[w] = 1; });
var WEAKT = {}; "and don't can't won't isn't didn't doesn't wasn't aren't weren't haven't hasn't couldn't wouldn't shouldn't want just most last must next".split(' ').forEach(function (w) { WEAKT[w] = 1; });
/** other normal ways to say sound k of pronunciation p (American, British, weak forms): [unit, cost] */
function accept(p, k, w, nextWord) {
  var b = base(p[k]), st = p[k].slice(-1), pr = k ? base(p[k - 1]) : '', nx = k + 1 < p.length ? base(p[k + 1]) : '', o = [], end = k === p.length - 1;
  if (b === 'T' && (isV[pr] || pr === 'R' || pr === 'N' || pr === 'L') && isV[nx]) o.push(['D', 0]);
  if (b === 'T' && end) o.push(['D', .4]); if (b === 'D' && end) o.push(['T', .6]);
  if (b === 'AA') o.push(['AO', 0]); if (b === 'AO') o.push(['AA', 0]);
  if (b === 'ER') o.push(['AH', .3], ['AA', .8]);
  if (st === '0') { if (/^(AH|IH|EH|AE|UH|IY|OW|UW|AO|AA)$/.test(b)) o.push(['AH', 0], ['IH', 0], ['UH', 0]); if (b === 'IH' || (b === 'AH' && !end)) o.push(['IY', .3], ['EH', .3]); if (b === 'UH') o.push(['UW', 0]); if (b === 'AH') o.push(['AE', .5], ['AA', .5]); }
  if (b === 'AE' && BATH[w]) o.push(['AA', 0]);
  if (b === 'W' && w.slice(0, 2) === 'wh') o.push(['HH', .3]);
  if (nx === 'R') { if (b === 'IY') o.push(['IH', 0]); if (b === 'IH') o.push(['IY', 0]); if (b === 'EH') o.push(['AE', 0], ['EY', 0]); if (b === 'AE') o.push(['EH', 0]); if (b === 'UH') o.push(['AO', 0], ['UW', 0]); if (b === 'AO') o.push(['OW', 0], ['UH', .3]); if (b === 'AA') o.push(['AH', .6]); }
  if (nx === 'L') { if (b === 'IY') o.push(['IH', .4]); if (b === 'UW') o.push(['UH', .4]); if (b === 'OW') o.push(['AO', .4]); }
  if (b === 'NG' && (nx === 'K' || nx === 'G')) o.push(['N', .2]);
  if (b === 'N' && (nx === 'K' || nx === 'G')) o.push(['NG', 0]);
  if (b === 'S' && end && 0) o.push(['Z', 0]);
  if (b === 'Z' && end) o.push(['S', p.length > 2 && !isV[pr] ? .2 : .9]);          // "names", "hands": a soft s is heard from natives too
  return o;
}
/** sounds that natives leave out as well */
function dropOk(p, k, w, nw) { var b = base(p[k]), pr = k ? base(p[k - 1]) : '', nx = k + 1 < p.length ? base(p[k + 1]) : '', end = k === p.length - 1;
  if (b === 'R' && isV[pr] && !isV[nx]) return true; if (b === 'Y' && nx === 'UW' && k) return true;
  if ((b === 'T' || b === 'D') && end && (pr === 'N' || pr === 'S') && WEAKT[w]) return true;
  if (b === 'HH' && /^(he|his|him|her|have|has|had)$/.test(w)) return true;
  if (b === 'T' && pr === 'N' && isV[nx]) return true;                               // "twenty", "internet"
  if (end && nw && !isV[b]) { if (nw === b || SAME[b] === nw || (SAME[nw] === b)) return true; if (/^[TDPBKG]$/.test(b) && !isV[nw]) return 2; }   // "want to", "good day": one sound for two
  return false; }
var SAME = { T: 'D', D: 'T', S: 'SH', Z: 'S', DH: 'D', TH: 'DH', K: 'G', P: 'B', F: 'V', V: 'F' };
var COST = { near: 1.0, far: 3.4, del: 3.0, delc: 1.0, delv: 3.6, ins: 4.0, insv: 2.6, skip: 4.5, skipn: 1.0, tone: 1.2, dok: .4, dok2: 1.3, gar: 3.6, beam: 13, max: 70 };
/* ---------------------------------------------------------------- the network of one sentence */
function Net() { this.arc = []; this.eps = []; this.pos = []; this.gar = []; this.word = []; this.at = []; }
Net.prototype.node = function (w) { this.arc.push([]); this.eps.push([]); this.gar.push(0); this.at.push(w); return this.arc.length - 1; };
/** words: [{w:'think', v:[['TH','IH1','NG','K'], …]}] */
function netEn(words, C, U) {
  var G = new Net(), a = G.node(-1); G.gar[a] = 1; G.start = a; G.lang = 'en';
  words.forEach(function (W, wi) {
    if (W.w === '*') { var sl = G.node(wi), z = G.node(wi); G.word.push({ w: '*', v: [[]], pos: [[]] }); G.arc[a].push({ u: -3, to: sl, c: .6, pi: -1, tag: 9 }); G.gar[sl] = 2; G.eps[sl].push({ to: z, c: 0, pi: -1, tag: 9 }); G.gar[z] = 1; a = z; return; }
    var ends = [], first = a, lw = W.w.toLowerCase(), nw = words[wi + 1] && words[wi + 1].v[0] && words[wi + 1].v[0].length ? base(words[wi + 1].v[0][0]) : '', wd = { w: W.w, v: W.v, pos: [] }; G.word.push(wd);
    W.v.forEach(function (p, vi) { var cur = first, list = []; wd.pos.push(list);
      p.forEach(function (x, k) { var b = base(x), last = k === p.length - 1, nx = last ? -1 : G.node(wi), pi = G.pos.length, seen = {}; G.pos.push({ w: wi, v: vi, k: k, ph: x, b: b }); list.push(pi);
        var add = function (q, c, tag) { if (seen[q]) return; seen[q] = 1; var ar = { u: U.at[q], to: nx, c: c, pi: pi, tag: tag }; G.arc[cur].push(ar); if (last) ends.push(ar); };
        add(b, 0, 1); accept(p, k, lw).forEach(function (q) { add(q[0], q[1], 1); }); (NEAR[b] || []).forEach(function (q, i) { add(q, C.near + (i > 1 ? .5 : 0), 2); });
        var far = { u: -1, to: nx, c: C.far, pi: pi, tag: 2, not: seen, con: !isV[b] }; G.arc[cur].push(far); if (last) ends.push(far);
        var pr = k ? base(p[k - 1]) : '', nn = last ? '' : base(p[k + 1]), dc = isV[b] ? C.delv : (last || !isV[pr] && k || nn && !isV[nn]) ? C.delc : C.del, ok = dropOk(p, k, lw, nw), e = { to: nx, c: ok === 2 ? C.dok2 : ok ? C.dok : dc, pi: pi, tag: ok ? 4 : 3 }; G.eps[cur].push(e); if (last) ends.push(e);
        if (k) G.arc[cur].push({ u: -2, to: cur, c: C.ins, cv: !isV[b] && !isV[pr] ? C.insv : C.ins, pi: pi, tag: 5 });
        cur = nx; }); });
    var end = G.node(wi); ends.forEach(function (x) { x.to = end; }); G.eps[first].push({ to: end, c: C.skip + C.skipn * W.v[0].length, pi: wi, tag: 6 }); G.gar[end] = 1; a = end; });
  G.end = a; return G;
}
/** 'xuésheng' -> [['x','ué'],['sh','eng']] */
function syl(p) { p = p.toLowerCase().replace(/[’\s.,!?;:]/g, "'"); var fin = {}; for (var k in ZHF) for (var t in ZHF[k]) fin[ZHF[k][t]] = 1; ['er', 'r'].forEach(function (x) { fin[x] = 1; });
  var go = function (i) { while (p[i] === "'" || p[i] === '-') i++; if (i >= p.length) return []; var ini = ['zh', 'ch', 'sh'].indexOf(p.substr(i, 2)) >= 0 ? p.substr(i, 2) : 'bpmfdtnlgkhjqxrzcsyw'.indexOf(p[i]) >= 0 ? p[i] : ''; if (ini === 'r' && i > 0 && (i === p.length - 1 || p[i + 1] === "'")) { var q0 = go(i + 1); return q0 ? [['r']].concat(q0) : null; }
    for (var L = 4; L > 0; L--) { var f = p.substr(i + ini.length, L); if (f.length < L || !fin[f] || f === 'r') continue; var q = go(i + ini.length + L); if (q && !(q.length && !isI[q[0][0]] && p[i + ini.length + L] !== "'" && L > 1 && /[ng]$/.test(f))) return [ini ? [ini, f] : [f]].concat(q); } return null; };
  return go(0); }
/* Chinese: a word is a list of syllables [initial, final with tone] */
var ZNEAR = { zh: 'z j ch', ch: 'c q zh', sh: 's x', z: 'zh c', c: 'ch z', s: 'sh x', j: 'zh z q', q: 'ch c j', x: 'sh s', r: 'l y', l: 'n r', n: 'l', b: 'p', p: 'b', d: 't', t: 'd', g: 'k', k: 'g h', h: 'k', f: 'h', w: 'h', y: 'r' }, ZFIN = { an: 'ang en', ang: 'an', en: 'eng an', eng: 'en ong', in: 'ing', ing: 'in', ian: 'iang an', iang: 'ian', uan: 'uang an', uang: 'uan ang', un: 'uan en', ong: 'eng ou', iong: 'ong', e: 'o a', o: 'uo e', uo: 'o ou', ou: 'uo o', ie: 'ei e', ue: 'ie', ei: 'e ui', ui: 'ei', iu: 'ou', ao: 'ou iao', iao: 'ao', ai: 'ei uai', ia: 'a', ua: 'a', i: 'e', u: 'v ou', v: 'u i', a: 'e ia' };
function zf(b, t) { var r = ZHF[b]; return r ? r[t] || null : null; }
function netZh(words, C, U) {
  var G = new Net(), a = G.node(-1); G.gar[a] = 1; G.start = a; G.lang = 'zh';
  var tones = []; words.forEach(function (W) { if (W.v) W.v[0].forEach(function (x) { if (!isI[x] || x === 'r' && 0) tones.push(untone(x)[1]); }); }); var ti = 0;
  words.forEach(function (W, wi) {
    if (W.w === '*') { var sl = G.node(wi), z = G.node(wi); G.word.push({ w: '*', v: [[]], pos: [[]] }); G.arc[a].push({ u: -3, to: sl, c: .6, pi: -1, tag: 9 }); G.gar[sl] = 2; G.eps[sl].push({ to: z, c: 0, pi: -1, tag: 9 }); G.gar[z] = 1; a = z; return; }
    var first = a, cur = a, wd = { w: W.w, v: W.v, pos: [[]] }, n = 0; G.word.push(wd); var P = W.v[0], sy = 0;
    P.forEach(function (x, k) { var pi = G.pos.length, er = x === 'r' && k > 0 && (k === P.length - 1 || isI[P[k + 1]]), ini = isI[x], u = untone(x), seen = {}, t = u[1], nt = 0; n++; G.pos.push({ w: wi, v: 0, k: k, ph: x, b: ini ? x : u[0], t: ini ? -1 : t }); wd.pos[0].push(pi); var L = [], nx;
      var add = function (q, c, tag) { if (!q || seen[q] || U.at[q] === undefined) return; seen[q] = 1; var ar = { u: U.at[q], to: 0, c: c, pi: pi, tag: tag }; G.arc[cur].push(ar); L.push(ar); };
      add(x, 0, 1); if (!ini) { nt = tones[++ti]; sy++; }
      if (er) ['er', 'ér', 'ěr', 'èr'].forEach(function (q) { add(q, .1, 1); });
      else if (ini) (ZNEAR[x] || '').split(' ').forEach(function (q) { add(q, C.near, 2); });
      else { var one = W.w === '一' || W.w === '不', s0; if (t === 0 || one) for (s0 = 0; s0 < 5; s0++) add(zf(u[0], s0), t === 0 ? .15 : .4, 1); if (sy > 1) add(zf(u[0], 0), .5, 1); if (t === 3) { add(zf(u[0], 2), nt === 3 ? 0 : 1.2, nt === 3 ? 1 : 7); if (P.length > 2 || words.length > 1) add(zf(u[0], 0), .8, 1); } if (W.w === '谁' || W.w === '誰') add('uí', 0, 1); if (u[0] === 'er') { add('ér', .1, 1); add('r', .3, 1); }
        for (var s = 0; s < 5; s++) add(zf(u[0], s), C.tone, 7); (ZFIN[u[0]] || '').split(' ').forEach(function (q) { add(zf(q, t), C.near, 2); }); }
      var far = { u: -1, to: 0, c: C.far, pi: pi, tag: 2, not: seen, con: !!ini }; G.arc[cur].push(far); L.push(far); var e = { to: 0, c: er ? C.dok : ini ? C.del : C.delv, pi: pi, tag: er ? 4 : 3 }; G.eps[cur].push(e); L.push(e);
      if (k) G.arc[cur].push({ u: -2, to: cur, c: C.ins, cv: C.ins, pi: pi, tag: 5 }); nx = G.node(wi); L.forEach(function (z) { z.to = nx; }); cur = nx; });
    G.eps[first].push({ to: cur, c: C.skip + C.skipn * n, pi: wi, tag: 6 }); G.gar[cur] = 1; a = cur; });
  G.end = a; return G;
}
/* ---------------------------------------------------------------- listening while the sound comes in */
function Look(T, G, U, l, C) { this.T = T; this.G = G; this.U = U; this.l = l; this.C = C; this.f = []; this.nd = []; this.aF = []; this.aT = []; this.aW = []; this.aG = []; this.aX = []; this.t = 0; this.cur = null; this.best = G.start; this.sc = 0; this.go(); }
Look.prototype.go = function () { var bk = {}; bk[this.G.start] = [{ c: 0, f: 0, i: -1, n: this.G.start }]; this.cur = this.close(bk, 1e9); };
/** finishes one group of states: from low to high node, follow the "left out" arcs, throw away the hopeless */
Look.prototype.close = function (bk, beam) { var G = this.G, C = this.C, mx = -1e9, out = [], k; for (k in bk) bk[k].forEach(function (s) { if (s.f > mx) mx = s.f; }); var lim = mx - beam;
  for (var n = 0; n < G.arc.length; n++) { var L = bk[n]; if (!L) continue; for (var i = 0; i < L.length; i++) { var s = L[i]; if (s.f < lim) { s.i = -1; continue; } s.i = this.f.length; this.f.push(s.f); this.nd.push(n); out.push(s);
      for (var j = 0; j < G.eps[n].length; j++) { var e = G.eps[n][j], f = s.f - e.c; if (f < lim) continue; var q = this.put(bk, e.to, s.c, f); this.aF.push(s.i); this.aT.push(q); this.aW.push(-e.c); this.aG.push(e); this.aX.push(-1); } } }
  return out; };
Look.prototype.put = function (bk, n, c, f) { var L = bk[n] || (bk[n] = []); for (var i = 0; i < L.length; i++) if (L[i].c === c) { L[i].f = ladd(L[i].f, f); return L[i]; } var s = { c: c, f: f, i: -1, n: n }; L.push(s); return s; };
/** scores of all sounds at one moment, given the two sounds before */
Look.prototype.see = function (t, c, memo) { var r = memo[c]; if (r) return r; var U = this.U, o = this.T.joint(this.l, t, c / 263 | 0, c % 263), P = new Float32Array(U.n), A = new Int16Array(U.n), S = new Float32Array(U.n), top = [-1, -1, -1, -1], tv = [-1e9, -1e9, -1e9, -1e9];
  for (var u = 0; u < U.n; u++) { var ps = U.pos[u], m = o[ps[0]], b = ps[0], s = m; if (ps.length > 1) { for (var i = 1; i < ps.length; i++) { var v = o[ps[i]]; s = ladd(s, v); if (v > m) { m = v; b = ps[i]; } } S[u] = 1 - EX(o[ps[0]] - s); } P[u] = s; A[u] = U.keep[b]; for (var q = 0; q < 4; q++) if (s > tv[q]) { tv.splice(q, 0, s); top.splice(q, 0, u); tv.length = top.length = 4; break; } }
  return memo[c] = { bl: o[0], P: P, A: A, S: S, top: top }; };
Look.prototype.step = function () { var G = this.G, C = this.C, U = this.U, t = this.t++, memo = {}, S = this.cur, nextL = {}, me = this;
  for (var r = 0; r < 3 && S.length; r++) { var bk = {}, mx = -1e9, i, any = false; for (i = 0; i < S.length; i++) if (S[i].f > mx) mx = S[i].f; var lim = mx - C.beam;
    for (i = 0; i < S.length; i++) { var s = S[i], e = this.see(t, s.c, memo), n = s.n; 
      var w = e.bl, q = this.put(nextL, n, s.c, s.f + w); this.aF.push(s.i); this.aT.push(q); this.aW.push(w); this.aG.push(null); this.aX.push(-1);
      if (r === 2) continue; var c2 = (s.c % 263) * 263;
      var go = function (u, to, cost, g) { var lw = e.P[u] - cost; if (s.f + lw < lim) return; any = true; var z = me.put(bk, to, c2 + e.A[u], s.f + lw); me.aF.push(s.i); me.aT.push(z); me.aW.push(lw); me.aG.push(g); me.aX.push(u); };
      var A = G.arc[n]; for (var a = 0; a < A.length; a++) { var g = A[a]; if (g.u >= 0) go(g.u, g.to, g.c, g); else for (var k = 0; k < 4; k++) { var u = e.top[k]; if (g.u === -3) go(u, g.to, g.c, g); else if (g.u === -1) { if (!g.not[U.name[u]]) go(u, g.to, g.c, g); } else go(u, g.to, G.lang === 'en' && isV[U.name[u]] ? g.cv : g.c, g); } }
      if (G.gar[n]) for (var k2 = 0; k2 < 4; k2++) go(e.top[k2], n, G.gar[n] === 2 ? .5 : C.gar, { tag: G.gar[n] === 2 ? 9 : 8, pi: n }); }
    if (!any) break; S = this.close(bk, C.beam); if (S.length > C.max) { var v = S.map(function (x) { return x.f; }).sort(function (x, y) { return y - x; })[C.max]; S = S.filter(function (x) { return x.f > v; }); } }
  // the states that wait for the next moment
  var N = [], m2 = -1e9, k3; for (k3 in nextL) nextL[k3].forEach(function (x) { if (x.f > m2) m2 = x.f; }); 
  for (var n2 = 0; n2 < G.arc.length; n2++) { var L = nextL[n2]; if (L) for (var j = 0; j < L.length; j++) if (L[j].f > m2 - C.beam) N.push(L[j]); }
  if (N.length > C.max) { var th = N.map(function (x) { return x.f; }).sort(function (x, y) { return y - x; })[C.max]; N = N.filter(function (x) { return x.f > th; }); }
  var bs = null; for (var z2 = 0; z2 < N.length; z2++) { var x2 = N[z2]; x2.i = this.f.length; this.f.push(x2.f); this.nd.push(x2.n); if (!bs || x2.f > bs.f) bs = x2; } this.cur = N; if (bs) { this.best = bs.n; this.sc = bs.f; } };
/** the reader stopped early: what is left counts as not said */
Look.prototype.seal = function () { var bk = {}, me = this; this.cur.forEach(function (s) { var z = { c: s.c, f: s.f, i: -1, n: s.n }; (bk[s.n] || (bk[s.n] = [])).push(z); me.aF.push(s.i); me.aT.push(z); me.aW.push(0); me.aG.push(null); me.aX.push(-1); }); this.cur = this.close(bk, 1e9); };
/** probability of every way to say every sound */
Look.prototype.finish = function () { var G = this.G, n = this.f.length, B = new Float64Array(n).fill(-1e18), tot = -1e18, i, me = this, pos = G.pos.map(function () { return { ok: 0, dok: 0, del: 0, sub: {}, tone: {}, ins: {}, t: 0, m: 0, st: 0, t0: 1e9 }; }), skip = G.word.map(function () { return 0; }), gar = {};
  this.seal(); n = this.f.length; B = new Float64Array(n).fill(-1e18); this.cur.forEach(function (s) { if (s.n === G.end) { B[s.i] = 0; tot = ladd(tot, s.f); } }); if (tot < -1e17) return null;
  // moment of each state: count the waiting groups
  var F = this.aF, T = this.aT, W = this.aW, Q = this.aG, X = this.aX, U = this.U;
  if (!this.tm) this.tm = null; for (i = F.length - 1; i >= 0; i--) { var b = T[i].i; if (b < 0 || B[b] < -1e17) continue; var v = W[i] + B[b], a = F[i]; B[a] = B[a] < -1e17 ? v : ladd(B[a], v); }
  for (i = 0; i < F.length; i++) { var g = Q[i]; if (!g) continue; b = T[i].i; if (b < 0 || B[b] < -1e17) continue; var p = EX(Math.min(0, this.f[F[i]] + W[i] + B[b] - tot)); if (p < 1e-4) continue;
    if (g.tag === 9) continue; if (g.tag === 6) { skip[g.pi] += p; continue; } if (g.tag === 8) { var nm = U.name[X[i]]; gar[g.pi] = gar[g.pi] || {}; gar[g.pi][nm] = (gar[g.pi][nm] || 0) + p; continue; }
    var o = pos[g.pi]; if (g.tag === 3) o.del += p; else if (g.tag === 4) o.dok += p; else { var u = U.name[X[i]]; if (g.tag === 5) o.ins[u] = (o.ins[u] || 0) + p; else { o.m += p; o.t += p * this.when(F[i]); if (g.tag === 1) { o.ok += p; } else if (g.tag === 7) o.tone[u] = (o.tone[u] || 0) + p; else o.sub[u] = (o.sub[u] || 0) + p; } } }
  return { ll: tot, pos: pos, skip: skip, gar: gar }; };
Look.prototype.when = function (i) { var M = this.mark; if (!M) return 0; var lo = 0, hi = M.length - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (M[m] <= i) lo = m; else hi = m - 1; } return lo; };
/* ---------------------------------------------------------------- the engine */
function Tai(X) { this.X = X; var k = new Int32Array(X.memory.buffer, X.ktmp(), 264), me = this; [EN, ZH].forEach(function (U, l) { k.set(U.keep); X.keep(l, U.keep.length); }); this.n = 0; }
Tai.make = function (wasm, model) { return WebAssembly.instantiate(wasm, {}).then(function (m) { var X = (m.instance || m).exports; if (model.byteLength > X.raw_size()) throw new Error('model'); new Uint8Array(X.memory.buffer).set(new Uint8Array(model.buffer || model, model.byteOffset || 0, model.byteLength), X.raw()); if (X.load() < 1) throw new Error('model'); return new Tai(X); }); };
Tai.prototype.joint = function (l, t, a, b) { return new Float32Array(this.X.memory.buffer, this.X.joint(l, t, a, b), 200); };
Tai.prototype.start = function (words, lang, C) { this.X.reset(); this.n = 0; this.len = 0; this.C = Object.assign({}, COST, C || {}); this.lang = lang; var U = lang === 'zh' ? ZH : EN; this.look = words && words.length ? new Look(this, (lang === 'zh' ? netZh : netEn)(words, this.C, U), U, lang === 'zh' ? 1 : 0, this.C) : null; if (this.look) this.look.mark = []; this.add(new Float32Array(2400)); };
Tai.prototype.add = function (a) { for (var k = 0; k < a.length; k += 1600) { var c = a.subarray(k, k + 1600), r = this.X.room(); if (r < c.length) return this.n; new Float32Array(this.X.memory.buffer, this.X.pcm(), c.length).set(c); this.n = this.X.feed(c.length); this.len += c.length; } if (this.look) while (this.look.t < this.n) { this.look.mark.push(this.look.f.length - this.look.cur.length); this.look.step(); } return this.n; };
/** how far the reader has come: index of the word being read now (-1 = not started) and whether the end was reached */
Tai.prototype.where = function () { var L = this.look, G = L.G; return { word: G.at[L.best], end: L.best === G.end, n: G.word.length }; };
Tai.prototype.finish = function () { this.add(new Float32Array(9600)); return this.look ? this.look.finish() : null; };
/* ---------------------------------------------------------------- what the numbers mean for the reader */
var top1 = function (o) { var b = '', m = 0; for (var k in o) if (o[k] > m) { m = o[k]; b = k; } return [b, m]; };
/** -> [{w, skip, ph:[{ph, ok 0..1, as:'S'|'' (left out)|null, plus:'AH'|null, tone, t (seconds)}]}] */
Tai.prototype.result = function () { var r = this.finish(); return r ? this.verdict(r, this.look) : null; };
Tai.prototype.verdict = function (r, look) { var G = look.G;
  return { ll: r.ll / Math.max(1, this.n), n: this.n, gar: r.gar, words: G.word.map(function (W, wi) { var best = 0, bm = -1; W.pos.forEach(function (L, v) { var m = 0; L.forEach(function (p) { var o = r.pos[p]; m += o.m + o.del + o.dok; }); m /= L.length || 1; if (m > bm) { bm = m; best = v; } });
    var m = Math.max(bm, 1e-6); return { w: W.w, v: best, skip: r.skip[wi], ph: W.pos[best].map(function (p) { var o = r.pos[p], P = G.pos[p], s = top1(o.sub), tn = top1(o.tone), i = top1(o.ins), ok = (o.ok + o.dok) / m, d = o.del / m, a = null, tone = null; if (tn[1] > s[1] && tn[1] / m >= d) tone = tn[0]; else a = s[1] / m >= d ? s[0] : ''; return { ph: P.ph, b: P.b, ok: Math.min(1, ok), as: ok < .85 ? (tone ? null : a) : null, tone: ok < .85 ? tone : null, plus: i[1] / m > .4 ? i[0] : null, t: o.m > 1e-3 ? (o.t / o.m) * .04 - .15 : null }; }) }; }) }; };
/** the sounds without knowing the sentence */
Tai.prototype.free = function (lang) { var U = lang === 'zh' ? ZH : EN, l = lang === 'zh' ? 1 : 0, c1 = 0, c2 = 0, out = []; for (var t = 0; t < this.n; t++) for (var r = 0; r < 3; r++) { var o = this.joint(l, t, c1, c2), b = 0, m = o[0]; for (var i = 1; i < U.keep.length; i++) if (o[i] > m) { m = o[i]; b = i; } if (!b) break; c1 = c2; c2 = U.keep[b]; out.push([TOK[c2], t]); } return out; };
/* ---------------------------------------------------------------- any microphone rate -> 16 kHz */
function Resample(rate) { this.r = rate / 16000; this.b = new Float32Array(0); this.p = 0; var W = this.W = Math.ceil(16 * Math.max(1, this.r)), c = Math.min(1, 1 / this.r) * .94, N = 128, t = this.t = []; for (var f = 0; f <= N; f++) { var a = new Float32Array(2 * W), g = 0; for (var i = 0; i < 2 * W; i++) { var d = i - W + 1 - f / N, w = .5 + .5 * Math.cos(Math.PI * d / W); a[i] = (Math.abs(d) < 1e-9 ? c : Math.sin(Math.PI * c * d) / (Math.PI * d)) * w; g += a[i]; } for (i = 0; i < 2 * W; i++) a[i] /= g; t.push(a); } }
Resample.prototype.go = function (x) { if (this.r === 1) return x; var W = this.W, b = new Float32Array(this.b.length + x.length); b.set(this.b); b.set(x, this.b.length); var o = new Float32Array(Math.ceil(x.length / this.r) + 2), n = 0, p = this.p; while (Math.floor(p) + W < b.length) { var k = Math.floor(p), a = this.t[Math.round((p - k) * 128)], s = 0; for (var i = 0, j = k - W + 1; i < 2 * W; i++, j++) if (j >= 0) s += a[i] * b[j]; o[n++] = s; p += this.r; } var cut = Math.max(0, Math.floor(p) - W); this.b = b.slice(cut); this.p = p - cut; return o.subarray(0, n); };
/* ---------------------------------------------------------------- one listening: from the first sound to the verdict */
/** o = { lang, sets: [[{w, v}]], words: [{w, v}] (free talk: words to wait for), rate, max (ms), idle (ms) }; tell(type, data) */
function Session(T, o, tell) {
  this.T = T; this.o = o; this.tell = tell; this.rs = new Resample(o.rate || 48000); this.pcm = []; this.len = 0; this.gain = 6; this.peak = .02; this.floor = -50; this.fl = []; this.voice = 0; this.quiet = 0; this.first = -1; this.last = 0; this.over = false; this.acc = new Float32Array(0); this.zero = 0; this.lv = 0; this.lt = 0; this.pw = ''; this.max = (o.max || 12000) * 16; this.idle = (o.idle || 7000) * 16; this.hits = {}; this.c1 = this.c2 = 0; this.ph = []; this.ft = 0;
  T.start(null, o.lang, o.C); var l = o.lang === 'zh' ? 1 : 0, U = l ? ZH : EN, C = T.C, prep = function (w) { w = Object.assign({}, w); if (w.py) { var q = syl(w.py); w.v = q && q.length ? [[].concat.apply([], q)] : null; } return w; }, good = function (w) { return w.w === '*' || (w.v && w.v.length && w.v[0].length); }; if (o.words) this.o = Object.assign({}, o, { words: o.words.map(prep) }); this.sets = (o.sets || []).map(function (a) { return a.map(prep).filter(good); }); this.looks = this.sets.map(function (w) { var k = new Look(T, (l ? netZh : netEn)(w, C, U), U, l, C); k.mark = []; return k; }); this.l = l; this.U = U; }
Session.prototype.run = function (k) { while (k.t < this.T.n) { k.mark.push(k.f.length - k.cur.length); k.step(); } };
Session.prototype.push = function (x) { if (this.over) return; var y = this.rs.go(x); if (!y.length) return; var b = new Float32Array(this.acc.length + y.length); b.set(this.acc); b.set(y, this.acc.length); var i = 0; for (; i + 320 <= b.length; i += 320) this.block(b.subarray(i, i + 320)); this.acc = b.slice(i); this.think(); };
/** 20 ms: how loud, is somebody talking */
Session.prototype.block = function (b) { var s = 0, m = 0, i; for (i = 0; i < 320; i++) { var a = Math.abs(b[i]); if (a > m) m = a; s += b[i] * b[i]; } var db = 10 * Math.log10(s / 320 + 1e-10); if (m === 0) this.zero += 320; else this.zero = 0; if (m > this.peak) this.peak = m; else this.peak = Math.max(.012, this.peak * .9995); var g = Math.min(6, Math.max(1, .35 / this.peak)); if (g < this.gain) this.gain = g; else this.gain += (g - this.gain) * .01;
  this.fl.push(db); if (this.fl.length > 60) this.fl.shift(); if (this.len % 3200 === 0 || this.len < 8000) { var q = this.fl.slice().sort(function (x, y) { return x - y; }); this.floor = Math.max(-72, Math.min(-34, q[Math.floor(q.length * .15)])); }
  var on = db > Math.max(this.floor + 9, -54); this.run1 = on ? (this.run1 || 0) + 1 : 0; this.len += 320; if (this.run1 >= 3) { if (this.first < 0) { this.first = this.len - 960; this.tell('voice', {}); } this.voice += this.run1 === 3 ? 960 : 320; this.last = this.len; this.quiet = 0; } else this.quiet += 320;
  var c = new Float32Array(320); for (i = 0; i < 320; i++) c[i] = b[i] * this.gain; this.pcm.push(b.slice()); this.buf = this.buf || []; this.buf.push(c); this.lv = Math.max(this.lv * .8, Math.min(1, Math.max(0, (db + 52) / 40))); if (this.len - this.lt >= 960) { this.lt = this.len; this.tell('level', { v: Math.round(this.lv * 100) / 100, on: on }); } };
Session.prototype.feed = function () { var B = this.buf || [], n = B.length, a = new Float32Array(n * 320); for (var i = 0; i < n; i++) a.set(B[i], i * 320); this.buf = []; if (n) this.T.add(a); };
Session.prototype.think = function () { if (this.over) return; this.feed(); var T = this.T, me = this, best = null, i;
  this.looks.forEach(function (k) { me.run(k); }); this.looks.forEach(function (k, j) { if (!best || k.sc > best.sc) { best = k; best.j = j; } });
  if (best) { var G = best.G, w = G.at[best.best], end = best.best === G.end, key = best.j + '/' + w + '/' + end; if (key !== this.pw && this.first >= 0) { this.pw = key; this.tell('at', { set: best.j, word: w, end: end, n: G.word.length }); } this.end = end; this.far = G.word.length ? (w + 1) / G.word.length : 0; }
  if (this.o.words) this.spot();
  var q = this.quiet / 16; if (this.first < 0 && this.zero > 16000 * 3.5) { this.stop('mute'); return; } if (this.len >= this.max) { this.stop('max'); return; } if (this.first < 0) { if (this.len >= this.idle) this.stop('nospeech'); return; }
  if (this.o.words) { if (this.o.hush && q > this.o.hush) this.stop('quiet'); return; }
  if (this.voice > 16 * 120 && (this.end ? q > 520 : q > (this.far > .6 ? 1250 : 1900))) this.stop('quiet'); };
/** free talk: which of the waited words have been said */
Session.prototype.spot = function () { var T = this.T, l = this.l, U = this.U; for (; this.ft < T.n; this.ft++) for (var r = 0; r < 3; r++) { var o = T.joint(l, this.ft, this.c1, this.c2), b = 0, m = o[0]; for (var i = 1; i < U.keep.length; i++) if (o[i] > m) { m = o[i]; b = i; } if (!b) break; this.c1 = this.c2; this.c2 = U.keep[b]; var tk = TOK[this.c2]; this.ph.push([l ? zb(tk) : base(tk), this.ft]); if (l) (this.pt || (this.pt = [])).push([tk, this.ft]); }
  var P = this.ph, me = this; (this.o.words || []).forEach(function (w, j) { if (me.hits[j] || !w.v) return; var s = 0; w.v.forEach(function (v) { s = Math.max(s, l && v.length < 3 ? find(me.pt || [], v) - .22 : find(P, v.map(l ? zb : base), me.seen || 0)); }); if (s >= .74) { me.hits[j] = 1; me.tell('hit', { i: j, w: w.w, s: s }); } }); };
/** how well the sounds v can be found somewhere in the heard sounds (0..1) */
var KIND = {}; 'P B|T D|K G|F V|TH S T F|DH D Z|S SH Z|SH CH|JH CH ZH|L N|N NG M|R L|IY IH|EH AE EY|AA AO AH|AH IH UH EH|UW UH|OW AO|AY AA|AW AA|ER AH'.split('|').forEach(function (g) { g = g.split(' '); g.forEach(function (a) { g.forEach(function (b) { if (a !== b) (KIND[a] || (KIND[a] = {}))[b] = 1; }); }); });
/** Chinese: finals are compared without their tone, close sounds count for half */
var zb = function (x) { return isI[x] ? x : untone(x)[0]; }, ZF = {}; Object.keys(ZH.at).forEach(function (x) { if (!isI[x]) ZF[zb(x)] = 1; });
[ZNEAR, ZFIN].forEach(function (M) { Object.keys(M).forEach(function (a) { M[a].split(' ').forEach(function (b) { (KIND[a] || (KIND[a] = {}))[b] = 1; (KIND[b] || (KIND[b] = {}))[a] = 1; }); }); });
function find(P, v) { var n = v.length, best = -1e9, D = new Float32Array(n + 1); for (var i = 1; i <= n; i++) D[i] = -i * .8; for (var j = Math.max(0, P.length - 400); j < P.length; j++) { var h = P[j][0], pv = D[0]; D[0] = 0; for (i = 1; i <= n; i++) { var t = D[i], x = pv + (v[i - 1] === h ? 1 : KIND[v[i - 1]] && KIND[v[i - 1]][h] ? .55 : -.7); D[i] = Math.max(x, D[i] - .55, D[i - 1] - (i === n && !isV[v[i - 1]] && !ZF[v[i - 1]] ? .35 : .8)); pv = t; } if (D[n] > best) best = D[n]; } return best / n; }
Session.prototype.stop = function (why) { if (this.over) return; this.over = true; var me = this, T = this.T, out = { why: why, dur: Math.round(this.len / 16), voice: Math.round(this.voice / 16), peak: Math.round(this.peak * 1000) / 1000, gain: Math.round(this.gain * 10) / 10, floor: Math.round(this.floor) };
  if (this.first < 0 || this.voice < 16 * 90) { if (why !== 'mute') out.why = 'nospeech'; this.tell('end', out); return; }
  this.tell('think', {}); this.feed(); T.add(new Float32Array(9600)); var res = this.looks.map(function (k) { me.run(k); T.look = k; var r = k.finish(); return r ? T.verdict(r, k) : null; }), bi = -1, bf = -1; T.look = null;
  /* fits: how well the expected sounds were said; cov: how much of what was heard belongs to the sentence */
  out.cov = []; out.fits = res.map(function (r, i) { if (!r) { out.cov.push(0); return 0; } var a = 0, n = 0, m = 0, g = 0, st = 1; r.words.forEach(function (w) { if (w.w === '*') st = .92; w.ph.forEach(function (p) { n++; a += p.ok; if (p.as !== '') m++; }); }); for (var k in r.gar) for (var q in r.gar[k]) g += r.gar[k][q];
    var f = n ? a / n : 0, c = m / Math.max(1, m + g); out.cov.push(r2(c)); if (f * c * st > bf) { bf = f * c * st; bi = i; } return r2(f); });
  out.set = bi; out.r = bi >= 0 ? slim(res[bi], this.sets[bi]) : null; out.said = this.said(); if (this.o.words) { this.spot(); out.hits = Object.keys(this.hits).map(Number); }
  var a0 = Math.max(0, this.first - 4000), a1 = Math.min(this.len, this.last + 5600), n = Math.max(0, a1 - a0), w = new Int16Array(n), g = Math.min(8, Math.max(1, .7 / this.peak)); for (var i = 0; i < n; i++) { var k = a0 + i, v = this.pcm[k / 320 | 0][k % 320] * g; w[i] = Math.max(-1, Math.min(1, v)) * 32767; } out.from = a0 / 16000; out.wav = wav(w, 16000);
  if (this.o.words) out.pace = pace(this.ph, this.voice / 16000); this.tell('end', out); };
var r2 = function (x) { return x == null ? null : Math.round(x * 100) / 100; };
function slim(r, set) { return { ll: r2(r.ll), words: r.words.map(function (w, i) { return { w: w.w, d: set[i] && set[i].d != null ? set[i].d : i, v: w.v, skip: r2(w.skip), ph: w.ph.map(function (p) { var o = { ph: p.ph, ok: r2(p.ok) }; if (p.as != null) o.as = p.as; if (p.tone) o.tone = p.tone; if (p.plus) o.plus = p.plus; if (p.t != null) o.t = r2(p.t); return o; }) }; }) }; }
Session.prototype.said = function () { var a = this.o.words ? this.ph.map(function (x) { return x[0]; }) : this.T.free(this.o.lang).map(function (x) { return x[0]; }); return a.slice(0, 160).join(' '); };
function pace(P, sec) { var v = 0; P.forEach(function (x) { if (isV[x[0]] || ZF[x[0]]) v++; }); return { syl: v, sec: Math.round(sec * 10) / 10, rate: sec > .5 ? Math.round(v / sec * 10) / 10 : 0 }; }
function wav(w, rate) { var b = new ArrayBuffer(44 + w.length * 2), d = new DataView(b), t = function (p, s) { for (var i = 0; i < s.length; i++) d.setUint8(p + i, s.charCodeAt(i)); }; t(0, 'RIFF'); d.setUint32(4, 36 + w.length * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, w.length * 2, true); new Int16Array(b, 44).set(w); return b; }
/* ---------------------------------------------------------------- loading: small program + what it has learned, kept on the device */
var SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
function get(url, ver) { var key = url + '?v=' + ver, net = function () { return fetch(key).then(function (r) { if (!r.ok) throw new Error('net'); return r; }); }; if (typeof caches === 'undefined') return net().then(function (r) { return r.arrayBuffer(); }); return caches.open('tlf-tai').then(function (c) { return c.match(key).then(function (m) { if (m) return m.arrayBuffer(); return net().then(function (r) { var k = r.clone(); return r.arrayBuffer().then(function (b) { return c.put(key, k).then(function () { return c.keys(); }).then(function (q) { q.forEach(function (x) { if (x.url.indexOf('?v=' + ver) < 0) c.delete(x); }); }).catch(function () {}).then(function () { return b; }); }); }); }); }, function () { return net().then(function (r) { return r.arrayBuffer(); }); }); }
function load(dir, ver) { var s = false; try { s = WebAssembly.validate(SIMD); } catch (e) { s = false; } return Promise.all([get(dir + (s ? 'tai.wasm' : 'tai0.wasm'), ver), get(dir + 'tai.bin', ver)]).then(function (a) { return Tai.make(a[0], new Uint8Array(a[1])); }).then(function (t) { t.simd = s; return t; }); }
/** the same conversation in a worker or on the page: send(msg) in, tell(msg, transfer) out */
function Desk(tell) { var T = null, S = null, p = null; return function (d) {
  if (d.k === 'load') { if (!p) { var t0 = Date.now(); p = load(d.dir, d.ver).then(function (t) { T = t; tell({ k: 'load', ok: 1, ms: Date.now() - t0, simd: t.simd ? 1 : 0 }); return t; }, function (e) { p = null; tell({ k: 'load', ok: 0, msg: String(e && e.message || e).slice(0, 120) }); }); } else if (T) tell({ k: 'load', ok: 1, ms: 0, simd: T.simd ? 1 : 0 }); return p; }
  if (d.k === 'start') { if (!T) { tell({ k: 'end', id: d.id, d: { why: 'engine' } }); return; } try { S = new Session(T, d.o, function (t, x) { var m = { k: t, id: d.id, d: x }; tell(m, x && x.wav ? [x.wav] : []); }); S.id = d.id; } catch (e) { S = null; tell({ k: 'end', id: d.id, d: { why: 'engine', msg: String(e && e.message || e).slice(0, 160) } }); } return; }
  if (d.k === 'pcm') { if (S && S.id === d.id) try { S.push(d.b); } catch (e) { S = null; tell({ k: 'end', id: d.id, d: { why: 'engine', msg: String(e && e.message || e).slice(0, 160) } }); } return; }
  if (d.k === 'stop') { if (S && S.id === d.id) S.stop('hand'); return; }
  if (d.k === 'drop') S = null; }; }
var API = { Tai: Tai, Session: Session, Desk: Desk, Resample: Resample, find: find, load: load, wav: wav, COST: COST, EN: EN, ZH: ZH, base: base, isV: isV, untone: untone, zf: zf, isI: isI, syl: syl, VOW: VOW, CON: CON };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) { var desk = Desk(function (m, tr) { root.postMessage(m, tr || []); }); root.onmessage = function (e) { desk(e.data || {}); }; }
else root.TLFTai = API;
})(typeof self !== 'undefined' ? self : this);
