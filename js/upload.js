/* Platform · teacher: upload a material for ANY subject.
   The teacher pastes simple text (or picks a .txt / .md / .json file); the page shows a live preview with
   line-numbered mistakes, and saves it as a draft. The server checks everything again (sql/006).

   Text format (Uzbek words, English ones work too):
     # Material nomi                 Izoh: qisqa izoh      XP: 10      Yo‘nalish: Matematika
     ## Dars: Sarlavha               plain lines = paragraphs, ### heading, - list, 1) numbered list,
                                     > note, ![izoh](https://rasm-havolasi)
     ## Kartochkalar: Sarlavha       Atama — ta’rif   (also  |  =  :)
     ## Mashq: Sarlavha              1. Savol   A) ...  B) ... *   (or  Javob: B)
                                     Javob: to‘g‘ri / noto‘g‘ri   ·   Javob: 12; o‘n ikki   ·   Izoh: ...
     ## Mock: Sarlavha | 30 daqiqa   same questions; up to 4 options; written answers allowed */
(function () {
'use strict';
const { h, fill, icon, LS } = M;
const call = (fn, args) => M.call(fn, args);

/* ------------------------------------------------------------ parser: text → material */
const AP = '[‘’\'`ʻʼ]?';
const KIND_RE = new RegExp(`^##\\s*(dars|lesson|kartochka(?:lar)?|cards?|mashq|exercise|mock(?:\\s+imtihon)?|imtihon|test)\\b\\s*[:.\\-–—]?\\s*(.*)$`, 'i');
const kindOf = (w) => { w = w.toLowerCase(); if (/^(dars|lesson)/.test(w)) return 'lesson'; if (/^(kartochka|card)/.test(w)) return 'cards'; if (/^(mashq|exercise)/.test(w)) return 'exercise'; return 'mock'; };
const TF_TRUE = ['togri', 'ha', 'true', 'rost', '✓', 'right'], TF_FALSE = ['notogri', 'yoq', 'false', 'yolgon', '✗', 'wrong'];
const tfOf = (v) => { const n = M.norm(v).replace(/[^a-z✓✗]/g, ''); return TF_TRUE.includes(n) ? true : TF_FALSE.includes(n) ? false : null; };
const LETTERS = 'ABCD';
const AREA_RE = new RegExp(`^(yo${AP}nalish|fan|bo${AP}lim|area)\\s*:\\s*(.*)$`, 'i');

function areaIdOf(v) {
  const t = String(v || '').trim(); if (!t) return null;
  if (/^\d{1,2}$/.test(t)) return M.AREA[+t] != null ? +t : null;
  const n = M.norm(t);
  if (/^mock/.test(n)) return 0;
  const hit = M.AREA_IDS.find((a) => M.norm(M.AREA[a]) === n) || M.AREA_IDS.find((a) => M.norm(M.AREA[a]).startsWith(n) || n.startsWith(M.norm(M.AREA[a])));
  return hit == null ? null : hit;
}

M.parseMaterial = (text) => {
  const src = String(text || '').replace(/\r\n?/g, '\n');
  if (/^\s*\{/.test(src)) return parseJSON(src);
  const lines = src.split('\n');
  const out = { title: '', note: '', xp: null, area: null, sections: [], errors: [], warns: [] };
  let sec = null, para = [], list = null, q = null, noteLn = -2;
  const err = (ln, msg) => out.errors.push({ ln, msg }), warn = (ln, msg) => out.warns.push({ ln, msg });
  const flushPara = () => { if (sec && sec.kind === 'lesson' && para.length) sec.blocks.push({ k: 'p', text: para.join(' ') }); para = []; };
  const flushList = () => { if (sec && list) sec.blocks.push(list); list = null; };
  const closeQ = () => { if (q && sec) finishQ(q, sec, err); q = null; };
  const closeSec = () => { if (!sec) return; flushPara(); flushList(); closeQ(); out.sections.push(sec); sec = null; };

  lines.forEach((raw, i) => {
    const ln = i + 1, t = raw.trim();
    if (/^#(?!#)\s*\S/.test(t)) { if (!sec && !out.title) { out.title = t.replace(/^#\s*/, ''); return; } }
    const km = KIND_RE.exec(t);
    if (km) { closeSec(); sec = newSec(kindOf(km[1]), km[2], ln); return; }
    if (/^##(?!#)/.test(t)) { err(ln, '«##» dan keyin bo‘lim turi bo‘lsin: Dars, Kartochkalar, Mashq yoki Mock.'); return; }
    if (!sec) {
      let m;
      if (!t) return;
      if ((m = /^izoh\s*:\s*(.*)$/i.exec(t))) out.note = m[1];
      else if ((m = /^xp\s*:\s*(\d{1,3})/i.exec(t))) out.xp = +m[1];
      else if ((m = AREA_RE.exec(t))) { out.area = areaIdOf(m[2]); if (out.area == null) warn(ln, `«${m[2]}» degan yo‘nalish topilmadi — pastdagi ro‘yxatdan tanlang.`); }
      else if (/^#/.test(t)) err(ln, 'Material nomi faqat bitta «#» bilan yoziladi.');
      else warn(ln, 'Birinchi «## ...» bo‘limidan oldingi bu qator e’tiborga olinmadi.');
      return;
    }
    if (sec.kind === 'lesson') return lessonLine(t, ln);
    if (sec.kind === 'cards') return cardLine(t, ln);
    return questionLine(t, ln);
  });
  closeSec();

  function lessonLine(t, ln) {
    let m;
    if (!t) { flushPara(); flushList(); return; }
    if ((m = /^###\s*(.+)$/.exec(t))) { flushPara(); flushList(); sec.blocks.push({ k: 'h', text: m[1] }); return; }
    if ((m = /^[-•*]\s+(.+)$/.exec(t))) { flushPara(); if (!list || list.ordered) { flushList(); list = { k: 'list', items: [] }; } list.items.push(m[1]); return; }
    if ((m = /^\d{1,3}[.)]\s+(.+)$/.exec(t))) { flushPara(); if (!list || !list.ordered) { flushList(); list = { k: 'list', ordered: true, items: [] }; } list.items.push(m[1]); return; }
    if ((m = /^>\s?(.*)$/.exec(t))) {
      flushPara(); flushList();
      const last = sec.blocks[sec.blocks.length - 1];
      if (last && last.k === 'note' && noteLn === ln - 1) last.text += ' ' + m[1]; else if (m[1]) sec.blocks.push({ k: 'note', text: m[1] });
      noteLn = ln; return;
    }
    if ((m = /^!\[([^\]]*)\]\((\S+)\)$/.exec(t)) || (m = /^!rasm\s+(\S+)\s*(?:\|\s*(.*))?$/i.exec(t))) {
      flushPara(); flushList();
      const [url, cap] = /^!\[/.test(t) ? [m[2], m[1]] : [m[1], m[2] || ''];
      if (!/^https:\/\/\S{4,600}$/.test(url)) { err(ln, 'Rasm havolasi https:// bilan boshlansin.'); return; }
      sec.blocks.push({ k: 'img', src: url, cap: cap || '' }); return;
    }
    flushList(); para.push(t);
  }
  function cardLine(t, ln) {
    if (!t) return;
    const seps = [' — ', ' – ', ' | ', '|', ' = ', ' - ', ': '];
    for (const sp of seps) {
      const i = t.indexOf(sp);
      if (i > 0 && i < t.length - sp.length) { const f = t.slice(0, i).trim(), b = t.slice(i + sp.length).trim(); if (f && b) { sec.cards.push({ f, b, ln }); return; } }
    }
    err(ln, 'Kartochkaning ikki tomoni bo‘lsin: «Atama — ta’rif».');
  }
  function questionLine(t, ln) {
    let m;
    if (!t) return;
    if ((m = /^(\d{1,3})\s*[.)]\s+(.+)$/.exec(t))) { closeQ(); q = { ln, q: m[2], o: [], marks: [], ans: null, src: '', ref: '', area: null }; return; }
    if (!q) {
      if (sec.kind === 'mock' && (m = /^vaqt\s*:\s*(\d{1,3})/i.exec(t))) { sec.minutes = +m[1]; return; }
      err(ln, 'Savol raqam bilan boshlansin: «1. Savol matni».'); return;
    }
    if ((m = /^([A-Da-d])\s*[).]\s*(.*)$/.exec(t))) {
      const k = LETTERS.indexOf(m[1].toUpperCase()); let txt = m[2];
      const star = new RegExp(`\\s*(\\*|✓|\\(to${AP}g${AP}ri\\))\\s*$`, 'i');
      if (star.test(txt)) { q.marks.push(k); txt = txt.replace(star, ''); }
      q.o[k] = txt.trim(); return;
    }
    if ((m = new RegExp(`^(javob|j|answer|to${AP}g${AP}ri javob)\\s*:\\s*(.*)$`, 'i').exec(t))) { q.ans = m[2].trim(); return; }
    if ((m = /^(izoh|tushuntirish|sabab|explanation)\s*:\s*(.*)$/i.exec(t))) { q.src = m[2].trim(); return; }
    if ((m = /^(manba|ref|source)\s*:\s*(.*)$/i.exec(t))) { q.ref = m[2].trim(); return; }
    if (sec.kind === 'mock' && (m = AREA_RE.exec(t))) { q.area = areaIdOf(m[2]); if (q.area == null) warn(ln, `«${m[2]}» degan yo‘nalish topilmadi.`); return; }
    if (q.o.length) { err(ln, 'Variantlardan keyingi bu qator tushunilmadi. «Javob:», «Izoh:» yoki yangi savol bo‘lsin.'); return; }
    q.q += ' ' + t;
  }
  return finish(out);
};

function newSec(kind, rest, ln) {
  rest = String(rest || '').trim();
  if (kind === 'lesson') return { kind, title: rest || 'Dars', blocks: [], ln };
  if (kind === 'cards') return { kind, title: rest || 'Kartochkalar', cards: [], ln };
  if (kind === 'exercise') return { kind, title: rest || 'Mashq', questions: [], ln };
  let minutes = null; const m = /(?:[|·,(]\s*)?(\d{1,3})\s*(?:daqiqa|daq|min(?:ut)?)\b\)?/i.exec(rest);
  if (m) { minutes = +m[1]; rest = rest.replace(m[0], '').replace(/\s*[|·,]\s*$/, '').trim(); }
  return { kind, title: rest || 'Mock imtihon', minutes, questions: [], ln };
}

function finishQ(q, sec, err) {
  const text = q.q.trim();
  const opts = q.o.filter((x) => x != null);
  let item = null;
  if (q.o.length) {
    if (opts.length !== q.o.length || opts.some((x) => !x)) { err(q.ln, 'Variantlar A dan boshlab ketma-ket va bo‘sh bo‘lmasin.'); return; }
    if (opts.length < 2) { err(q.ln, 'Kamida 2 ta variant kerak (A, B ...).'); return; }
    let k = null;
    if (q.marks.length > 1) { err(q.ln, 'Faqat bitta to‘g‘ri variantni belgilang.'); return; }
    if (q.marks.length === 1) k = q.marks[0];
    if (q.ans != null) {
      const a = q.ans.replace(/[).\s]+$/, '');
      const byLetter = /^[A-Da-d]$/.test(a) ? LETTERS.indexOf(a.toUpperCase()) : -1;
      const byText = opts.findIndex((o) => M.norm(o) === M.norm(q.ans));
      const v = byLetter >= 0 ? byLetter : byText;
      if (v < 0 || v >= opts.length) { err(q.ln, `«Javob: ${q.ans}» variantlarga mos kelmadi.`); return; }
      if (k != null && k !== v) { err(q.ln, 'Yulduzcha (*) va «Javob:» boshqa-boshqa variantni ko‘rsatyapti.'); return; }
      k = v;
    }
    if (k == null) { err(q.ln, 'To‘g‘ri javobni belgilang: variant oxiriga * qo‘ying yoki «Javob: B» deb yozing.'); return; }
    item = sec.kind === 'mock' ? { q: text, o: opts, answer: LETTERS[k] } : { t: 'choice', q: text, o: opts, a: k };
  } else if (q.ans) {
    const tf = tfOf(q.ans);
    if (sec.kind === 'exercise' && tf !== null) item = { t: 'tf', q: text, a: tf };
    else {
      const acc = q.ans.split(/\s*;\s*|\s+yoki\s+/i).map((x) => x.trim()).filter(Boolean);
      if (!acc.length) { err(q.ln, 'Javob bo‘sh.'); return; }
      item = sec.kind === 'mock' ? { q: text, accept: acc } : { t: 'gap', q: text, accept: acc };
    }
  } else { err(q.ln, 'Javob yo‘q: A–D variantlar yoki «Javob: ...» qatori kerak.'); return; }
  if (q.src) item.src = q.src;
  if (q.ref) item.ref = q.ref;
  if (sec.kind === 'mock' && q.area != null) item.area = q.area;
  item.ln = q.ln;
  sec.questions.push(item);
}

function finish(out) {
  const counts = { lesson: 0, cards: 0, exercise: 0, mock: 0 };
  if (!out.sections.length && !out.errors.length) out.errors.push({ ln: 1, msg: 'Kamida bitta bo‘lim kerak: «## Dars: ...», «## Kartochkalar: ...», «## Mashq: ...» yoki «## Mock: ...».' });
  if (out.sections.length > 20) out.errors.push({ ln: out.sections[20].ln, msg: 'Bitta materialda ko‘pi bilan 20 ta bo‘lim bo‘lsin.' });
  const ids = { lesson: 'l', cards: 'c', exercise: 'ex', mock: 'mock' };
  const steps = [];
  for (const s of out.sections) {
    counts[s.kind]++; s.id = ids[s.kind] + counts[s.kind];
    if (s.kind === 'lesson' && !s.blocks.length) out.errors.push({ ln: s.ln, msg: `«${s.title}» darsida matn yo‘q.` });
    if (s.kind === 'cards' && !s.cards.length) out.errors.push({ ln: s.ln, msg: `«${s.title}»: kartochka yo‘q.` });
    if ((s.kind === 'exercise' || s.kind === 'mock') && !s.questions.length) out.errors.push({ ln: s.ln, msg: `«${s.title}»: savol yo‘q.` });
    if (s.kind === 'mock') {
      if (!s.minutes) { s.minutes = Math.max(10, Math.round(s.questions.length * 1.5)); out.warns.push({ ln: s.ln, msg: `Mock vaqti yozilmagan — ${s.minutes} daqiqa qo‘yildi («## Mock: Nomi | 30 daqiqa»).` }); }
      s.questions.forEach((q, i) => { q.n = i + 1; });
      const runs = [];
      s.questions.forEach((q, i) => { const t = q.o ? 'Test topshiriqlari' : 'Ochiq topshiriqlar'; const r = runs[runs.length - 1];
        if (r && r.title === t) r.to = i + 1; else runs.push({ title: t, from: i + 1, to: i + 1 }); });
      s.parts = runs.length > 1 ? runs : [{ title: 'Topshiriqlar', from: 1, to: s.questions.length }];
      const ch = s.questions.filter((q) => q.o), op = s.questions.filter((q) => !q.o);
      s.rules = [`${s.questions.length} ta topshiriq, ${s.minutes} daqiqa.`,
        ch.length ? `${ch.length === s.questions.length ? 'Har bir topshiriqda' : 'Test topshiriqlarida'} berilgan javoblardan bittasini tanlang.` : null,
        op.length ? 'Ochiq topshiriqlarda javobni o‘zingiz yozing (son yoki so‘z).' : null,
        'Sahifani yopsangiz ham vaqt to‘xtamaydi; vaqt tugaganda ish o‘zi topshiriladi.',
        'Natija va to‘g‘ri javoblar topshirgandan keyin ko‘rinadi.'].filter(Boolean);
    }
    steps.push({ x: s.id, t: (s.kind === 'lesson' ? `Dars: ${s.title}` : s.kind === 'cards' ? (s.title === 'Kartochkalar' ? 'Kartochkalar' : `Kartochkalar: ${s.title}`)
      : s.kind === 'exercise' ? `Mashq: ${s.questions.length} savol` : `${s.title} · ${s.minutes} daqiqa`).slice(0, 80) });
  }
  const clean = (s) => { const o = Object.assign({}, s); delete o.ln;
    if (o.cards) o.cards = o.cards.map(({ f, b }) => ({ f, b }));
    if (o.questions) o.questions = o.questions.map((q) => { const c = Object.assign({}, q); delete c.ln; return c; });
    return o; };
  const content = { sections: out.sections.map(clean) };
  const stats = { lessons: counts.lesson, cards: out.sections.filter((s) => s.kind === 'cards').reduce((a, s) => a + s.cards.length, 0),
    questions: out.sections.filter((s) => s.questions).reduce((a, s) => a + s.questions.length, 0), mocks: counts.mock, exercises: counts.exercise };
  out.errors.sort((a, b) => a.ln - b.ln);
  return { ok: !out.errors.length, title: out.title || (out.sections[0] && out.sections[0].title) || '', note: out.note, xp: out.xp, area: out.area,
    content, steps, errors: out.errors, warns: out.warns, stats, sections: out.sections };
}

function parseJSON(src) {
  let o; try { o = JSON.parse(src); } catch (e) { return { ok: false, errors: [{ ln: 1, msg: 'JSON o‘qilmadi: ' + e.message }], warns: [], sections: [], stats: {} }; }
  const content = o.content && Array.isArray(o.content.sections) ? o.content : Array.isArray(o.sections) ? { sections: o.sections } : null;
  if (!content) return { ok: false, errors: [{ ln: 1, msg: 'JSON ichida «sections» ro‘yxati yo‘q.' }], warns: [], sections: [], stats: {} };
  const secs = content.sections;
  const stats = { lessons: secs.filter((s) => s.kind === 'lesson').length, cards: secs.filter((s) => s.kind === 'cards').reduce((a, s) => a + (s.cards || []).length, 0),
    questions: secs.reduce((a, s) => a + (s.questions || []).length, 0), mocks: secs.filter((s) => s.kind === 'mock').length, exercises: secs.filter((s) => s.kind === 'exercise').length };
  return { ok: true, json: true, title: o.title || (secs[0] && secs[0].title) || '', note: o.note || '', xp: o.xp || null, area: o.area != null ? areaIdOf(o.area) : null,
    content, steps: o.steps || null, errors: [], warns: [], stats, sections: secs };
}

/* ------------------------------------------------------------ material → text (to edit an uploaded one) */
M.materialToText = (mt) => {
  const L = ['# ' + mt.title]; if (mt.note) L.push('Izoh: ' + mt.note);
  let lossy = false;
  for (const s of (mt.content && mt.content.sections) || []) {
    L.push('');
    if (s.kind === 'lesson') {
      L.push('## Dars: ' + s.title);
      for (const b of s.blocks || []) {
        if (b.k === 'p') L.push(b.text, '');
        else if (b.k === 'h') L.push('### ' + b.text);
        else if (b.k === 'note') L.push('> ' + b.text, '');
        else if (b.k === 'list') { (b.items || []).forEach((it, i) => L.push((b.ordered ? `${i + 1}) ` : '- ') + it)); L.push(''); }
        else if (b.k === 'img') L.push(`![${b.cap || ''}](${b.src})`, '');
        else lossy = true;
      }
    } else if (s.kind === 'cards') {
      L.push(s.title === 'Kartochkalar' ? '## Kartochkalar' : '## Kartochkalar: ' + s.title);
      for (const c of s.cards || []) L.push(`${c.f} — ${c.b}`);
    } else {
      L.push(s.kind === 'mock' ? `## Mock: ${s.title} | ${s.minutes} daqiqa` : '## Mashq: ' + s.title);
      (s.questions || []).forEach((q, i) => {
        L.push(`${i + 1}. ${q.q}`);
        if (q.o) q.o.forEach((o, k) => L.push(`${LETTERS[k]}) ${o}${(s.kind === 'mock' ? q.answer === LETTERS[k] : q.a === k) ? ' *' : ''}`));
        else if (q.t === 'tf') L.push('Javob: ' + (q.a ? 'to‘g‘ri' : 'noto‘g‘ri'));
        else if (q.accept) L.push('Javob: ' + q.accept.join('; '));
        if (s.kind === 'mock' && q.area && M.AREA[q.area]) L.push('Yo‘nalish: ' + M.AREA[q.area]);
        if (q.src) L.push('Izoh: ' + q.src);
        if (q.ref) L.push('Manba: ' + q.ref);
        L.push('');
      });
    }
  }
  return { text: L.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', lossy };
};

/* ------------------------------------------------------------ the page */
const SAMPLE = `# Kasrlar bilan ishlash
Izoh: 5–6-sinf, takrorlash uchun
XP: 10

## Dars: Kasr nima?
Kasr — butun narsaning teng bo‘laklarini bildiradi. Masalan, olma 4 ta teng bo‘lakka bo‘linib, 3 bo‘lagi olinsa, 3/4 qismi olingan bo‘ladi.

### Surat va maxraj
- Maxraj (pastdagi son) — butun nechta teng bo‘lakka bo‘linganini ko‘rsatadi.
- Surat (yuqoridagi son) — shu bo‘laklardan nechtasi olinganini ko‘rsatadi.

> Maxraji bir xil kasrlarni qo‘shishda faqat suratlar qo‘shiladi: 1/5 + 2/5 = 3/5.

## Kartochkalar
Surat — kasr chizig‘ining ustidagi son
Maxraj — kasr chizig‘ining ostidagi son
To‘g‘ri kasr — surati maxrajidan kichik kasr (masalan, 3/7)
Noto‘g‘ri kasr — surati maxrajiga teng yoki undan katta kasr (masalan, 9/4)

## Mashq: Tez tekshiruv
1. 2/9 + 5/9 nechaga teng?
A) 7/18
B) 7/9 *
C) 10/9
D) 3/9
Izoh: Maxrajlar bir xil, shuning uchun suratlar qo‘shiladi: 2 + 5 = 7.

2. 7/4 — noto‘g‘ri kasr.
Javob: to‘g‘ri

3. 1/2 kasrni maxraji 10 bo‘lgan kasr ko‘rinishida yozing: ___/10
Javob: 5; 5/10
`;
const HELP = [
  ['# Nomi', 'Material nomi (birinchi qator). Keyin «Izoh:» va «XP:» qo‘shish mumkin.'],
  ['## Dars: Sarlavha', 'Oddiy qatorlar — matn. «### » kichik sarlavha, «- » ro‘yxat, «1) » raqamli ro‘yxat, «> » eslatma, ![izoh](https://...) rasm.'],
  ['## Kartochkalar', 'Har qatorda bitta kartochka: «Atama — ta’rif» (| = : ham bo‘ladi).'],
  ['## Mashq: Sarlavha', '«1. Savol», keyin «A) ... B) ...», to‘g‘risining oxiriga * qo‘ying yoki «Javob: B» yozing.'],
  ['Javob: to‘g‘ri', 'To‘g‘ri / noto‘g‘ri savoli (faqat Mashqda).'],
  ['Javob: 12; o‘n ikki', 'Yozma javob. Bir nechta to‘g‘ri yozilishi «;» bilan ajratiladi.'],
  ['Izoh: ...', 'Savoldan keyin: javobni tushuntirish (o‘quvchi javob bergach ko‘radi).'],
  ['## Mock: Nomi | 30 daqiqa', 'Vaqtli imtihon. Savollar xuddi Mashqdagidek; har savolga «Yo‘nalish: ...» yozish mumkin.'],
  ['{ ... }', 'Tayyor JSON fayl ham yuklanadi (platformaning o‘z formatida).'],
];
const BANNERS = ['violet', 'teal', 'sky', 'rose', 'emerald', 'ink', 'amber'];
const bannerFor = (a) => (a === 0 ? 'amber' : BANNERS[Math.max(0, M.AREA_IDS.indexOf(a)) % BANNERS.length]);
const KIND_LABEL = { lesson: ['book', 'Dars'], cards: ['cards', 'Kartochkalar'], exercise: ['pen', 'Mashq'], mock: ['clock', 'Mock imtihon'] };

async function viewUpload(id) {
  const main = M.page({ title: id ? 'Materialni tahrirlash' : 'Material yuklash', back: id ? '#/t/material/' + id : '#/t/topshiriqlar', tabs: 'teacher', cls: 'wide' });
  M.loading(main);
  const mt = id ? await call('t_material', { p_id: id }) : null;
  let start = LS.get('updraft') || '';
  let lossy = false;
  if (mt) { const r = M.materialToText(mt); lossy = r.lossy; start = lossy ? JSON.stringify({ title: mt.title, note: mt.note, content: mt.content }, null, 1) : r.text; }
  const ta = h('textarea', { class: 'inp up-ta', id: 'upText', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
    placeholder: 'Matnni shu yerga qo‘ying yoki «Namuna» tugmasini bosing.\n\n# Material nomi\n\n## Dars: ...\n## Kartochkalar\n## Mashq: ...\n## Mock: ... | 30 daqiqa' }, start);
  const ids = [...M.AREA_IDS, 0];
  const area = h('select', { class: 'inp', id: 'upArea' }, ids.map((a) => h('option', { value: a, selected: mt ? mt.area === a : a === ids[0] }, M.AREA[a])));
  const xp = h('input', { class: 'inp', id: 'upXp', type: 'number', min: '1', max: '200', value: mt ? mt.xp : 10 });
  const landing = h('input', { type: 'checkbox', id: 'upLanding', checked: mt ? mt.role === 'landing' : false });
  const prev = h('div', { class: 'up-prev', id: 'upPrev', 'aria-live': 'polite' });
  const help = h('div', { class: 'card up-help hidden' }, h('h3', null, 'Yozish qoidalari'),
    h('table', { class: 'tbl' }, h('tbody', null, HELP.map(([k, v]) => h('tr', null, h('td', null, h('code', null, k)), h('td', null, v))))));
  const gotoLine = (ln) => { const lines = ta.value.split('\n'); let a = 0; for (let i = 0; i < ln - 1 && i < lines.length; i++) a += lines[i].length + 1;
    ta.focus(); ta.setSelectionRange(a, a + (lines[ln - 1] || '').length); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20; ta.scrollTop = Math.max(0, (ln - 4) * lh); };
  let last = null;
  const draw = () => {
    const r = last = M.parseMaterial(ta.value);
    if (r.area != null && !mt && !area.dataset.touched) area.value = String(r.area);
    if (r.xp && !xp.dataset.touched) xp.value = r.xp;
    if (!ta.value.trim()) { fill(prev, h('div', { class: 'card empty' }, icon('upload'), h('h3', null, 'Hali matn yo‘q'), h('p', null, 'Chap tomonga matn qo‘ying, fayl tanlang yoki «Namuna»ni bosing — natija shu yerda darhol ko‘rinadi.'))); return; }
    fill(prev,
      h('div', { class: 'card up-sum' + (r.ok ? '' : ' bad') }, h('div', { class: 'row between nw' }, h('div', { style: 'min-width:0' },
          h('small', { class: 'muted' }, r.json ? 'JSON' : 'Matn'), h('h3', { style: 'margin:2px 0 0' }, r.title || 'Nomsiz material'), r.note ? h('div', { class: 'small muted' }, r.note) : null),
        h('span', { class: 'badge ' + (r.ok ? 'done' : 'bad') }, r.ok ? 'Tayyor' : `${r.errors.length} ta xato`)),
        h('div', { class: 'chips', style: 'margin-top:10px' }, r.stats.lessons ? h('span', { class: 'chip' }, `${r.stats.lessons} dars`) : null,
          r.stats.cards ? h('span', { class: 'chip' }, `${r.stats.cards} kartochka`) : null, r.stats.questions ? h('span', { class: 'chip' }, `${r.stats.questions} savol`) : null,
          r.stats.mocks ? h('span', { class: 'chip' }, `${r.stats.mocks} mock`) : null)),
      r.errors.length ? h('div', { class: 'card up-errs' }, h('h4', null, 'Tuzatish kerak'), r.errors.slice(0, 30).map((e) => h('button', { class: 'up-err', type: 'button', onclick: () => gotoLine(e.ln) }, h('b', null, `${e.ln}-qator`), h('span', null, e.msg)))) : null,
      r.warns.length ? h('div', { class: 'card up-warns' }, r.warns.slice(0, 10).map((e) => h('button', { class: 'up-err warn', type: 'button', onclick: () => gotoLine(e.ln) }, h('b', null, `${e.ln}-qator`), h('span', null, e.msg)))) : null,
      (r.sections || []).map((s) => { const [ic, kl] = KIND_LABEL[s.kind] || ['doc', s.kind];
        const n = s.kind === 'lesson' ? `${(s.blocks || []).length} blok` : s.kind === 'cards' ? `${(s.cards || []).length} kartochka` : `${(s.questions || []).length} savol${s.kind === 'mock' ? ` · ${s.minutes} daqiqa` : ''}`;
        return h('div', { class: 'card row nw up-sec' }, h('div', { class: 'sheet-step', style: 'margin:0' }, h('div', { class: 'kind' }, icon(ic))),
          h('div', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'small muted' }, `${kl} · ${n}`)),
          !r.json && s.ln ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Matnda ko‘rsatish', onclick: () => gotoLine(s.ln) }, icon('search', 's')) : null); }));
  };
  let tmr = 0;
  ta.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { if (!mt) LS.set('updraft', ta.value); draw(); }, 220); });
  area.addEventListener('change', () => { area.dataset.touched = '1'; });
  xp.addEventListener('input', () => { xp.dataset.touched = '1'; });
  const fileIn = h('input', { type: 'file', accept: '.txt,.md,.json,text/plain,application/json', class: 'hidden', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 1.5e6) { M.toast('Fayl juda katta (1,5 MB gacha).', 'bad'); return; }
    ta.value = await f.text(); if (!mt) LS.set('updraft', ta.value); draw(); M.toast(`«${f.name}» o‘qildi`, 'ok'); e.target.value = ''; } });
  const err = h('div', { class: 'err' });
  const save = h('button', { class: 'btn big block', id: 'upSave' }, icon('check', 's'), mt ? 'O‘zgarishlarni saqlash' : 'Qoralama sifatida saqlash');
  save.onclick = async () => {
    err.textContent = '';
    const r = M.parseMaterial(ta.value);
    if (!ta.value.trim()) { err.textContent = 'Avval matn kiriting.'; return; }
    if (!r.ok) { err.textContent = 'Avval xatolarni tuzating (o‘ng tomonda ro‘yxat).'; M.snd('no'); return; }
    if (!r.title || r.title.length < 2) { err.textContent = 'Material nomini birinchi qatorda «# Nomi» deb yozing.'; return; }
    const a = +area.value;
    const p = { id: mt ? mt.id : undefined, title: r.title.slice(0, 80), note: r.note || '', area: landing.checked ? 0 : a, xp: Math.max(1, Math.min(200, +xp.value || 10)),
      role: landing.checked ? 'landing' : 'study', banner: mt && mt.banner ? mt.banner : bannerFor(a), content: r.content, steps: r.steps || undefined };
    if (mt && mt.maps && !(await M.confirm('Bu material e’lon qilingan xaritada bor. O‘zgarishlar o‘quvchilarga darhol ko‘rinadi, material yana «tekshirilmagan» bo‘ladi. Saqlansinmi?', 'Ha, saqlash'))) return;
    M.busy(save, true, '');
    try {
      const res = await call('t_material_save', { p_mat: p });
      if (!mt) LS.del('updraft');
      M.snd('done'); M.toast(mt ? 'Saqlandi' : 'Material qoralama sifatida saqlandi. Ko‘rib chiqing va tasdiqlang.', 'ok');
      location.hash = '#/t/material/' + res.id;
    } catch (e) { err.textContent = M.msgOf(e); M.busy(save, false, mt ? 'O‘zgarishlarni saqlash' : 'Qoralama sifatida saqlash'); }
  };
  fill(main,
    lossy ? h('div', { class: 'proof' }, icon('info'), h('div', null, 'Bu materialda matn formatida yozib bo‘lmaydigan qismlar bor, shuning uchun u JSON ko‘rinishida ochildi.')) : null,
    h('div', { class: 'up-grid' },
      h('div', { class: 'up-left' },
        h('div', { class: 'card' },
          h('div', { class: 'row between' }, h('h2', { style: 'margin:0' }, mt ? mt.title : 'Istalgan fan bo‘yicha material'),
            h('div', { class: 'row' },
              mt ? null : h('button', { class: 'btn sm ghost', type: 'button', id: 'upSample', onclick: async () => { if (ta.value.trim() && !(await M.confirm('Yozilgan matn namuna bilan almashtirilsinmi?', 'Ha'))) return; ta.value = SAMPLE; LS.set('updraft', SAMPLE); draw(); } }, icon('spark', 's'), 'Namuna'),
              h('label', { class: 'btn sm ghost', style: 'cursor:pointer' }, icon('upload', 's'), 'Fayldan', fileIn),
              h('button', { class: 'btn sm ghost', type: 'button', onclick: () => help.classList.toggle('hidden') }, icon('info', 's'), 'Qoidalar'))),
          mt ? null : h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'Dars, kartochkalar, mashq va mock imtihonni oddiy matn bilan yozing (Word’dan nusxa olsa ham bo‘ladi). Saqlangach material qoralama bo‘ladi: ko‘rib chiqasiz, tasdiqlaysiz va guruhga e’lon qilasiz.')),
        help,
        h('div', { class: 'row up-opts' },
          h('label', { class: 'field grow' }, h('span', null, 'Yo‘nalish'), area),
          h('label', { class: 'field', style: 'width:110px' }, h('span', null, 'XP (har qadam)'), xp)),
        h('label', { class: 'switch', style: 'margin:0 0 10px' }, landing, h('span', null, h('b', null, 'Bosh sahifadagi 1 daqiqalik sinov'), h('br'), h('span', { class: 'small muted' }, 'Faqat variantli savollardan iborat bitta «Mashq» bo‘lsa'))),
        ta, err, save),
      h('div', { class: 'up-right' }, h('div', { class: 'up-sticky' }, h('h3', { class: 'up-ph' }, 'Oldindan ko‘rish'), prev))));
  draw();
}

M.on(/^t\/yuklash(?:\/([a-z0-9-]+))?$/, viewUpload, 'teacher');
})();
