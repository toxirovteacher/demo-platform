/* Platform · paper tests: answer-sheet scanner (camera or photo), results, release, tests editor.
   Kept from version 1, restyled. The sheet reader runs in a worker (omr.js). */
(function () {
'use strict';
const { h, fill, icon, rpc, S, LS } = M;
const T = () => M.tTok();
const call = (fn, args = {}) => rpc(fn, Object.assign({ p_token: T() }, args));
const PPM_MIN = 3.0;
S.results = S.results || {};
const areaMax = (areas) => { const m = { 1: 0, 2: 0, 3: 0 }; for (const c of areas || '') m[c] = (m[c] || 0) + 1; return m; };
const score = (test, answers, open) => { const s = { mcq: 0, open_ok: 0, a1: 0, a2: 0, a3: 0 };
  for (let i = 0; i < 35; i++) if (answers[i] === test.key[i]) { s.mcq++; s['a' + test.areas[i]]++; }
  for (let i = 0; i < 10; i++) if (open[i] === 1 || open[i] === '1') { s.open_ok++; s['a' + test.areas[35 + i]]++; }
  s.total = s.mcq + s.open_ok; return s; };
const ranks = (rows) => { let last = null, r = 0; return rows.map((x, i) => { if (x.total !== last) { r = i + 1; last = x.total; } return r; }); };
async function loadTeacher(force) {
  if (!force && S.tests && S.students) return;
  const [tests, students] = await Promise.all([call('t_tests'), call('t_students')]); S.tests = tests; S.students = students;
}
async function loadResults(id, force) { if (!force && S.results[id]) return S.results[id]; S.results[id] = await call('t_results', { p_test: id }); return S.results[id]; }
const curTest = () => { const id = LS.get('test'); return (S.tests || []).find((t) => t.id === id) || (S.tests || [])[0] || null; };
const subnav = (cur) => h('div', { class: 'seg', style: 'margin-bottom:14px' }, [['t/qogoz', 'Natijalar'], ['t/skaner', 'Tekshirish'], ['t/testlar', 'Testlar']].map(([p, l]) => h('button', { class: cur === p ? 'on' : '', onclick: () => { location.hash = '#/' + p; } }, l)));
const page = (cur, title) => { const main = M.page({ title, tabs: 'teacher' }); main.append(subnav(cur)); return main; };

/* ------------------------------------------------------------ worker + camera */
const OMRW = {
  w: null, seq: 0, pend: new Map(),
  init() { if (this.w) return; this.w = new Worker('worker.js?v=3a3a4d328d');
    this.w.onmessage = (e) => { const m = e.data, p = this.pend.get(m.id); if (!p) return; this.pend.delete(m.id); m.error ? p.rej(new Error(m.error)) : p.res(m); };
    this.w.onerror = () => { for (const p of this.pend.values()) p.rej(new Error('worker')); this.pend.clear(); }; },
  call(type, g, w, hh) { this.init(); const id = ++this.seq; return new Promise((res, rej) => { this.pend.set(id, { res, rej }); this.w.postMessage({ type, id, w, h: hh, buf: g.buffer }, [g.buffer]); }); },
};
function toGray(img, w, hh) { const d = img.data, g = new Uint8Array(w * hh); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return g; }
const work = document.createElement('canvas');
function grabFrom(src, sw, sh, maxSide) {
  const sc = Math.min(1, maxSide / Math.max(sw, sh)), w = Math.round(sw * sc), hh = Math.round(sh * sc);
  work.width = w; work.height = hh; const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, hh); return { g: toGray(ctx.getImageData(0, 0, w, hh), w, hh), w, h: hh, sc };
}
const Cam = {
  st: null, video: null, ov: null, say: null, timer: null, busy: false, hist: [], needClear: false, paused: false, onShot: null, lastC: null,
  async start(video, ov, say, onShot) {
    this.video = video; this.ov = ov; this.say = say; this.onShot = onShot; this.hist = []; this.needClear = false; this.paused = false;
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    this.st = st; video.srcObject = st; video.setAttribute('playsinline', ''); video.muted = true;
    await video.play().catch(() => {});
    try { const tr = st.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {}; if (caps.focusMode && caps.focusMode.includes('continuous')) await tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
    this.loop();
  },
  stop() { clearTimeout(this.timer); this.timer = null; if (this.st) this.st.getTracks().forEach((t) => t.stop()); this.st = null; if (this.video) this.video.srcObject = null; },
  on() { return !!this.st; },
  async loop() {
    if (!this.st) return; const v = this.video;
    if (!this.paused && !this.busy && v.videoWidth) {
      this.busy = true;
      try { const fr = grabFrom(v, v.videoWidth, v.videoHeight, 960); const r = await OMRW.call('preview', fr.g, fr.w, fr.h); if (!this.paused) { this.draw(r, fr); this.decide(r, fr); } } catch (e) { console.warn(e); }
      this.busy = false;
    }
    if (this.st) this.timer = setTimeout(() => this.loop(), 160);
  },
  draw(r, fr) {
    const c = this.ov, W = c.clientWidth, H = c.clientHeight; if (!W) return;
    const dpr = window.devicePixelRatio || 1; c.width = W * dpr; c.height = H * dpr;
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!r.found) return;
    const k = W / fr.w; ctx.lineWidth = 4; ctx.strokeStyle = '#2FBF8A'; ctx.fillStyle = 'rgba(47,191,138,.14)';
    ctx.beginPath(); r.q.forEach((p, i) => (i ? ctx.lineTo(p[0] * k, p[1] * k) : ctx.moveTo(p[0] * k, p[1] * k))); ctx.closePath(); ctx.fill(); ctx.stroke();
  },
  decide(r, fr) {
    if (!r.found) { this.hist = []; this.needClear = false; this.say('Varaqni ramkaga joylang — 4 ta qora burchak ko‘rinsin'); return; }
    const v = this.video, capSc = Math.min(1, 2600 / Math.max(v.videoWidth, v.videoHeight)), ppm = r.ppm / fr.sc * capSc;
    const c = [(r.q[0][0] + r.q[2][0]) / 2 / fr.w, (r.q[0][1] + r.q[2][1]) / 2 / fr.h];
    if (this.needClear) { if (this.lastC && Math.hypot(c[0] - this.lastC[0], c[1] - this.lastC[1]) > 0.22) this.needClear = false; else { this.say('Keyingi varaqni qo‘ying (yoki «Suratga olish»)'); return; } }
    if (ppm < PPM_MIN * 1.08) { this.hist = []; this.say('Telefonni varaqqa yaqinroq tuting'); return; }
    this.hist.push(r.q.map((p) => [p[0] / fr.w, p[1] / fr.h])); if (this.hist.length > 3) this.hist.shift();
    const steady = this.hist.length === 3 && this.hist.every((q, i) => i === 0 || q.every((p, j) => Math.hypot(p[0] - this.hist[i - 1][j][0], p[1] - this.hist[i - 1][j][1]) < 0.012));
    if (steady) { this.say('Ushlab turing…', true); this.lastC = c; this.shoot(); } else this.say('Varaq topildi — qimirlatmang', true);
  },
  shoot() { if (!this.st) return; this.paused = true; this.hist = []; const v = this.video, fr = grabFrom(v, v.videoWidth, v.videoHeight, 2600); const ctx = this.ov.getContext('2d'); ctx.clearRect(0, 0, this.ov.width, this.ov.height); this.onShot(fr); },
  resume(needClear) { this.paused = false; this.needClear = !!needClear; this.hist = []; },
};
const prevStop = M.stopAll; M.stopAll = () => { Cam.stop(); if (prevStop) prevStop(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && Cam.on()) { Cam.stop(); if (location.hash === '#/t/skaner') M.route(true); } });
async function fileToFrame(file) {
  let src, W, H;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); W = src.width; H = src.height; }
  catch (e) { src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Rasmni ochib bo‘lmadi')); im.src = URL.createObjectURL(file); }); W = src.naturalWidth; H = src.naturalHeight; }
  return grabFrom(src, W, H, 2600);
}
function cropCanvas(res, box, pad = 1.2) {
  const { PW, PH, S: s } = res, rect = res.rectArr;
  const x0 = Math.max(0, Math.floor((box[0] - pad) * s)), y0 = Math.max(0, Math.floor((box[1] - pad) * s)), x1 = Math.min(PW, Math.ceil((box[2] + pad) * s)), y1 = Math.min(PH, Math.ceil((box[3] + pad) * s));
  const w = x1 - x0, hh = y1 - y0, c = h('canvas', { class: 'crop' }); c.width = w; c.height = hh;
  const vals = []; for (let y = 0; y < hh; y += 2) for (let x = 0; x < w; x += 2) vals.push(rect[(y0 + y) * PW + x0 + x]);
  vals.sort((a, b) => a - b); const lo = vals[Math.floor(vals.length * 0.01)] || 0, hi = Math.max(lo + 40, vals[Math.floor(vals.length * 0.92)] || 255);
  const ctx = c.getContext('2d'), im = ctx.createImageData(w, hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { let v = (rect[(y0 + y) * PW + x0 + x] - lo) * 255 / (hi - lo); v = v < 0 ? 0 : v > 255 ? 255 : v; const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  ctx.putImageData(im, 0, 0); return c;
}

/* ------------------------------------------------------------ scanner page */
async function viewScan() {
  const main = page('t/skaner', 'Qog‘oz test');
  await loadTeacher();
  if (!S.tests.length) { main.append(h('div', { class: 'card empty' }, icon('doc'), h('h3', null, 'Avval test qo‘shing'), h('p', null, 'Tekshirish uchun javoblar kaliti kerak.'), h('a', { class: 'btn', href: '#/t/testlar' }, 'Testlar'))); return; }
  let test = curTest();
  const qBox = h('div');
  const pending = () => M.Q.all().filter((x) => x.fn === 't_result_save');
  const showQueue = () => { const n = pending().length; fill(qBox, n ? h('div', { class: 'queue' }, h('span', { class: 'grow' }, `${n} ta natija internet yo‘qligi sababli hali yuborilmagan.`),
    h('button', { class: 'btn sm', onclick: async () => { const k = await M.Q.flush(); S.results = {}; M.toast(k ? `${k} ta yuborildi` : 'Hali internet yo‘q', k ? 'ok' : 'bad'); showQueue(); updCount(); } }, 'Yuborish')) : null); };
  const count = h('span', { class: 'badge' });
  const updCount = async () => { try { const r = await loadResults(test.id); count.textContent = `Tekshirilgan: ${r.length}`; } catch (e) { count.textContent = ''; } };
  const sel = h('select', { class: 'inp', id: 'testSel', onchange: () => { LS.set('test', sel.value); test = curTest(); updCount(); } }, S.tests.map((t) => h('option', { value: t.id, selected: t.id === test.id }, `${t.title} (${M.fmtDate(t.date)})`)));
  const video = h('video', { muted: true, autoplay: true, playsinline: true }), ov = h('canvas', { class: 'ov' }), msg = h('div', { class: 'scanmsg' }, 'Kamera yoqilmoqda…');
  const wrap = h('div', { class: 'scanwrap hidden' }, video, ov, msg);
  const say = (t, good) => { msg.textContent = t; msg.classList.toggle('go', !!good); };
  const file = h('input', { type: 'file', accept: 'image/*', class: 'hidden', id: 'fileIn' });
  const bCam = h('button', { class: 'btn block big', id: 'camBtn' }, icon('cam', 's'), 'Kamera bilan tekshirish');
  const bShot = h('button', { class: 'btn gold grow hidden', id: 'shotBtn' }, 'Suratga olish'), bStop = h('button', { class: 'btn ghost hidden', id: 'stopBtn' }, 'To‘xtatish');
  const bFile = h('button', { class: 'btn ghost block big', id: 'fileBtn', onclick: () => file.click() }, icon('img', 's'), 'Rasm orqali tekshirish');
  main.append(qBox, h('div', { class: 'card' }, h('div', { class: 'row between', style: 'margin-bottom:8px' }, h('h3', { style: 'margin:0' }, 'Varaqlarni tekshirish'), count),
      h('label', { class: 'field', style: 'margin-bottom:0' }, h('span', null, 'Qaysi test?'), sel)),
    wrap, h('div', { class: 'row', style: 'margin-bottom:10px' }, bShot, bStop), bCam, h('div', { style: 'height:10px' }), bFile, file,
    h('div', { class: 'card small muted', style: 'margin-top:14px' }, h('b', null, 'Maslahat: '), 'varaqni tekis stolga qo‘ying, yorug‘ joyda, telefonni varaq ustida ushlang — 4 ta qora burchak ekranda ko‘rinsin. Varaq topilgach, ilova o‘zi suratga oladi.',
      h('div', { style: 'margin-top:8px' }, h('a', { href: 'javoblar-varaqasi.pdf', target: '_blank', rel: 'noopener' }, 'Javoblar varaqasini yuklab olish (PDF, A4)'))));
  showQueue(); updCount();
  const camUi = (on) => { wrap.classList.toggle('hidden', !on); bShot.classList.toggle('hidden', !on); bStop.classList.toggle('hidden', !on); bCam.classList.toggle('hidden', on); };
  const process = async (fr, fromCam) => {
    const wait = M.modal({ title: 'O‘qilmoqda…', body: h('div', { class: 'center', style: 'padding:24px' }, h('span', { class: 'spin dark' }), h('p', { class: 'muted' }, 'Varaq o‘qilmoqda, bir necha soniya…')) });
    let res;
    try { res = await OMRW.call('analyze', fr.g, fr.w, fr.h); } catch (e) { wait.close(); M.toast('Varaqni o‘qib bo‘lmadi: ' + e.message, 'bad'); if (fromCam) Cam.resume(false); return; }
    wait.close();
    review(res, test, (outcome) => { if (outcome === 'saved') { updCount(); showQueue(); } if (fromCam && Cam.on()) Cam.resume(outcome === 'saved'); });
  };
  bCam.onclick = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { M.toast('Bu brauzerda kamera ishlamaydi — «Rasm orqali tekshirish»dan foydalaning.', 'bad'); return; }
    camUi(true); say('Kamera yoqilmoqda…');
    try { await Cam.start(video, ov, say, (fr) => process(fr, true)); } catch (e) { camUi(false); M.toast('Kamerani ochib bo‘lmadi. Brauzerga kameraga ruxsat bering yoki rasm yuklang.', 'bad'); }
  };
  bStop.onclick = () => { Cam.stop(); camUi(false); };
  bShot.onclick = () => { if (Cam.on()) Cam.shoot(); };
  file.onchange = async () => { const f = file.files && file.files[0]; file.value = ''; if (!f) return; try { const fr = await fileToFrame(f); process(fr, false); } catch (e) { M.toast(e.message || 'Rasmni ochib bo‘lmadi', 'bad'); } };
}
function review(res, test, done) {
  const fail = (title, text) => { const m = M.modal({ title, body: h('p', null, text), foot: h('button', { class: 'btn block', onclick: () => m.close() }, 'Qayta urinish'), onClose: () => done('retry') }); };
  if (!res.found) return fail('Varaq topilmadi', 'Javoblar varaqasi topilmadi. Varaqning 4 ta qora burchagi suratda to‘liq ko‘rinishi kerak.');
  if (res.far) return fail('Varaq juda kichik', 'Varaq suratda juda kichik chiqdi. Telefonni yaqinroq tuting yoki suratni sifatliroq oling.');
  if (!res.dec.aligned) return fail('Varaqni aniq o‘qib bo‘lmadi', 'Varaq bukilgan yoki surat xira. Varaqni tekis stolga qo‘yib, yorug‘ joyda qayta suratga oling.');
  res.rectArr = new Uint8Array(res.rect);
  const d = res.dec;
  const ans = d.answers.map((a) => a || '-'), flag = d.flags.map((f) => f === 'multi' || f === 'faint' || f === 'blank'), edited = new Set();
  const open = d.open.map((o) => (o.blank ? 0 : null));
  const students = (S.students || []).filter((s) => s.active !== false);
  const byId = (id) => students.find((s) => s.id === id);
  const idRead = d.idDigits.map((x) => (/^\d$/.test(x) ? x : '?')).join('');
  let student = /^\d{5}$/.test(idRead) ? byId(idRead) : null;
  const sc = h('div', { class: 'sc' }), save = h('button', { class: 'btn', id: 'rvSave' }, 'Saqlash');
  const idShow = h('div', { class: 'idbox' }, d.idDigits.map((x, i) => h('span', { class: d.idFlags[i] && d.idFlags[i] !== '' ? 'flag' : '' }, /^\d$/.test(x) ? x : x === '*' ? '×' : '?')));
  const whoLine = h('div', { class: 'wl', id: 'rvWho' });
  const idIn = h('input', { class: 'inp num', inputmode: 'numeric', maxlength: '5', value: idRead.replace(/\?/g, ''), id: 'rvId', placeholder: 'ID' });
  const pick = h('select', { class: 'inp', id: 'rvPick' }, h('option', { value: '' }, '— ro‘yxatdan tanlang —'),
    M.groupsOf(students).map((g) => h('optgroup', { label: g || 'Guruhsiz' }, students.filter((s) => s.group === g).map((s) => h('option', { value: s.id }, `${s.name} (${s.id})`)))));
  const prev = () => (student && S.results[test.id] ? S.results[test.id].find((r) => r.id === student.id) : null);
  const showWho = () => {
    if (student) { const p = prev(); whoLine.className = 'wl ok'; fill(whoLine, '✓ ', student.name, student.group ? `, ${student.group}` : '', p ? h('div', { class: 'small', style: 'color:var(--warn);margin-top:4px' }, `Bu o‘quvchining natijasi bor (${p.total}/45). Saqlasangiz, yangisi bilan almashtiriladi.`) : null); pick.value = student.id; }
    else { whoLine.className = 'wl bad'; fill(whoLine, idRead.includes('?') ? '⚠ ID to‘liq o‘qilmadi. ID ni yozing yoki ro‘yxatdan tanlang.' : `⚠ ${idRead} ID li o‘quvchi ro‘yxatda yo‘q. To‘g‘ri o‘quvchini tanlang.`); }
    upd();
  };
  idIn.oninput = () => { const v = idIn.value.replace(/\D/g, ''); idIn.value = v; student = v.length === 5 ? byId(v) || null : null; if (!student) pick.value = ''; showWho(); };
  pick.onchange = () => { student = byId(pick.value) || null; if (student) idIn.value = student.id; showWho(); };
  const grid = h('div', { class: 'agrid', id: 'rvGrid' }), cells = [];
  const paint = (i) => { const a = ans[i], k = test.key[i], c = cells[i];
    c.className = 'ac ' + (a === '-' || a === '*' ? 'none' : a === k ? 'ok' : 'bad') + (edited.has(i) ? ' edited' : flag[i] && a !== '-' ? ' flag' : a === '*' ? ' flag' : '');
    c.replaceChildren(h('small', null, i + 1), a === '-' ? '—' : a === '*' ? '×2' : a); };
  for (let i = 0; i < 35; i++) { const c = h('button', { class: 'ac', 'data-q': i + 1, onclick: (e) => pickAnswer(e.currentTarget, ans[i], (v) => { ans[i] = v; edited.add(i); paint(i); upd(); }) }); cells.push(c); grid.append(c); paint(i); }
  const nFlag = ans.filter((a, i) => a === '*' || (flag[i] && a !== '-')).length, nEmpty = ans.filter((a) => a === '-').length;
  const openBox = h('div');
  d.open.forEach((o, k) => {
    const yes = h('button', { class: 'y', 'aria-label': 'to‘g‘ri' }, '✓'), no = h('button', { class: 'n', 'aria-label': 'noto‘g‘ri' }, '✗');
    const set = (v) => { open[k] = v; yes.classList.toggle('on', v === 1); no.classList.toggle('on', v === 0); upd(); };
    yes.onclick = () => set(1); no.onclick = () => set(0); set(open[k]);
    openBox.append(h('div', { class: 'openrow', 'data-open': 36 + k }, h('div', { class: 'n' }, 36 + k),
      h('div', null, cropCanvas(res, o.r, 1.0), h('div', { class: 'keyl' }, 'Kalit: ', h('b', null, (test.open && test.open[k]) || '—'), o.blank ? h('span', { class: 'badge', style: 'margin-left:8px' }, 'bo‘sh') : null), h('div', { class: 'tick' }, yes, no))));
  });
  function upd() { const s = score(test, ans, open), undecided = open.filter((v) => v === null).length;
    sc.replaceChildren(h('b', null, `${s.total}/45`), h('br'), h('span', { class: 'muted' }, `test ${s.mcq}/35, yozma ${s.open_ok}/10` + (undecided ? `; ${undecided} ta yozma javob baholanmagan` : '')));
    save.disabled = !student || undecided > 0; }
  const m = M.modal({ title: test.title, full: true, onClose: () => done(m.saved ? 'saved' : 'closed'), body: [
      h('div', { class: 'card flat' }, h('h3', null, 'O‘quvchi'), h('div', { class: 'row', style: 'align-items:flex-start' }, h('div', null, h('div', { class: 'small muted' }, 'Varaqdan o‘qilgan ID'), idShow),
          h('div', { class: 'grow', style: 'min-width:150px' }, cropCanvas(res, res.dec.boxes.idBox, 1.5))),
        h('div', { style: 'margin:10px 0' }, cropCanvas(res, res.dec.boxes.nameBox, 1.0)), whoLine, h('div', { class: 'row', style: 'margin-top:10px' }, h('div', { style: 'width:110px' }, idIn), h('div', { class: 'grow' }, pick))),
      h('div', { class: 'card flat' }, h('div', { class: 'row between' }, h('h3', { style: 'margin:0' }, 'Test javoblari (1–35)'), nFlag ? h('span', { class: 'badge warn' }, `${nFlag} ta savolni tekshiring`) : null),
        h('div', { class: 'legend' }, h('span', null, h('i', { style: 'background:var(--ok-t)' }), 'to‘g‘ri'), h('span', null, h('i', { style: 'background:var(--red-t)' }), 'xato'), h('span', null, h('i', { style: 'background:var(--bg2)' }), `bo‘sh (${nEmpty})`),
          h('span', null, h('i', { style: 'box-shadow:inset 0 0 0 2px var(--warn)' }), 'aniq emas — bosib tuzating')), grid),
      h('div', { class: 'card flat' }, h('h3', null, 'Yozma javoblar (36–45)'), h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'Har bir javobni ko‘rib ✓ yoki ✗ ni bosing. Bo‘sh kataklar avtomatik ✗.'), openBox)],
    foot: [sc, save] });
  m.el.querySelector('.mf').classList.add('scorebar');
  showWho();
  save.onclick = async () => {
    if (!student) return;
    const payload = { p_test: test.id, p_student: student.id, p_answers: ans.join(''), p_open: open.map((v) => (v ? '1' : '0')).join('') };
    M.busy(save, true, '');
    try {
      const out = await M.Q.send('t_result_save', payload, `${test.id}:${student.id}`);
      if (out.queued) { M.toast('Internet yo‘q — natija telefonda saqlandi, keyin yuboriladi.', 'bad'); m.saved = true; m.close(); return; }
      const r = out.r, list = S.results[test.id];
      if (list) { const row = { id: student.id, name: student.name, group: student.group, answers: payload.p_answers, open: payload.p_open, mcq: r.mcq, open_ok: r.open_ok, total: r.total, a1: r.a1, a2: r.a2, a3: r.a3 };
        const i = list.findIndex((x) => x.id === student.id); if (i >= 0) list[i] = row; else list.push(row); list.sort((a, b) => b.total - a.total || b.mcq - a.mcq); }
      M.snd('ok'); M.toast(`Saqlandi: ${student.name} — ${r.total}/45`, 'ok'); m.saved = true; m.close();
    } catch (e) { M.busy(save, false, 'Saqlash'); M.toast(M.msgOf(e), 'bad'); }
  };
}
function pickAnswer(anchor, cur, cb) {
  document.querySelectorAll('.pop').forEach((p) => p.remove());
  const pop = h('div', { class: 'pop', id: 'pop' });
  ['A', 'B', 'C', 'D', '-'].forEach((v) => pop.append(h('button', { class: v === cur ? 'on' : '', 'data-v': v, onclick: (e) => { e.stopPropagation(); cb(v); pop.remove(); } }, v === '-' ? '—' : v)));
  document.body.append(pop);
  const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left + r.width / 2 - pw / 2)) + 'px'; pop.style.top = (r.top - ph - 8 > 8 ? r.top - ph - 8 : r.bottom + 8) + 'px';
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('click', off, true); } }, true), 0);
}

/* ------------------------------------------------------------ results */
async function viewResults() {
  const main = page('t/qogoz', 'Qog‘oz test');
  await loadTeacher();
  if (!S.tests.length) { main.append(h('div', { class: 'card empty' }, icon('doc'), h('h3', null, 'Hali test yo‘q'), h('a', { class: 'btn', href: '#/t/testlar' }, 'Test qo‘shish'))); return; }
  let test = curTest();
  const body = h('div');
  const sel = h('select', { class: 'inp', id: 'resSel', onchange: () => { LS.set('test', sel.value); test = curTest(); draw(true); } }, S.tests.map((t) => h('option', { value: t.id, selected: t.id === test.id }, `${t.title} (${M.fmtDate(t.date)})`)));
  main.append(h('div', { class: 'card' }, h('label', { class: 'field', style: 'margin:0' }, h('span', null, 'Test'), sel)), body);
  let group = LS.get('grp') || '';
  async function draw(force) {
    M.loading(body);
    const rows = await loadResults(test.id, force), mx = areaMax(test.areas);
    const groups = [...new Set(rows.map((r) => r.group))].sort(); if (group && !groups.includes(group)) group = '';
    const shown = rows.filter((r) => !group || r.group === group), rk = ranks(shown);
    const avg = shown.length ? (shown.reduce((s, r) => s + r.total, 0) / shown.length).toFixed(1) : '—', best = shown.length ? shown[0].total : '—';
    const rel = h('input', { type: 'checkbox', checked: test.released, id: 'relSw' }), key = h('input', { type: 'checkbox', checked: test.show_key, id: 'keySw' });
    const setRel = async (on, showKey) => {
      try { const r = await call('t_release', { p_id: test.id, p_on: on, p_show_key: showKey }); test.released = r.released; test.show_key = r.show_key;
        M.toast(on === null ? (r.show_key ? 'To‘g‘ri javoblar ko‘rsatiladi' : 'To‘g‘ri javoblar yashirildi') : r.released ? 'Natijalar e’lon qilindi' : 'Natijalar yashirildi', 'ok'); }
      catch (e) { M.toast(M.msgOf(e), 'bad'); rel.checked = test.released; key.checked = test.show_key; }
    };
    rel.onchange = () => setRel(rel.checked, null); key.onchange = () => setRel(null, key.checked);
    const tb = h('tbody');
    shown.forEach((r, i) => tb.append(h('tr', { class: 'click', onclick: () => resultDetail(test, r, () => draw(false)) }, h('td', null, h('span', { class: 'rank' + (rk[i] <= 3 ? ' r' + rk[i] : '') }, rk[i])),
      h('td', { style: 'min-width:150px' }, h('div', { style: 'font-weight:650' }, r.name), h('div', { class: 'tiny muted num' }, (r.group ? r.group + ', ' : '') + 'ID ' + r.id)),
      h('td', { class: 'num' }, h('b', null, r.total)), h('td', { class: 'num' }, r.mcq), h('td', { class: 'num' }, r.open_ok), h('td', { class: 'num' }, `${r.a1}/${mx[1]}`), h('td', { class: 'num' }, `${r.a2}/${mx[2]}`), h('td', { class: 'num' }, `${r.a3}/${mx[3]}`))));
    const tbl = h('table', { class: 'tbl', id: 'resTbl' }, h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, 'O‘quvchi'), h('th', { class: 'num' }, 'Jami'), h('th', { class: 'num' }, 'Test'), h('th', { class: 'num' }, 'Yozma'),
      h('th', { class: 'num', title: M.PAREA[1] }, M.PAREA[1].slice(0, 6)), h('th', { class: 'num', title: M.PAREA[2] }, M.PAREA[2].slice(0, 6)), h('th', { class: 'num', title: M.PAREA[3] }, M.PAREA[3].slice(0, 6)))), tb);
    fill(body, h('div', { class: 'card' }, h('div', { class: 'stat' }, h('div', null, h('b', null, shown.length), h('span', null, 'o‘quvchi')), h('div', null, h('b', null, avg), h('span', null, 'o‘rtacha / 45')), h('div', null, h('b', null, best), h('span', null, 'eng yuqori'))),
        h('hr', { class: 'sep' }), h('label', { class: 'switch' }, rel, h('span', null, h('b', null, 'Natijalarni e’lon qilish'), h('br'), h('span', { class: 'small muted' }, 'Yoqilsa, o‘quvchilar o‘z ballini va javoblarini ko‘radi'))),
        h('label', { class: 'switch' }, key, h('span', null, h('b', null, 'To‘g‘ri javoblarni ham ko‘rsatish'), h('br'), h('span', { class: 'small muted' }, 'O‘chirilsa, o‘quvchi faqat qaysi javobi xato ekanini ko‘radi')))),
      groups.length > 1 ? h('div', { class: 'chips' }, h('button', { class: 'chip' + (group ? '' : ' on'), onclick: () => { group = ''; LS.del('grp'); draw(false); } }, 'Hammasi'),
        groups.map((g) => h('button', { class: 'chip' + (g === group ? ' on' : ''), onclick: () => { group = g; LS.set('grp', g); draw(false); } }, g || 'Guruhsiz'))) : null,
      h('div', { class: 'card' }, shown.length ? h('div', { class: 'scroll-x' }, tbl) : h('p', { class: 'muted center' }, 'Bu test bo‘yicha hali natija yo‘q. «Tekshirish» bo‘limida varaqlarni skanerlang.'),
        shown.length ? h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn gold grow', id: 'imgBtn', onclick: () => rankingImage(test, shown, rk, group) }, 'Reyting rasmi'),
          h('button', { class: 'btn ghost grow', id: 'csvBtn', onclick: () => csv(test, shown, rk) }, 'Excel (CSV)')) : null));
  }
  await draw(false);
}
function resultDetail(test, r, after) {
  const grid = h('div', { class: 'agrid' });
  for (let i = 0; i < 35; i++) { const a = r.answers[i], k = test.key[i]; grid.append(h('div', { class: 'ac ' + (a === '-' || a === '*' ? '' : a === k ? 'ok' : 'bad') }, h('small', null, i + 1), a === '-' ? '—' : a === '*' ? '×2' : a, a !== k ? h('small', null, '✓ ' + k) : null)); }
  const og = h('div', { class: 'agrid' }); for (let i = 0; i < 10; i++) og.append(h('div', { class: 'ac ' + (r.open[i] === '1' ? 'ok' : 'bad') }, h('small', null, 36 + i), r.open[i] === '1' ? '✓' : '✗'));
  const m = M.modal({ title: r.name, body: [h('div', { class: 'row between' }, h('span', { class: 'muted num' }, (r.group ? r.group + ', ' : '') + 'ID ' + r.id), h('b', { style: 'font-size:26px' }, r.total + '/45')),
      h('h4', { style: 'margin-top:12px' }, 'Test (1–35)'), grid, h('h4', { style: 'margin-top:12px' }, 'Yozma (36–45)'), og],
    foot: [h('button', { class: 'btn danger soft grow', onclick: async () => { if (!(await M.confirm(`${r.name} ning bu testdagi natijasi o‘chirilsinmi?`, 'O‘chirish', true))) return;
        try { await call('t_result_delete', { p_test: test.id, p_student: r.id }); delete S.results[test.id]; M.toast('O‘chirildi', 'ok'); m.close(); after(); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, 'Natijani o‘chirish'),
      h('button', { class: 'btn grow', onclick: () => m.close() }, 'Yopish')] });
}
function csv(test, rows, rk) {
  const esc = (v) => { const s = String(v ?? ''); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const mx = areaMax(test.areas);
  const lines = [['O‘rin', 'ID', 'F.I.Sh.', 'Guruh', 'Jami (45)', 'Test (35)', 'Yozma (10)', `${M.PAREA[1]} (${mx[1]})`, `${M.PAREA[2]} (${mx[2]})`, `${M.PAREA[3]} (${mx[3]})`, 'Javoblar 1-35', 'Yozma 36-45'].join(',')];
  rows.forEach((r, i) => lines.push([rk[i], r.id, r.name, r.group, r.total, r.mcq, r.open_ok, r.a1, r.a2, r.a3, r.answers, r.open].map(esc).join(',')));
  download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${test.title} natijalar.csv`.replace(/[\\/:*?"<>|]/g, '_'));
}
function download(blob, name) { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
async function rankingImage(test, rows, rk, group) {
  try { await Promise.all([document.fonts.load('800 60px Literata'), document.fonts.load('700 28px Golos'), document.fonts.load('500 24px Golos')]); } catch (e) {}
  const n = Math.min(rows.length, 60), W = 1080, RH = 70, TOP = 300, H = TOP + n * RH + 120;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const SER = (w, s) => `${w} ${s}px Literata, Georgia, serif`, SAN = (w, s) => `${w} ${s}px Golos, system-ui, Arial, sans-serif`;
  const DK = M.hsl(42, 12), BG = M.hsl(30, 95.5), ROW = M.hsl(24, 92), MINT = M.hsl(22, 75), INK = M.hsl(32, 11), MU = M.hsl(10, 45), CH = M.hsl(50, 87);
  x.fillStyle = BG; x.fillRect(0, 0, W, H); x.fillStyle = DK; x.fillRect(0, 0, W, 250);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(M.markSVG('#fff', '#E7B33A').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" '));
  await new Promise((res) => { img.onload = res; img.onerror = res; }); try { x.drawImage(img, W - 180, 56, 120, 120); } catch (e) {}
  x.fillStyle = '#fff'; x.font = SER(800, 60); x.fillText(M.brandName(), 60, 106);
  x.fillStyle = '#E7B33A'; x.font = SER(700, 36); x.fillText(`${test.title}: reyting`, 60, 160);
  x.fillStyle = MINT; x.font = SAN(500, 25); x.fillText(`${M.fmtDate(test.date)}${group ? ', ' + group : ''}. ${rows.length} ta o‘quvchi, 45 balldan`, 60, 206);
  x.fillStyle = '#C98F12'; x.fillRect(60, 248, W - 120, 4);
  for (let i = 0; i < n; i++) {
    const r = rows[i], y = TOP - 10 + i * RH, mid = y + (RH - 8) / 2;
    x.fillStyle = i % 2 ? '#FFFFFF' : ROW; x.fillRect(40, y, W - 80, RH - 8);
    x.fillStyle = rk[i] === 1 ? '#E7B33A' : rk[i] === 2 ? '#C9D2CE' : rk[i] === 3 ? '#DDAE86' : CH; x.beginPath(); x.arc(94, mid, 25, 0, Math.PI * 2); x.fill();
    x.fillStyle = DK; x.font = SAN(800, 24); x.textAlign = 'center'; x.fillText(String(rk[i]), 94, mid + 8.5);
    x.textAlign = 'left'; x.font = SAN(650, 29); x.fillStyle = INK; let name = r.name; while (x.measureText(name).width > 600 && name.length > 4) name = name.slice(0, -2) + '…'; x.fillText(name, 140, mid + 10);
    x.font = SAN(500, 23); x.fillStyle = MU; x.fillText(r.group || '', 770, mid + 9);
    x.textAlign = 'right'; x.font = SER(800, 36); x.fillStyle = M.brandHex(); x.fillText(String(r.total), W - 70, mid + 13); x.textAlign = 'left';
  }
  x.font = SAN(500, 23); x.fillStyle = MU; if (rows.length > n) x.fillText(`Yana ${rows.length - n} ta o‘quvchi ro‘yxatda`, 60, TOP + n * RH + 40);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png')), name = `${test.title} reyting.png`.replace(/[\\/:*?"<>|]/g, '_'), f = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: test.title }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  download(blob, name);
}

/* ------------------------------------------------------------ tests (answer keys) */
async function viewTests() {
  const main = page('t/testlar', 'Qog‘oz test');
  await loadTeacher(true);
  const list = h('div', { class: 'lastres', id: 'testList' });
  for (const t of S.tests) list.append(h('div', { class: 'li', style: 'cursor:pointer', onclick: () => testEditor(t) }, icon('doc', 's'),
    h('div', { class: 't' }, h('b', null, t.title), h('small', null, `${M.fmtDate(t.date)}, ${t.n} ta natija` + (t.avg != null ? `, o‘rtacha ${t.avg}` : ''))),
    t.released ? h('span', { class: 'badge done' }, 'e’lon qilingan') : h('span', { class: 'badge' }, 'yashirin')));
  if (!S.tests.length) list.append(h('p', { class: 'muted center' }, 'Hali test yo‘q.'));
  main.append(h('button', { class: 'btn block', id: 'newTest', style: 'margin-bottom:12px', onclick: () => testEditor(null) }, icon('plus', 's'), 'Yangi test'), h('div', { class: 'card' }, list),
    h('div', { class: 'card small' }, h('b', null, 'Javoblar varaqasi. '), 'Har bir test uchun bir xil varaq: 1–35 doirachalar (A–D), 36–45 yozma javob. ', h('a', { href: 'javoblar-varaqasi.pdf', target: '_blank', rel: 'noopener' }, 'PDF ni yuklab olish (A4)')));
}
function testEditor(t) {
  const base = t || { title: '', date: M.today(), key: '', open: [], areas: (S.tests[0] && S.tests[0].areas) || '1'.repeat(7) + '2'.repeat(19) + '3'.repeat(19) };
  const key = (base.key || '').padEnd(35, ' ').split('').map((c) => ('ABCD'.includes(c) ? c : '')), areas = base.areas.split('');
  const title = h('input', { class: 'inp', value: base.title, id: 'teTitle', placeholder: 'Masalan: Mock test 2' }), date = h('input', { class: 'inp', type: 'date', value: String(base.date).slice(0, 10), id: 'teDate' });
  const keyTxt = h('input', { class: 'inp num', id: 'teKeyTxt', placeholder: '35 ta harf: ABCD…', autocapitalize: 'characters', maxlength: '60' });
  const kg = h('div', { class: 'kgrid', id: 'teKey' }), rows = [];
  const syncTxt = () => { keyTxt.value = key.map((c) => c || '·').join(''); };
  for (let i = 0; i < 35; i++) { const bs = 'ABCD'.split('').map((L) => h('button', { type: 'button', class: key[i] === L ? 'on' : '', onclick: () => { key[i] = L; bs.forEach((b) => b.classList.toggle('on', b.textContent === L)); syncTxt(); cnt(); } }, L)); rows.push(bs); kg.append(h('div', { class: 'krow' }, h('b', null, i + 1), bs)); }
  keyTxt.oninput = () => { const v = keyTxt.value.toUpperCase().replace(/[^ABCD·.]/g, ''); for (let i = 0; i < 35; i++) { const c = v[i]; key[i] = 'ABCD'.includes(c || '-') ? c : ''; rows[i].forEach((b) => b.classList.toggle('on', b.textContent === key[i])); } cnt(); };
  syncTxt();
  const opens = Array.from({ length: 10 }, (_, i) => h('input', { class: 'inp', value: (base.open && base.open[i]) || '', placeholder: `${36 + i}-javob`, 'data-open': 36 + i, style: 'margin-bottom:6px' }));
  const ag = h('div', { class: 'argrid', id: 'teAreas' }), acnt = h('div', { class: 'small muted', style: 'margin-top:6px' });
  const cnt = () => { const m = areaMax(areas.join('')); fill(acnt, [1, 2, 3].map((a) => h('div', null, h('b', { class: 'ar' + a, style: 'padding:0 6px;border-radius:5px;margin-right:6px' }, a), `${M.PAREA[a]}: ${m[a]} ta`)), h('div', { style: 'margin-top:4px' }, `Kalitda belgilangan: ${key.filter(Boolean).length}/35`)); };
  areas.forEach((a, i) => { const b = h('button', { type: 'button', class: 'ar' + a, onclick: () => { areas[i] = String((+areas[i] % 3) + 1); b.className = 'ar' + areas[i]; b.replaceChildren(h('small', null, i + 1), areas[i]); cnt(); } }, h('small', null, i + 1), a); ag.append(b); });
  cnt();
  const err = h('div', { class: 'err' }), save = h('button', { class: 'btn grow', id: 'teSave' }, 'Saqlash'), foot = [save];
  if (t) foot.unshift(h('button', { class: 'btn danger soft', onclick: async () => { if (!(await M.confirm(`«${t.title}» testi va uning ${t.n} ta natijasi o‘chirilsinmi?`, 'O‘chirish', true))) return;
    try { await call('t_test_delete', { p_id: t.id }); delete S.results[t.id]; M.toast('Test o‘chirildi', 'ok'); m.close(); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, 'O‘chirish'));
  const m = M.modal({ title: t ? 'Testni tahrirlash' : 'Yangi test', full: true, body: [
      h('label', { class: 'field' }, h('span', null, 'Test nomi'), title), h('label', { class: 'field' }, h('span', null, 'Sana'), date),
      h('h3', null, 'Javoblar kaliti (1–35)'), t && t.n ? h('p', { class: 'small', style: 'color:var(--warn)' }, `Kalit o‘zgarsa, ${t.n} ta natija avtomatik qayta hisoblanadi.`) : null,
      h('label', { class: 'field' }, h('span', null, 'Tez kiritish (matn)'), keyTxt), kg,
      h('h3', { style: 'margin-top:18px' }, 'Yozma javoblar (36–45)'), h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'Tekshirishda ko‘rsatiladi. Bir nechta variantni «;» bilan yozing.'), opens,
      h('h3', { style: 'margin-top:18px' }, 'Bo‘limlar'), h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'Katakni bosib 1 → 2 → 3 almashtiring.'), ag, acnt, err], foot });
  save.onclick = async () => {
    err.textContent = '';
    if (key.filter(Boolean).length !== 35) { err.textContent = `Kalitda ${35 - key.filter(Boolean).length} ta savol belgilanmagan.`; return; }
    M.busy(save, true, 'Saqlanmoqda…');
    try { await call('t_test_save', { p_id: t ? t.id : null, p_title: title.value, p_date: date.value || null, p_key: key.join(''), p_open: opens.map((o) => o.value.trim()), p_areas: areas.join('') });
      if (t) delete S.results[t.id]; M.toast('Test saqlandi', 'ok'); m.close(); M.route(true); }
    catch (e) { err.textContent = M.msgOf(e); M.busy(save, false, 'Saqlash'); }
  };
}

M.on(/^t\/qogoz$/, viewResults, 'teacher');
M.on(/^t\/natijalar$/, viewResults, 'teacher');
M.on(/^t\/skaner$/, viewScan, 'teacher');
M.on(/^t\/testlar$/, viewTests, 'teacher');
M.APP = { Cam, OMRW };
})();
