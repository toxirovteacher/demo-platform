/* Platform · sign-in: students (ID + own password), guests (name + phone + code), teacher (password) */
(function () {
'use strict';
const { h, fill, icon, rpc, S, LS } = M;

function signedIn(r) {
  LS.set('s', r.token); M.S.me = { role: 'student', id: r.id, name: r.name, group: r.group, kind: r.kind }; LS.put('me', M.S.me); M.S.home = null;
  M.snd('done'); M.vib(30); location.hash = '#/s';
}

async function viewStudentLogin(qrId) {
  if (M.sTok()) {
    const me = M.S.me || LS.json('me', null);
    if (!qrId || (me && me.id === qrId)) { location.hash = '#/s'; return; }
    /* a login card was scanned on a phone where someone else is signed in */
    if (!(await M.confirm(`Bu telefonda ${me && me.name ? me.name : 'boshqa o‘quvchi'} kirgan. Chiqib, ${qrId} ID bilan kirasizmi?`, 'Ha, almashtirish', false, 'Boshqa ID'))) { location.hash = '#/s'; return; }
    const t = M.sTok(); if (me && me.id) { LS.del('xato:' + me.id); LS.del('mockar:' + me.id); } LS.del('s'); LS.del('me'); M.S.me = null; M.S.home = null; rpc('logout', { p_token: t }).catch(() => {});
  }
  const info = S.info || {};
  const main = M.page({ title: 'Kirish', back: '#/', cls: 'narrow' });
  const box = h('div');
  const seg = h('div', { class: 'seg', role: 'tablist' });
  const tabs = [['stu', 'O‘quvchi'], info.guests ? ['guest', 'Mehmon'] : null].filter(Boolean);
  let mode = 'stu', pre = qrId || null;
  const draw = () => { fill(seg, tabs.map(([k, l]) => h('button', { class: mode === k ? 'on' : '', role: 'tab', onclick: () => { mode = k; M.snd('tap'); draw(); } }, l)));
    if (mode === 'stu') { stepId(pre, !!pre); pre = null; } else guest(); };
  main.append(h('div', { class: 'auth' },
    h('div', { class: 'hello' }, M.mark(), h('h1', null, 'Platformaga kirish'), h('p', null, 'Ustoz bergan ID bilan kiring.')),
    tabs.length > 1 ? seg : null, h('div', { style: 'height:14px' }), box,
    h('p', { class: 'center small muted', style: 'margin-top:26px' }, 'Ustozmisiz? ', h('a', { href: '#/ustoz' }, 'Ustoz kabineti'))));

  function stepId(prefill, auto) {
    const id = h('input', { class: 'inp big', inputmode: 'numeric', autocomplete: 'username', maxlength: '5', placeholder: '12345', id: 'sid', 'aria-label': 'ID', value: prefill || LS.get('lastid') || '' });
    const err = h('div', { class: 'err', role: 'alert' });
    const go = h('button', { class: 'btn block big', type: 'submit', id: 'sidGo' }, 'Davom etish');
    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      const v = id.value.replace(/\D/g, '');
      if (v.length !== 5) { err.textContent = 'ID 5 ta raqamdan iborat.'; M.vib(40); return; }
      M.busy(go, true, '');
      try {
        const r = await rpc('s_check', { p_id: v });
        if (r.state === 'ready') { LS.set('lastid', v); return stepPw(v); }
        if (r.state === 'new') { LS.set('lastid', v); return stepNew(v, r.name); }
        err.textContent = r.state === 'locked' ? M.MSG.locked : 'Bunday ID topilmadi. ID ni ustozdan tekshirib oling.'; M.snd('no'); M.vib(60);
      } catch (e2) { err.textContent = M.msgOf(e2); }
      M.busy(go, false, 'Davom etish');
    } }, h('label', { class: 'field' }, h('span', null, 'ID raqamingiz'), id), err, go);
    id.addEventListener('input', () => { id.value = id.value.replace(/\D/g, '').slice(0, 5); });
    fill(box, form);
    if (auto && id.value.length === 5) setTimeout(() => (form.requestSubmit ? form.requestSubmit() : go.click()), 40); else setTimeout(() => id.focus(), 60);
  }
  function stepPw(v) {
    const pw = M.pwField({ inputmode: 'numeric', autocomplete: 'current-password', maxlength: '8', id: 'spw', placeholder: '••••', 'aria-label': 'Parol' });
    pw.inp.classList.add('big');
    const err = h('div', { class: 'err', role: 'alert' });
    const go = h('button', { class: 'btn block big', type: 'submit', id: 'spwGo' }, 'Kirish');
    fill(box, h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      M.busy(go, true, '');
      try {
        const r = await rpc('s_login', { p_id: v, p_password: pw.inp.value.trim() });
        if (r.ok) return signedIn(r);
        if (r.err === 'set_password') return stepNew(v, r.name);
        err.textContent = r.err === 'bad_login' ? 'Parol noto‘g‘ri.' : M.msgOf(r.err); M.snd('no'); M.vib(60);
      } catch (e2) { err.textContent = M.msgOf(e2); }
      M.busy(go, false, 'Kirish');
    } }, h('div', { class: 'row between', style: 'margin-bottom:12px' }, h('b', null, 'ID ', h('span', { class: 'num' }, v)), h('button', { type: 'button', class: 'link', onclick: () => stepId('') }, 'Boshqa ID')),
      h('label', { class: 'field' }, h('span', null, 'Parolingiz'), pw.el), err, go,
      h('p', { class: 'small muted', style: 'margin:14px 0 0' }, 'Parolni unutdingizmi? Ustozga ayting — u parolni o‘chiradi va siz yangisini yaratasiz.')));
    setTimeout(() => pw.inp.focus(), 60);
  }
  function stepNew(v, name) {
    const p1 = M.pwField({ inputmode: 'numeric', autocomplete: 'new-password', maxlength: '8', id: 'np1', placeholder: '4–8 raqam' });
    const p2 = M.pwField({ inputmode: 'numeric', autocomplete: 'new-password', maxlength: '8', id: 'np2', placeholder: 'yana bir marta' });
    const err = h('div', { class: 'err', role: 'alert' });
    const go = h('button', { class: 'btn block big', type: 'submit', id: 'npGo' }, 'Parolni saqlash va kirish');
    [p1.inp, p2.inp].forEach((i) => i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, '').slice(0, 8); }));
    fill(box, h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      const a = p1.inp.value, b = p2.inp.value;
      if (!/^\d{4,8}$/.test(a)) { err.textContent = M.MSG.pw_format; return; }
      if (a !== b) { err.textContent = M.MSG.pw_mismatch; return; }
      M.busy(go, true, '');
      try {
        const r = await rpc('s_set_password', { p_id: v, p_pw: a, p_pw2: b });
        if (r.ok) return signedIn(r);
        if (r.err === 'already_set') return stepPw(v);
        err.textContent = M.msgOf(r.err); M.snd('no'); M.vib(60);
      } catch (e2) { err.textContent = M.msgOf(e2); }
      M.busy(go, false, 'Parolni saqlash va kirish');
    } }, h('h2', { style: 'margin-bottom:4px' }, 'Salom!'), h('p', { class: 'muted' }, name ? h('span', null, 'ID egasi: ', h('b', { style: 'color:var(--ink)' }, name), /\.$/.test(name) ? ' ' : '. ') : null, 'Bu birinchi kirishingiz — o‘zingiz uchun parol o‘ylab toping.'),
      h('label', { class: 'field' }, h('span', null, 'Yangi parol'), p1.el), h('label', { class: 'field' }, h('span', null, 'Parolni takrorlang'), p2.el),
      h('ul', { class: 'pwrules' }, h('li', null, '4 dan 8 tagacha raqam'), h('li', null, '1111, 1234, 2580 kabi oson parollar qabul qilinmaydi'), h('li', null, 'Parolni hech kimga aytmang')),
      err, go, h('button', { type: 'button', class: 'link', style: 'margin-top:10px', onclick: () => stepId('') }, 'Boshqa ID bilan kirish')));
    setTimeout(() => p1.inp.focus(), 60);
  }
  function guest() {
    const nm = h('input', { class: 'inp', autocomplete: 'name', id: 'gName', placeholder: 'Familiya Ism' });
    const ph = h('input', { class: 'inp', inputmode: 'tel', autocomplete: 'tel', id: 'gPhone', placeholder: '+998 90 123 45 67', value: '+998 ' });
    const cd = h('input', { class: 'inp', id: 'gCode', autocapitalize: 'characters', placeholder: 'Ustoz bergan kod' });
    const err = h('div', { class: 'err', role: 'alert' });
    const go = h('button', { class: 'btn block big', type: 'submit', id: 'gGo' }, 'Mehmon sifatida kirish');
    fill(box, h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      if (nm.value.trim().length < 3) { err.textContent = 'Ism-familiyangizni yozing.'; return; }
      if (ph.value.replace(/\D/g, '').length < 9) { err.textContent = M.MSG.phone_format; return; }
      M.busy(go, true, '');
      try {
        const r = await rpc('s_guest', { p_name: nm.value, p_phone: ph.value, p_code: cd.value });
        if (r.ok) { LS.set('s', r.token); M.S.me = { role: 'student', id: r.id, name: r.name, group: '', kind: 'guest' }; LS.put('me', M.S.me); M.snd('done'); M.toast(`Mehmon ID: ${r.id} — 3 kun amal qiladi`, 'ok'); location.hash = '#/s'; return; }
        err.textContent = M.msgOf(r.err); M.snd('no'); M.vib(60);
      } catch (e2) { err.textContent = M.msgOf(e2); }
      M.busy(go, false, 'Mehmon sifatida kirish');
    } }, h('p', { class: 'muted', style: 'margin-top:0' }, 'Mehmonlar 3 kun davomida hamma uchun ochilgan materiallarni ko‘radi. Bir telefon raqami — bitta mehmon.'),
      h('label', { class: 'field' }, h('span', null, 'Ism-familiya'), nm), h('label', { class: 'field' }, h('span', null, 'Telefon raqami'), ph), h('label', { class: 'field' }, h('span', null, 'Mehmon kodi'), cd), err, go));
  }
  draw();
}

async function viewTeacherLogin() {
  if (M.tTok()) { location.hash = '#/t'; return; }
  try { S.info = await rpc('app_info'); } catch (e) {}
  const info = S.info || {};
  const main = M.page({ title: 'Ustoz kabineti', back: '#/', cls: 'narrow' });
  const err = h('div', { class: 'err', role: 'alert' });
  const done = (r) => { LS.set('t', r.token); M.S.tme = { role: 'teacher', name: r.name }; M.snd('done'); location.hash = '#/t'; };
  if (info.setup) {
    const code = h('input', { class: 'inp', id: 'suCode', autocapitalize: 'characters', autocomplete: 'one-time-code', placeholder: 'Bir martalik kod' });
    const pw = M.pwField({ id: 'suPw', autocomplete: 'new-password', placeholder: 'kamida 6 belgi' });
    const nm = h('input', { class: 'inp', id: 'suName', placeholder: 'Masalan: Aziz Karimov' });
    const go = h('button', { class: 'btn block big', type: 'submit', id: 'suGo' }, 'Kabinetni ochish');
    main.append(h('div', { class: 'auth' }, h('div', { class: 'hello' }, M.mark(), h('h1', null, 'Kabinetni sozlash'), h('p', null, 'Bir martalik kod bilan o‘z parolingizni o‘rnating.')),
      h('form', { class: 'card', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ''; M.busy(go, true, '');
        try { const r = await rpc('teacher_setup', { p_code: code.value, p_login: null, p_password: pw.inp.value, p_name: nm.value }); if (r.ok) return done(r); err.textContent = M.msgOf(r.err); }
        catch (e2) { err.textContent = M.msgOf(e2); }
        M.busy(go, false, 'Kabinetni ochish');
      } }, h('label', { class: 'field' }, h('span', null, 'Bir martalik kod'), code), h('label', { class: 'field' }, h('span', null, 'Yangi parol'), pw.el),
        h('label', { class: 'field' }, h('span', null, 'Ismingiz (ixtiyoriy)'), nm), err, go)));
    return;
  }
  const pw = M.pwField({ id: 'tPw', autocomplete: 'current-password', placeholder: 'Parol' });
  const go = h('button', { class: 'btn block big', type: 'submit', id: 'tGo' }, 'Kirish');
  main.append(h('div', { class: 'auth' }, h('div', { class: 'hello' }, M.mark(), h('h1', null, 'Ustoz kabineti'), h('p', null, info.teacher ? `Xush kelibsiz, ${info.teacher}.` : 'Parolingiz bilan kiring.')),
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; M.busy(go, true, '');
      try { const r = await rpc('teacher_signin', { p_password: pw.inp.value }); if (r.ok) return done(r); err.textContent = r.err === 'bad_login' ? 'Parol noto‘g‘ri.' : M.msgOf(r.err); M.snd('no'); }
      catch (e2) { err.textContent = M.msgOf(e2); }
      M.busy(go, false, 'Kirish');
    } }, h('label', { class: 'field' }, h('span', null, 'Parol'), pw.el), err, go,
      h('p', { class: 'small muted', style: 'margin:14px 0 0' }, 'Bu qurilmada kabinet 90 kun ochiq turadi; har kirganingizda muddat yangilanadi.'))));
  setTimeout(() => pw.inp.focus(), 60);
}

M.logoutStudent = async () => { const t = M.sTok(), id = (M.S.me && M.S.me.id) || (LS.json('me', null) || {}).id; if (id) { LS.del('xato:' + id); LS.del('mockar:' + id); } LS.del('s'); LS.del('me'); M.S.me = null; M.S.home = null; try { await rpc('logout', { p_token: t }); } catch (e) {} location.hash = '#/'; };
M.logoutTeacher = async () => { const t = M.tTok(); LS.del('t'); M.S.tme = null; try { await rpc('logout', { p_token: t }); } catch (e) {} location.hash = '#/'; };
M.on(/^kirish$/, viewStudentLogin);
M.on(/^kirish\/([1-9]\d{4})$/, viewStudentLogin);   // from the QR code on a login card
M.on(/^ustoz$/, viewTeacherLogin);
})();
