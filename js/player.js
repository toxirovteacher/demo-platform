/* Platform · player: lessons (exact article text), term cards, exercises, mock exam mode.
   Content is fetched after sign-in, shown with a name + ID watermark, and copying is blocked. */
(function () {
'use strict';
const { h, fill, icon, rpc, S, LS } = M;
const tok = () => M.sTok();
S.mat = S.mat || {};
let stops = [];
const prevStop = M.stopAll;
M.stopAll = () => { stops.forEach((f) => { try { f(); } catch (e) {} }); stops = []; if (prevStop) prevStop(); };

async function material(id) {
  if (S.mat[id] && Date.now() - S.mat[id]._at < 10 * 60e3) return S.mat[id];
  const m = await rpc('s_material', { p_token: tok(), p_material: id }); m._at = Date.now(); S.mat[id] = m; return m;
}

/* ------------------------------------------------------------ protection + reading tools */
function protect(el, who) {
  ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'].forEach((ev) => el.addEventListener(ev, (e) => {
    const t = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    if (!t || !t.closest('input,textarea')) e.preventDefault();
  }));
  if (who) el.append(watermark(who));
  return el;
}
function watermark(who) {
  const t = `${who.name} · ${who.id} · `.repeat(8);
  const wm = h('div', { class: 'wm', 'aria-hidden': 'true' });
  for (let i = 0; i < 14; i++) wm.append(h('div', { style: `top:${i * 9 - 10}%` }, t));
  return wm;
}
const FS = () => Math.min(1.45, Math.max(.85, +(LS.get('fs') || 1)));
function fontTools(target) {
  const set = (d) => { const v = Math.round((FS() + d) * 100) / 100; LS.set('fs', String(Math.min(1.45, Math.max(.85, v)))); target.style.setProperty('--fs', FS()); M.snd('tap'); };
  target.style.setProperty('--fs', FS());
  return h('div', { class: 'ptools' }, h('button', { class: 'iconbtn', 'aria-label': 'Matnni kichraytirish', onclick: () => set(-.1) }, h('b', { style: 'font-size:14px' }, 'A−')),
    h('button', { class: 'iconbtn', 'aria-label': 'Matnni kattalashtirish', onclick: () => set(.1) }, h('b', { style: 'font-size:18px' }, 'A+')));
}
/* ------------------------------------------------------------ highlighter: mark important words in law texts and questions
   One colour, whole words. Phone: hold a word ~0.4 s, slide, lift → «Belgilash». Computer: drag over the words or
   double-click one. Tap / click a highlight → «O‘chirish» or «Hammasini o‘chirish». The copy protection stays on (no
   browser selection, no copy menu). Kept on this device per student and section; a block whose text changed loses its
   marks. Uses the browser's Custom Highlight API; where it is missing, nothing is offered. */
const HL = (() => {
  const ON = typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight === 'function';
  const isW = (c) => !!c && /[\p{L}\p{N}'’‘ʻʼ-]/u.test(c);
  const NOGO = 'input, textarea, button, a, label, .opt, .badge, .wm';
  let C = null, sel = null, menu = null, hold = 0, sx = 0, sy = 0, dragging = false, moved = false;
  const hash = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
  const nodes = (b) => { const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.wm') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) }); const o = []; let n; while ((n = w.nextNode())) o.push(n); return o; };
  const textOf = (b) => nodes(b).map((n) => n.data).join('');
  const blocks = () => (C ? [...C.root.querySelectorAll(C.sel)] : []);
  const idOf = (b) => b.dataset.hlid || 'b' + blocks().indexOf(b);
  const data = () => LS.json('hl:' + C.key, {});
  const save = (d) => { if (Object.keys(d).length) LS.put('hl:' + C.key, d); else LS.del('hl:' + C.key); };
  const range = (b, s, e) => { const r = document.createRange(); let pos = 0, set = false; for (const n of nodes(b)) { const L = n.data.length;
    if (!set && s <= pos + L) { r.setStart(n, s - pos); set = true; } if (set && e <= pos + L) { r.setEnd(n, e - pos); return r; } pos += L; } return set ? r : null; };
  const offsetIn = (b, node, off) => { let pos = 0; for (const n of nodes(b)) { if (n === node) return pos + off; pos += n.data.length; } return -1; };
  const caret = (x, y) => {
    let r = null;
    if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (p) r = { node: p.offsetNode, off: p.offset }; }
    else if (document.caretRangeFromPoint) { const p = document.caretRangeFromPoint(x, y); if (p) r = { node: p.startContainer, off: p.startOffset }; }
    if (!r || r.node.nodeType !== 3) return null;
    const b = r.node.parentElement && r.node.parentElement.closest(C.sel);
    if (!b || !C.root.contains(b)) return null;
    const o = offsetIn(b, r.node, r.off); return o < 0 ? null : { b, o };
  };
  const word = (t, o) => { if (!isW(t[o]) && isW(t[o - 1])) o--; if (!isW(t[o])) return null; let s = o, e = o; while (s > 0 && isW(t[s - 1])) s--; while (e < t.length && isW(t[e])) e++; return [s, e]; };
  function paint() {
    if (!ON || !C) return;
    const d = data(), rs = [];
    for (const b of blocks()) { const x = d[idOf(b)]; if (!x) continue; if (x.t !== hash(textOf(b))) { delete d[idOf(b)]; continue; } for (const [s, e] of x.r) { const r = range(b, s, e); if (r) rs.push(r); } }
    CSS.highlights.set('dl-hl', new Highlight(...rs));
  }
  const showSel = () => { if (sel) { const r = range(sel.b, sel.s, sel.e); CSS.highlights.set('dl-hlsel', r ? new Highlight(r) : new Highlight()); } else CSS.highlights.delete('dl-hlsel'); };
  const closeMenu = () => { if (menu) { menu.remove(); menu = null; } };
  const drop = () => { sel = null; showSel(); closeMenu(); };
  function openMenu(r, items) {
    closeMenu();
    const box = r.getBoundingClientRect();
    menu = h('div', { class: 'hlmenu', role: 'menu' }, items.map(([t, f]) => h('button', { role: 'menuitem', onclick: (e) => { e.stopPropagation(); f(); closeMenu(); } }, t)));
    document.body.append(menu);
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    const x = Math.min(innerWidth - mw - 8, Math.max(8, box.left + box.width / 2 - mw / 2)), y = box.top > mh + 70 ? box.top - mh - 10 : box.bottom + 10;
    menu.style.left = x + 'px'; menu.style.top = Math.min(innerHeight - mh - 8, y) + 'px';
  }
  function mark() {
    const d = data(), id = idOf(sel.b), x = d[id] || { t: hash(textOf(sel.b)), r: [] };
    let rs = x.r.concat([[sel.s, sel.e]]).sort((a, b) => a[0] - b[0]); const out = [];
    for (const r of rs) { const l = out[out.length - 1]; if (l && r[0] <= l[1] + 1) l[1] = Math.max(l[1], r[1]); else out.push(r.slice()); }
    x.r = out; d[id] = x; save(d); LS.set('hlknown', '1');
    document.querySelectorAll('.hlhint').forEach((n) => n.remove());
    M.snd('tap'); M.vib(8); drop(); paint();
  }
  function select(b, a, o) {   // a, o: offsets of the first and the current word
    const t = textOf(b), w1 = word(t, a) || [a, a], w2 = word(t, o) || [o, o];
    sel = { b, s: Math.min(w1[0], w2[0]), e: Math.max(w1[1], w2[1]) }; if (sel.e <= sel.s) { sel = null; } showSel();
  }
  function hitMark(p) {
    const x = data()[idOf(p.b)]; if (!x) return null;
    const r = x.r.find(([s, e]) => p.o >= s && p.o < e); return r ? { id: idOf(p.b), r } : null;
  }
  function offerClear(p, hit) {
    const r = range(p.b, hit.r[0], hit.r[1]); if (!r) return;
    openMenu(r, [['O‘chirish', () => { const d = data(); d[hit.id].r = d[hit.id].r.filter((q) => q !== hit.r && !(q[0] === hit.r[0] && q[1] === hit.r[1])); if (!d[hit.id].r.length) delete d[hit.id]; save(d); paint(); M.snd('tap'); }],
      ['Hammasini o‘chirish', () => { save({}); paint(); M.snd('tap'); }]]);
  }
  const offerMark = () => { const r = sel && range(sel.b, sel.s, sel.e); if (r) openMenu(r, [['Belgilash', mark]]); };
  const startAt = (e) => !e.target.closest(NOGO) && C && C.root.contains(e.target);
  /* mouse */
  function md(e) { if (e.button !== 0 || !startAt(e)) return; closeMenu(); const p = caret(e.clientX, e.clientY); if (!p) { drop(); return; } dragging = p; moved = false; sx = e.clientX; sy = e.clientY; }
  function mm(e) { if (!dragging) return; if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) < 4) return; moved = true; const p = caret(e.clientX, e.clientY); if (p && p.b === dragging.b) select(p.b, dragging.o, p.o); }
  function mu(e) { const st = dragging; dragging = false; if (!st) return; if (moved && sel) { offerMark(); return; } drop(); const hit = hitMark(st); if (hit) offerClear(st, hit); void e; }
  function dbl(e) { if (!startAt(e)) return; const p = caret(e.clientX, e.clientY); if (!p) return; select(p.b, p.o, p.o); if (sel) offerMark(); }
  /* touch: a finger that moves at once scrolls as always */
  let tp = null, selecting = false;
  function ts(e) { if (e.touches.length !== 1 || !startAt(e)) { clearTimeout(hold); return; } closeMenu(); const t = e.touches[0]; sx = t.clientX; sy = t.clientY; tp = caret(sx, sy); moved = false;
    clearTimeout(hold); if (!tp) return; hold = setTimeout(() => { selecting = true; M.vib(10); select(tp.b, tp.o, tp.o); }, 380); }
  function tm(e) { const t = e.touches[0]; if (!t) return; if (selecting) { e.preventDefault(); const p = caret(t.clientX, t.clientY); if (p && p.b === tp.b) select(p.b, tp.o, p.o); return; }
    if (Math.hypot(t.clientX - sx, t.clientY - sy) > 8) { moved = true; clearTimeout(hold); } }
  function te() { clearTimeout(hold); if (selecting) { selecting = false; if (sel) offerMark(); return; } if (!moved && tp) { const hit = hitMark(tp); if (hit) offerClear(tp, hit); } tp = null; }
  function attach(root, key, selector) {
    if (!ON) return false;
    if (C && C.root !== root) detach();
    C = { root, key, sel: selector };
    root.classList.add('hlon');
    root.addEventListener('mousedown', md); document.addEventListener('mousemove', mm); document.addEventListener('mouseup', mu); root.addEventListener('dblclick', dbl);
    root.addEventListener('touchstart', ts, { passive: true }); root.addEventListener('touchmove', tm, { passive: false }); root.addEventListener('touchend', te); root.addEventListener('touchcancel', te);
    C.mo = new MutationObserver(() => { cancelAnimationFrame(C.raf); C.raf = requestAnimationFrame(paint); }); C.mo.observe(root, { childList: true, subtree: true });
    stops.push(detach);
    paint(); return true;
  }
  function detach() {
    if (!C) return; const r = C.root;
    r.removeEventListener('mousedown', md); document.removeEventListener('mousemove', mm); document.removeEventListener('mouseup', mu); r.removeEventListener('dblclick', dbl);
    r.removeEventListener('touchstart', ts); r.removeEventListener('touchmove', tm); r.removeEventListener('touchend', te); r.removeEventListener('touchcancel', te);
    if (C.mo) C.mo.disconnect(); C = null; drop(); CSS.highlights.delete('dl-hl');
  }
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target)) drop(); }, true);
  addEventListener('scroll', () => { if (menu) closeMenu(); }, { passive: true });
  return { ON, attach, detach, paint, clear: (key) => LS.del('hl:' + key) };
})();
M.hl = HL;
const hlKey = (ctx, sec) => `${(ctx.who && ctx.who.id) || 'u'}:${(ctx.mat && ctx.mat.id) || 'x'}:${sec.id}`;
const hlHint = () => (HL.ON && !LS.get('hlknown') ? h('p', { class: 'hlhint' }, icon('mark', 's'),
  matchMedia('(pointer: coarse)').matches ? 'Muhim joyni belgilash: so‘zni bosib turing va barmoqni suring.' : 'Muhim joyni belgilash: so‘zlar ustidan sichqonchani bosib suring.') : null);

/* BMBA marks from the teacher's notes become a badge; the words stay exactly as written */
function titleNodes(t) {
  if (!t) return [];
  const parts = String(t).split(/(\bBMBA\b)/);
  return parts.map((p) => (p === 'BMBA' ? h('span', { class: 'badge bmba', title: 'Ustoz izohi: BMBA imtihonida kelgan' }, 'BMBA') : p));
}

/* ------------------------------------------------------------ lesson */
function renderLesson(root, sec, ctx) {
  const body = protect(h('div', { class: 'lesson' }), ctx.who);
  for (const b of sec.blocks) {
    if (b.k === 'p') body.append(h('p', { class: 'intro' }, titleNodes(b.text)));
    if (b.k === 'h') body.append(h('h3', { class: 'lh' }, titleNodes(b.text)));
    if (b.k === 'note') body.append(h('div', { class: 'lnote' }, icon('info', 's'), h('p', null, titleNodes(b.text))));
    if (b.k === 'list') body.append(h(b.ordered ? 'ol' : 'ul', { class: 'llist' }, (b.items || []).map((it) => h('li', null, titleNodes(it)))));
    if (b.k === 'img' && /^https:\/\//.test(b.src || '')) body.append(h('figure', { class: 'limg' }, h('img', { src: b.src, alt: b.cap || '', loading: 'lazy', referrerpolicy: 'no-referrer' }), b.cap ? h('figcaption', null, b.cap) : null));
    if (b.k === 'art') body.append(h('article', { class: 'art' },
      h('div', { class: 'ah' }, h('span', { class: 'no' }, b.n), b.title ? h('span', { class: 'at' }, titleNodes(b.title)) : null),
      b.law ? h('div', { class: 'law' }, b.law) : null,
      b.paras.map((p) => (p === '(…)' ? h('p', { class: 'gap' }, '• • •') : h('p', { class: /^(\d+\)|•|➢|-\s)/.test(p) ? 'li' : '' }, titleNodes(p))))));
  }
  const hint = hlHint(); if (hint) root.append(hint);
  root.append(body);
  HL.attach(body, hlKey(ctx, sec), '.intro, .lh, .lnote p, .llist li, .ah .at, .law, .art p:not(.gap)');
  if (ctx.mode !== 'student') return;
  const key = `open:${ctx.map.id}:${ctx.step}`;
  let t0 = +(LS.get(key) || 0); if (!t0) { t0 = Date.now(); LS.set(key, String(t0)); }
  const btn = h('button', { class: 'btn grow big', id: 'lessonDone' }, 'Bajardim');
  const tm = h('span', { class: 'tm' });
  const bar = h('div', { class: 'donebar' }, tm, btn);
  const done = ctx.done;
  const tick = () => {
    t0 = Math.min(t0, +(LS.get(key) || t0));
    const left = Math.ceil(60 - (Date.now() - t0) / 1000);
    if (done) { btn.disabled = true; btn.textContent = 'Bajarilgan'; tm.textContent = ''; return true; }
    if (left > 0) { btn.disabled = true; tm.textContent = M.mmss(left); btn.textContent = 'Bajardim'; return false; }
    btn.disabled = false; tm.textContent = ''; return true;
  };
  if (!tick()) { const iv = setInterval(() => { if (tick()) clearInterval(iv); }, 500); stops.push(() => clearInterval(iv)); }
  btn.onclick = () => ctx.finish(btn, null);
  root.append(bar);
}

/* ------------------------------------------------------------ term cards with self-test */
function renderCards(root, sec, ctx) {
  const cards = sec.cards; let i = 0; const res = new Array(cards.length).fill(null); let pass = 0, sent = false; let order = cards.map((_, k) => k);
  const t0 = Date.now();
  const wrap = protect(h('div'), null);
  root.append(wrap);
  const draw = () => {
    if (i >= order.length) return summary();
    const c = cards[order[i]];
    const who = ctx.who || { name: '', id: '' };
    const flip = h('div', { class: 'flip', role: 'button', tabindex: '0', 'aria-label': 'Kartani aylantirish' },
      h('div', { class: 'face front' }, h('b', null, c.f), h('small', null, 'Bosing — ta’rifni ko‘rasiz')),
      h('div', { class: 'face back' }, h('p', null, c.b), h('small', null, c.ref), watermark(who)));
    const know = h('button', { class: 'btn grow', disabled: true }, icon('check', 's'), 'Bilaman'), again = h('button', { class: 'btn ghost grow', disabled: true }, icon('refresh', 's'), 'Takrorlayman');
    const turn = () => { flip.classList.toggle('on'); M.snd('tap'); know.disabled = again.disabled = false; };
    flip.onclick = turn; flip.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); turn(); } };
    const mark = (v) => { res[order[i]] = v; M.snd(v ? 'ok' : 'open'); i++; draw(); };
    know.onclick = () => mark(true); again.onclick = () => mark(false);
    fill(wrap, h('div', { class: 'row between' }, h('b', null, `${i + 1} / ${order.length}`), pass ? h('span', { class: 'badge go' }, 'Takrorlash') : h('span', { class: 'small muted' }, sec.title)),
      h('div', { class: 'dots' }, order.map((k, j) => h('i', { class: (res[k] === true ? 'k' : res[k] === false ? 'r' : '') + (j === i ? ' c' : '') }))),
      h('div', { class: 'flipwrap' }, flip), h('div', { class: 'cardnav' }, again, know));
  };
  const summary = async () => {
    const known = res.filter((x) => x === true).length, rep = res.map((x, k) => (x === false ? k : -1)).filter((k) => k >= 0);
    if (!sent && ctx.mode === 'student') {
      sent = true;
      const att = { id: M.uuid(), kind: 'cards', material: ctx.mat.id, section: sec.id, map: ctx.map.id, step: ctx.step, score: known, total: cards.length, secs: Math.round((Date.now() - t0) / 1000), answers: [] };
      const r = await M.Q.send('s_attempt', { p_att: att }, att.id).catch((e) => { M.toast(M.msgOf(e), 'bad'); return null; });
      if (r && r.queued) M.toast('Internet yo‘q — natija saqlandi, keyin yuboriladi');
    }
    const pct = Math.round(known / cards.length * 100);
    M.snd(pct >= 70 ? 'done' : 'open');
    fill(wrap, h('div', { class: 'card result-head' }, h('div', { class: 'ring', style: `--p:${pct}` }, h('b', null, known, h('small', null, '/' + cards.length))),
        h('h2', null, pct === 100 ? 'Hammasini bilasiz!' : 'Kartochkalar tugadi'), h('p', { class: 'muted' }, rep.length ? `${rep.length} ta kartani takrorlash foydali.` : 'Endi mashqqa o‘tishingiz mumkin.'),
        h('div', { class: 'row', style: 'justify-content:center' },
          rep.length ? h('button', { class: 'btn ghost', onclick: () => { order = rep; i = 0; pass++; rep.forEach((k) => (res[k] = null)); draw(); } }, icon('refresh', 's'), 'Takrorlash') : null,
          h('button', { class: 'btn ghost', onclick: () => { order = cards.map((_, k) => k); res.fill(null); i = 0; pass = 0; draw(); } }, 'Boshidan'))),
      ctx.mode === 'student' ? h('div', { class: 'donebar' }, h('button', { class: 'btn grow big', disabled: ctx.done, onclick: (e) => ctx.finish(e.currentTarget, `${known}/${cards.length}`) }, ctx.done ? 'Bajarilgan' : 'Bajardim')) : null);
  };
  const keys = (e) => { if (e.key === 'ArrowRight') { const b = wrap.querySelector('.cardnav .btn:not(.ghost)'); if (b && !b.disabled) b.click(); } if (e.key === 'ArrowLeft') { const b = wrap.querySelector('.cardnav .ghost'); if (b && !b.disabled) b.click(); } };
  document.addEventListener('keydown', keys); stops.push(() => document.removeEventListener('keydown', keys));
  draw();
}

/* ------------------------------------------------------------ exercise: check answers */
function answerControl(q, i, get, set) {
  if (q.t === 'choice') return q.o.map((o, k) => h('button', { class: 'opt' + (get() === k ? ' on' : ''), 'data-k': k, onclick: (e) => { set(k); M.snd('tap'); e.currentTarget.parentNode.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', +b.dataset.k === k)); } },
    h('span', { class: 'l' }, 'ABCD'[k]), h('span', null, o)));
  if (q.t === 'tf') return h('div', { class: 'tfrow' }, [[true, 'To‘g‘ri'], [false, 'Noto‘g‘ri']].map(([v, l]) => h('button', { class: 'opt' + (get() === v ? ' on' : ''), 'data-v': v, onclick: (e) => { set(v); M.snd('tap'); e.currentTarget.parentNode.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v))); } }, l)));
  const inp = h('input', { class: 'inp', placeholder: 'Javobingiz', value: get() || '', autocomplete: 'off', oninput: () => set(inp.value) });
  return inp;
}
const isRight = (q, v) => (q.t === 'gap' ? q.accept.some((a) => M.ansOk(v, a)) : v === q.a);
const rightText = (q) => (q.t === 'choice' ? q.o[q.a] : q.t === 'tf' ? (q.a ? 'To‘g‘ri' : 'Noto‘g‘ri') : q.accept[0]);
const givenText = (q, v) => (v == null || v === '' ? '' : q.t === 'choice' ? q.o[v] : q.t === 'tf' ? (v ? 'To‘g‘ri' : 'Noto‘g‘ri') : String(v));

function renderExercise(root, sec, ctx) {
  let ans = new Array(sec.questions.length).fill(null); const t0 = Date.now();
  const wrap = protect(h('div'), null);
  root.append(wrap);
  HL.attach(wrap, hlKey(ctx, sec), '.qn > div');
  const draw = () => {
    const list = sec.questions.map((q, i) => h('div', { class: 'qcard' }, h('div', { class: 'qn' }, h('b', null, i + 1), h('div', { 'data-hlid': 'q' + (i + 1) }, q.q)),
      answerControl(q, i, () => ans[i], (v) => { ans[i] = v; upd(); })));
    const chk = h('button', { class: 'btn grow big', id: 'exCheck' }, 'Tekshirish');
    const cnt = h('span', { class: 'tm' });
    const upd = () => { cnt.textContent = `${ans.filter((v) => v !== null && v !== '').length}/${ans.length}`; };
    chk.onclick = async () => {
      const blanks = ans.filter((v) => v === null || v === '').length;
      if (blanks && !(await M.confirm(`${blanks} ta savolga javob berilmagan. Baribir tekshirilsinmi?`, 'Tekshirish'))) return;
      check();
    };
    fill(wrap, h('p', { class: 'muted small' }, `${sec.questions.length} ta savol. Javoblarni belgilang va «Tekshirish»ni bosing.`), list, h('div', { class: 'donebar' }, cnt, chk));
    upd();
  };
  const check = async () => {
    const res = sec.questions.map((q, i) => isRight(q, ans[i]));
    const score = res.filter(Boolean).length, total = res.length, pct = Math.round(score / total * 100);
    M.snd(pct >= 70 ? 'done' : pct >= 40 ? 'ok' : 'no'); M.vib(pct >= 70 ? [30, 40, 30] : 40);
    if (ctx.mode === 'student') {
      const att = { id: M.uuid(), kind: 'exercise', material: ctx.mat.id, section: sec.id, map: ctx.map.id, step: ctx.step, score, total, secs: Math.round((Date.now() - t0) / 1000),
        answers: sec.questions.map((q, i) => [i + 1, givenText(q, ans[i]), res[i], rightText(q)]) };
      if (M.xato) sec.questions.forEach((q, i) => M.xato.note({ k: `${ctx.mat.id}:${sec.id}:${i}`, att: att.id, mt: ctx.mat.title, st: sec.title, area: ctx.mat.area,
        q: { t: q.t, q: q.q, o: q.o, a: q.a, accept: q.accept }, given: givenText(q, ans[i]), right: rightText(q), src: q.src, ref: q.ref }, res[i]));
      const r = await M.Q.send('s_attempt', { p_att: att }, att.id).catch((e) => { M.toast(M.msgOf(e), 'bad'); return null; });
      if (r && r.queued) M.toast('Internet yo‘q — natija saqlandi, keyin yuboriladi');
    }
    const items = sec.questions.map((q, i) => h('div', { class: 'qcard ' + (res[i] ? 'ok' : 'no') }, h('div', { class: 'qn' }, h('b', null, i + 1), h('div', { 'data-hlid': 'q' + (i + 1) }, q.q)),
      h('div', { class: 'why' }, givenText(q, ans[i]) ? h('div', { style: res[i] ? 'color:var(--ok);font-weight:650' : 'color:var(--red);font-weight:650' }, (res[i] ? '✓ ' : '✗ ') + givenText(q, ans[i])) : h('div', { class: 'muted' }, '— javob berilmagan'),
        res[i] ? null : h('div', { class: 'ra' }, '✓ To‘g‘ri javob: ', rightText(q)), q.src ? h('q', null, q.src) : null, h('small', { class: 'muted' }, q.ref))));
    fill(wrap, h('div', { class: 'card result-head' }, h('div', { class: 'ring', style: `--p:${pct};--c:${pct >= 70 ? 'var(--ok)' : pct >= 40 ? 'var(--gold-b)' : 'var(--red)'}` }, h('b', null, score, h('small', null, '/' + total))),
        h('h2', null, pct >= 90 ? 'Ajoyib!' : pct >= 70 ? 'Yaxshi natija' : pct >= 40 ? 'Yomon emas' : 'Yana bir urinib ko‘ring'),
        h('p', { class: 'muted' }, `${pct}% to‘g‘ri. Har bir savol ostida modda matni keltirilgan.`)),
      items,
      h('div', { class: 'donebar' }, h('button', { class: 'btn ghost grow big', onclick: () => { ans = ans.map(() => null); draw(); window.scrollTo(0, 0); } }, icon('refresh', 's'), 'Qayta urinish'),
        ctx.mode === 'student' ? h('button', { class: 'btn grow big', disabled: ctx.done, onclick: (e) => ctx.finish(e.currentTarget, `${score}/${total}`) }, ctx.done ? 'Bajarilgan' : 'Bajardim') : null));
    window.scrollTo(0, 0);
  };
  draw();
}

/* ------------------------------------------------------------ mock exam */
function renderMock(root, sec, ctx) {
  const key = `mock:${ctx.mat.id}:${sec.id}`;
  const pend = `mockpend:${ctx.mat.id}:${sec.id}`, lastKey = `mocklast:${ctx.mat.id}:${sec.id}`;
  const total = sec.questions.length, secsAll = (sec.minutes || 90) * 60;
  const pending = LS.json(pend, null);
  if (ctx.mode !== 'student') return previewMock(root, sec);
  if (pending) return submit(pending, true);
  const st = LS.json(key, null);
  rules(st);

  function rules(st0) {
    fill(root, h('div', { class: 'card' }, h('div', { class: 'row', style: 'gap:14px;align-items:flex-start' }, h('div', { class: 'sheet-step', style: 'margin:0' }, h('div', { class: 'kind' }, icon('clock'))),
        h('div', { class: 'grow' }, h('h2', { style: 'margin:0 0 4px' }, sec.title), h('div', { class: 'muted' }, `${total} topshiriq · ${sec.minutes} daqiqa`))),
      h('hr', { class: 'sep' }), h('ul', { class: 'mrules' }, sec.rules.map((r) => h('li', null, icon('check', 's'), h('span', null, r)))),
      h('div', { class: 'row' }, sec.parts.map((p) => h('span', { class: 'badge new' }, `${p.title}: ${p.from}–${p.to}`))),
      (() => { const last = LS.json(lastKey, null); return last && last.total ? h('div', { class: 'proof', style: 'margin:14px 0 0' }, icon('check'),
        h('div', null, `Oxirgi natijangiz: ${last.score}/${last.total} (${Math.round(last.score / last.total * 100)}%) · ${M.fmtDate(last.at)}. Qayta topshirsangiz, yangi natija ham saqlanadi.`)) : null; })(),
      h('div', { style: 'height:16px' }),
      st0 ? h('div', { class: 'stack' }, h('button', { class: 'btn big block', onclick: () => exam(st0) }, icon('play', 's'), `Davom etish (${M.mmss(secsAll - (Date.now() - st0.start) / 1000)} qoldi)`),
        h('button', { class: 'btn ghost block', onclick: async () => { if (await M.confirm('Boshlangan urinish o‘chirilib, yangi imtihon boshlansinmi?', 'Yangidan boshlash', true)) { LS.del(key); exam(null); } } }, 'Yangidan boshlash'))
        : h('button', { class: 'btn big block', id: 'mockStart', onclick: () => exam(null) }, icon('play', 's'), ctx.done ? 'Qayta topshirish' : 'Imtihonni boshlash')));
  }
  function exam(st0) {
    if (!st0) HL.clear(hlKey(ctx, sec));   // a new attempt starts with a clean paper
    const s = st0 || { id: M.uuid(), start: Date.now(), answers: new Array(total).fill('') };
    LS.put(key, s);
    let part = 0;
    const save = () => LS.put(key, s);
    const timer = h('span', { class: 'mtimer' }, icon('clock', 's'), h('span'));
    const sendBtn = h('button', { class: 'btn sm', id: 'mockSend' }, 'Topshirish');
    const tabs = h('div', { class: 'ptab' });
    const grid = h('div', { class: 'qgrid', style: 'margin:10px 0 4px' });
    const mapSum = h('summary', null, 'Savollar xaritasi');
    const mapBox = h('details', { class: 'card qmap', style: 'padding:12px 14px', open: innerWidth > 700 }, mapSum, grid);
    const qbox = h('div');
    const bar = h('div', { class: 'mockbar' }, h('div', { class: 'row between nw' }, timer, sendBtn), h('div', { style: 'height:8px' }), tabs);
    qbox.style.position = 'relative';
    fill(root, bar, mapBox, protect(qbox, null));
    HL.attach(qbox, hlKey(ctx, sec), '.qn > div');
    const answered = (a, b) => s.answers.slice(a - 1, b).filter((x) => String(x).trim()).length;
    const drawTabs = () => fill(tabs, sec.parts.map((p, k) => h('button', { class: k === part ? 'on' : '', onclick: () => { part = k; M.snd('tap'); drawPart(); window.scrollTo(0, 0); } }, p.title, h('small', null, `${answered(p.from, p.to)}/${p.to - p.from + 1} javob`))));
    const drawGrid = () => { const p = sec.parts[part]; mapSum.textContent = `Savollar xaritasi · ${answered(1, total)}/${total} javob`;
      fill(grid, sec.questions.slice(p.from - 1, p.to).map((q, j) => { const i = p.from - 1 + j; return h('button', { class: String(s.answers[i]).trim() ? 'a' : '', onclick: () => {
        const el = document.getElementById('mq' + (i + 1)); if (el) el.scrollIntoView({ behavior: M.reduced() ? 'auto' : 'smooth', block: 'center' });
      } }, i + 1); })); };
    const drawPart = () => {
      const p = sec.parts[part];
      fill(qbox, sec.questions.slice(p.from - 1, p.to).map((q, j) => {
        const i = p.from - 1 + j;
        const body = q.o ? q.o.map((o, k) => h('button', { class: 'opt' + (s.answers[i] === 'ABCD'[k] ? ' on' : ''), 'data-k': 'ABCD'[k], onclick: (e) => {
            s.answers[i] = 'ABCD'[k]; save(); M.snd('tap'); e.currentTarget.parentNode.querySelectorAll('.opt').forEach((b) => b.classList.toggle('on', b.dataset.k === s.answers[i])); drawTabs(); drawGrid(); } },
            h('span', { class: 'l' }, 'ABCD'[k]), h('span', null, o)))
          : h('input', { class: 'inp', placeholder: 'Javobni yozing', value: s.answers[i] || '', autocomplete: 'off', oninput: (e) => { s.answers[i] = e.target.value.slice(0, 200); save(); }, onchange: () => { drawTabs(); drawGrid(); } });
        return h('div', { class: 'qcard', id: 'mq' + (i + 1) }, h('div', { class: 'qn' }, h('b', null, i + 1), h('div', { 'data-hlid': 'q' + (i + 1) }, q.q)), body);
      }), h('div', { class: 'row', style: 'margin:8px 0 30px' }, part > 0 ? h('button', { class: 'btn ghost grow', onclick: () => { part--; drawPart(); window.scrollTo(0, 0); } }, icon('back', 's'), sec.parts[part - 1].title) : null,
        part < sec.parts.length - 1 ? h('button', { class: 'btn grow', onclick: () => { part++; drawPart(); window.scrollTo(0, 0); } }, sec.parts[part + 1].title, icon('next', 's')) : h('button', { class: 'btn gold grow', onclick: () => sendBtn.click() }, 'Topshirish')));
      qbox.append(watermark(ctx.who));
      drawTabs(); drawGrid();
    };
    let warned = false;
    const tick = () => {
      const left = secsAll - (Date.now() - s.start) / 1000;
      timer.lastChild.textContent = M.mmss(left);
      timer.classList.toggle('low', left < 300);
      if (left < 300 && !warned) { warned = true; M.snd('lock'); M.vib([60, 40, 60]); M.toast('5 daqiqa qoldi'); }
      if (left <= 0) { clearInterval(iv); M.toast('Vaqt tugadi — ish topshirildi'); finish(true); }
    };
    const iv = setInterval(tick, 1000); stops.push(() => clearInterval(iv)); tick();
    const finish = (auto) => { clearInterval(iv); const p = { id: s.id, answers: s.answers.map((x) => String(x || '').trim()), secs: Math.min(secsAll, Math.round((Date.now() - s.start) / 1000)) }; LS.put(pend, p); LS.del(key); submit(p, false, auto); };
    sendBtn.onclick = async () => {
      const blank = s.answers.filter((x) => !String(x).trim()).length;
      if (!(await M.confirm(blank ? `${blank} ta topshiriq javobsiz. Ish topshirilsinmi?` : 'Barcha javoblar belgilandi. Ish topshirilsinmi?', 'Topshirish'))) return;
      finish(false);
    };
    drawPart();
  }
  async function submit(p, resumed) {
    fill(root, h('div', { class: 'card center', style: 'padding:40px' }, h('span', { class: 'spin dark' }), h('p', { class: 'muted', style: 'margin-top:12px' }, 'Natija hisoblanmoqda…')));
    try {
      const r = await rpc('s_mock_submit', { p_token: tok(), p_id: p.id, p_material: ctx.mat.id, p_section: sec.id, p_answers: p.answers, p_secs: p.secs, p_map: ctx.map.id, p_step: ctx.step });
      LS.del(pend); if (r && r.total) LS.put(lastKey, { score: r.score, total: r.total, at: new Date().toISOString() });
      /* the area split of this mock, for the Tahlil page (the server keeps the answers; this device keeps the split) */
      if (r && r.areas && ctx.who) { const k = 'mockar:' + ctx.who.id, l = LS.json(k, []).filter((x) => x.id !== p.id); l.push({ id: p.id, at: r.at, areas: r.areas }); LS.put(k, l.slice(-40)); }
      result(r, p.id);
    } catch (e) {
      if (e.net) {
        fill(root, h('div', { class: 'card center', style: 'padding:30px 18px' }, icon('info', 'l'), h('h2', null, 'Ish saqlandi'), h('p', { class: 'muted' }, 'Internet yo‘q. Javoblaringiz telefonda saqlandi — internet qaytgach, shu sahifani oching yoki «Qayta yuborish»ni bosing.'),
          h('button', { class: 'btn', onclick: () => submit(p, true) }, icon('refresh', 's'), 'Qayta yuborish')));
        return;
      }
      LS.del(pend); M.toast(M.msgOf(e), 'bad'); rules(null);
    }
    void resumed;
  }
  function result(r, attId) {
    const pct = Math.round(r.score / r.total * 100);
    M.snd(pct >= 60 ? 'cert' : 'done'); if (pct >= 60) M.confetti();
    if (M.xato && r.review) r.review.forEach((x) => {
      const q = sec.questions[x.n - 1]; if (!q) return;
      const L = (c) => (q.o && c ? `${c}) ${q.o['ABCD'.indexOf(c)] || ''}` : c || '');
      M.xato.note({ k: `${ctx.mat.id}:${sec.id}:${x.n - 1}`, att: attId || '', mt: ctx.mat.title, st: sec.title, area: q.area,
        q: { t: q.o ? 'mc' : 'mw', q: q.q, o: q.o, a: x.right }, given: L(x.given), right: L(x.right), src: x.src, ref: x.ref }, x.ok);
    });
    let onlyWrong = false;
    const rev = h('div');
    const drawRev = () => fill(rev, r.review.filter((x) => !onlyWrong || !x.ok).map((x) => {
      const q = sec.questions[x.n - 1];
      const gv = q.o && x.given ? `${x.given}) ${q.o['ABCD'.indexOf(x.given)] || ''}` : x.given;
      const rt = q.o ? `${x.right}) ${q.o['ABCD'.indexOf(x.right)] || ''}` : x.right;
      return h('div', { class: 'qcard ' + (x.ok ? 'ok' : 'no') }, h('div', { class: 'qn' }, h('b', null, x.n), h('div', null, q.q)),
        h('div', { class: 'why' }, gv ? h('div', { style: `font-weight:650;color:var(${x.ok ? '--ok' : '--red'})` }, (x.ok ? '✓ ' : '✗ ') + gv) : h('div', { class: 'muted' }, '— javob berilmagan'),
          x.ok ? null : h('div', { class: 'ra' }, '✓ To‘g‘ri javob: ', rt), x.src ? h('q', null, x.src) : null, h('small', { class: 'muted' }, x.ref)));
    }));
    const tog = h('label', { class: 'switch' }, h('input', { type: 'checkbox', onchange: (e) => { onlyWrong = e.target.checked; drawRev(); } }), h('span', null, 'Faqat xatolarni ko‘rsatish'));
    fill(root, h('div', { class: 'card result-head' }, h('div', { class: 'ring', style: `--p:${pct};--c:${pct >= 70 ? 'var(--ok)' : pct >= 45 ? 'var(--gold-b)' : 'var(--red)'}` }, h('b', null, r.score, h('small', null, '/' + r.total))),
        h('h2', null, sec.title + ' natijasi'), h('p', { class: 'muted' }, `${pct}% · ${M.mmss(r.secs || 0)} vaqt sarflandi`)),
      h('div', { class: 'card' }, h('h3', null, 'Qismlar bo‘yicha'), h('table', { class: 'tbl' }, h('tbody', null,
        r.parts.map((p) => h('tr', null, h('td', null, p.title), h('td', { class: 'num' }, h('b', null, `${p.score}/${p.total}`)))),
        Object.keys(r.areas).sort().map((a) => h('tr', null, h('td', { class: 'muted' }, M.AREA[a] || a), h('td', { class: 'num' }, `${r.areas[a].score}/${r.areas[a].total}`)))))),
      h('div', { class: 'row between', style: 'margin:18px 2px 6px' }, h('h3', { style: 'margin:0' }, 'Javoblar tahlili'), tog), rev,
      h('div', { class: 'donebar' }, h('button', { class: 'btn ghost grow big', onclick: async () => { if (await M.confirm('Yangi urinish boshlansinmi? Bu natija profilingizda saqlanib qoladi.', 'Qayta topshirish')) rules(null); } }, icon('refresh', 's'), 'Qayta topshirish'),
        h('button', { class: 'btn grow big', disabled: ctx.done, onclick: (e) => ctx.finish(e.currentTarget, `${r.score}/${r.total}`) }, ctx.done ? 'Bajarilgan' : 'Bajardim')));
    drawRev(); window.scrollTo(0, 0);
  }
}
function previewMock(root, sec) {
  root.append(h('div', { class: 'card' }, h('h2', null, sec.title), h('p', { class: 'muted' }, `${sec.questions.length} topshiriq · ${sec.minutes} daqiqa. Ko‘rib chiqish rejimi: to‘g‘ri javoblar belgilangan.`),
    h('ul', { class: 'mrules' }, sec.rules.map((r) => h('li', null, icon('check', 's'), h('span', null, r))))),
    ...sec.questions.map((q, i) => h('div', { class: 'qcard' }, h('div', { class: 'qn' }, h('b', null, i + 1), h('div', null, q.q, h('div', { class: 'tiny muted' }, M.AREA[q.area]))),
      q.o ? q.o.map((o, k) => h('div', { class: 'opt' + ('ABCD'[k] === q.answer ? ' right' : '') }, h('span', { class: 'l' }, 'ABCD'[k]), h('span', null, o)))
        : h('div', { class: 'why' }, h('div', { class: 'ra' }, 'Qabul qilinadi: ', (q.accept || []).join('; '))),
      h('div', { class: 'why' }, q.src ? h('q', null, q.src) : null, h('small', { class: 'muted' }, q.ref)))));
}

/* ------------------------------------------------------------ one player for every section kind */
function renderSection(root, sec, ctx) {
  if (sec.kind === 'lesson') return renderLesson(root, sec, ctx);
  if (sec.kind === 'cards') return renderCards(root, sec, ctx);
  if (sec.kind === 'exercise') return renderExercise(root, sec, ctx);
  if (sec.kind === 'mock') return renderMock(root, sec, ctx);
}
M.renderSection = renderSection;

async function viewStep(mapId, stepStr) {
  const step = +stepStr;
  const d = await M.loadHome();
  const m = d.maps.find((x) => x.id === mapId);
  if (!m || !m.steps[step]) { location.hash = '#/s'; return; }
  const next = M.nextStep(m), done = m.done.includes(step);
  if (step > next) { M.toast('Avval oldingi qadamni bajaring', 'bad'); location.hash = '#/s/map/' + mapId; return; }
  const s = m.steps[step];
  const main = M.page({ title: s.t, sub: `${step + 1}/${m.steps.length} · ${m.title}`, back: '#/s/map/' + mapId, cls: 'player' });
  M.loading(main);
  const mat = await material(s.m);
  const sec = mat.content.sections.find((x) => x.id === s.x);
  if (!sec) { fill(main, h('div', { class: 'card empty' }, h('h3', null, 'Bo‘lim topilmadi'))); return; }
  if (!done) rpc('s_mark', { p_token: tok(), p_map: m.id, p_step: step, p_done: false, p_info: null }).catch(() => {});
  fill(main);
  const top = document.querySelector('.top'); if (top && (sec.kind === 'lesson' || sec.kind === 'cards' || sec.kind === 'exercise')) top.insertBefore(fontTools(main), top.lastChild);
  if (mat.status === 'draft') main.append(h('div', { class: 'proof' }, icon('info'), h('div', null, sec.kind === 'lesson' ? 'Material ustoz tekshiruvida.' : 'Bu savollar ustoz tekshiruvida.')));
  const ctx = { mode: 'student', map: m, step, mat, who: mat.who, done,
    finish: async (btn, info) => {
      M.busy(btn, true, '');
      try {
        const r = await rpc('s_mark', { p_token: tok(), p_map: m.id, p_step: step, p_done: true, p_info: info });
        S.home = null; LS.del(`open:${m.id}:${step}`); M.celebrate(r.gain, r.finished);
        setTimeout(() => { location.hash = r.finished ? `#/s/sert/${m.id}` : `#/s/map/${m.id}`; }, r.gain ? 1300 : 200);
      } catch (e) {
        M.busy(btn, false, 'Bajardim');
        if (e.code === 'need_proof') { M.snd('no'); M.toast(sec.kind === 'lesson' ? 'Dars kamida 1 daqiqa ochiq turishi kerak.' : 'Natija hali saqlanmadi. Internetni tekshirib, qayta urinib ko‘ring.', 'bad'); }
        else M.toast(M.msgOf(e), 'bad');
      }
    } };
  renderSection(main, sec, ctx);
}

M.on(/^s\/o\/([0-9a-f-]{36})\/(\d+)$/, viewStep, 'student');
M.protect = protect; M.fontTools = fontTools;
})();
