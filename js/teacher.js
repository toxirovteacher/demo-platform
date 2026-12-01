/* Platform · teacher panel: overview, students, assignments (library + maps), ranking, activity, guests, settings */
(function () {
'use strict';
const { h, fill, icon, rpc, S, LS } = M;
const T = () => M.tTok();
const call = (fn, args = {}) => rpc(fn, Object.assign({ p_token: T() }, args));
const groupsOf = (list) => [...new Set(list.filter((s) => s.active !== false).map((s) => s.group))].sort((a, b) => a.localeCompare(b, 'uz'));
M.groupsOf = groupsOf;
const telLink = (ph) => (ph ? 'tel:+998' + ph : null);
const fmtPhone = (ph) => (ph ? `+998 ${ph.slice(0, 2)} ${ph.slice(2, 5)} ${ph.slice(5, 7)} ${ph.slice(7)}` : '');
const kindsOf = (secs) => { const k = {}; (secs || []).forEach((s) => { k[s.kind] = (k[s.kind] || 0) + 1; }); const q = (secs || []).filter((s) => s.kind === 'exercise' || s.kind === 'mock').reduce((a, s) => a + s.n, 0), c = (secs || []).filter((s) => s.kind === 'cards').reduce((a, s) => a + s.n, 0);
  return [k.lesson ? `${k.lesson} dars` : null, c ? `${c} kartochka` : null, q ? `${q} savol` : null, k.mock ? 'mock' : null].filter(Boolean).join(' · '); };
const BANNER = { emerald: '#12916A', teal: '#12857E', sky: '#2377B5', rose: '#B0465D', amber: '#C7861A', violet: '#6A4BB8', ink: '#2C443A' };

/* ------------------------------------------------------------ overview */
async function viewOverview() {
  const main = M.page({ title: 'Ustoz kabineti', sub: (S.tme && S.tme.name) || '', tabs: 'teacher', cls: 'wide' });
  M.loading(main);
  const [o, mats] = await Promise.all([call('t_overview'), call('t_materials')]);
  const drafts = mats.filter((m) => m.status === 'draft');
  const k = (b, s, alert, href) => h(href ? 'a' : 'div', { class: 'k' + (alert ? ' alert' : ''), href, style: href ? 'text-decoration:none;color:var(--ink)' : null }, h('b', null, b), h('span', null, s));
  fill(main,
    h('div', { class: 'kgrid4' }, k(o.students, 'o‘quvchi', false, '#/t/oquvchilar'), k(o.today, 'bugun kirdi', false, '#/t/faollik'), k(o.week, 'shu hafta faol', false, '#/t/faollik'), k(o.maps, 'e’lon qilingan xarita', false, '#/t/topshiriqlar')),
    h('div', { class: 'kgrid4' }, k(o.no_pw, 'parol yaratmagan', o.no_pw > 0, '#/t/oquvchilar'), k(o.guests, 'faol mehmon', false, '#/t/mehmonlar'), k(o.steps, 'bajarilgan qadam'), k(o.attempts, 'natija (7 kun)')),
    drafts.length ? h('div', { class: 'card', style: 'border-left:5px solid var(--gold-b)' }, h('h3', null, `Tekshiruv kutmoqda: ${drafts.length} ta material`),
      h('p', { class: 'muted small' }, 'Tushuntirishlar, kartochkalar va savollar sizning tasdig‘ingizdan keyin «tasdiqlangan» bo‘ladi. Har bir fakt va javobni tekshiring.'),
      h('div', { class: 'row' }, drafts.map((m) => h('a', { class: 'chip', href: '#/t/material/' + m.id }, m.title)))) : null,
    !o.students ? h('div', { class: 'card' }, h('h3', null, 'Boshlash uchun'), h('ol', { style: 'margin:0;padding-left:20px;line-height:1.9' },
      h('li', null, h('a', { href: '#/t/oquvchilar' }, 'O‘quvchilarni qo‘shing'), ' — ID ni ular parol yaratishda ishlatadi.'),
      h('li', null, h('a', { href: '#/t/yuklash' }, 'O‘z fanigizdan material yuklang'), ' yoki tayyorlarini ', h('a', { href: '#/t/topshiriqlar' }, 'ko‘rib chiqib, guruhga e’lon qiling.')),
      h('li', null, h('a', { href: '#/t/sozlamalar' }, 'Sozlamalarda'), ' aloqa ma’lumotlari, rasm va mehmon kodini kiriting.'))) : null,
    o.groups.length ? h('div', { class: 'card' }, h('h3', null, 'Guruhlar'), h('div', { class: 'row' }, o.groups.map((g) => h('a', { class: 'chip', href: '#/t/reyting?g=' + encodeURIComponent(g.group) }, `${g.group || 'Guruhsiz'} · ${g.n}`)))) : null);
}

/* ------------------------------------------------------------ students */
async function viewStudents() {
  const main = M.page({ title: 'O‘quvchilar', tabs: 'teacher', cls: 'wide' });
  M.loading(main);
  let list = await call('t_students'); S.students = list;
  let group = LS.get('tgrp') || '', sort = LS.get('tsort') || 'name', shownNow = [];
  const q = h('input', { class: 'inp', placeholder: 'Ism, ID yoki telefon bo‘yicha qidirish', id: 'stuSearch', oninput: () => draw() });
  const chips = h('div', { class: 'chips' }), sorts = h('div', { class: 'chips' }), box = h('div', { class: 'card', style: 'padding:6px 14px' });
  const SORTS = [['name', 'Ism'], ['xp', 'XP'], ['seen', 'Oxirgi kirish'], ['avg', 'O‘rtacha %'], ['pw', 'Parolsizlar']];
  function draw() {
    const groups = groupsOf(list); if (group && !groups.includes(group)) group = '';
    fill(chips, h('button', { class: 'chip' + (group ? '' : ' on'), onclick: () => { group = ''; LS.del('tgrp'); draw(); } }, `Hammasi (${list.length})`),
      groups.map((g) => h('button', { class: 'chip' + (g === group ? ' on' : ''), onclick: () => { group = g; LS.set('tgrp', g); draw(); } }, `${g || 'Guruhsiz'} (${list.filter((s) => s.group === g).length})`)));
    fill(sorts, h('span', { class: 'small muted', style: 'align-self:center' }, 'Saralash:'), SORTS.map(([k, l]) => h('button', { class: 'chip' + (sort === k ? ' on' : ''), onclick: () => { sort = k; LS.set('tsort', k); draw(); } }, l)));
    const t = q.value.trim().toLowerCase();
    let shown = list.filter((s) => (!group || s.group === group) && (!t || s.name.toLowerCase().includes(t) || s.id.includes(t) || (s.phone || '').includes(t.replace(/\D/g, '') || '~')));
    const cmp = { name: (a, b) => a.name.localeCompare(b.name, 'uz'), xp: (a, b) => b.xp - a.xp, seen: (a, b) => (b.seen || '').localeCompare(a.seen || ''), avg: (a, b) => (b.avg ?? -1) - (a.avg ?? -1), pw: (a, b) => (a.pw - b.pw) || a.name.localeCompare(b.name, 'uz') }[sort];
    shown = shown.slice().sort(cmp); shownNow = shown;
    fill(box, shown.length ? shown.map((s) => h('div', { class: 'srow', onclick: () => { location.hash = '#/t/oquvchi/' + s.id; } },
      M.ava(s.avatar, s.xp, 's'),
      h('div', { style: 'min-width:0' }, h('div', { class: 'nm' }, s.name, s.active ? null : h('span', { class: 'badge bad', style: 'margin-left:6px' }, 'nofaol')),
        h('div', { class: 'meta' }, h('span', { class: 'num' }, 'ID ' + s.id), h('span', null, s.group || 'Guruhsiz'), s.pw ? h('span', { style: 'color:var(--ok)' }, icon('key', 's'), 'parol bor') : h('span', { style: 'color:var(--warn)' }, icon('key', 's'), 'parol yo‘q'),
          h('span', null, icon('flame', 's'), s.streak), h('span', null, `${s.steps} qadam`), s.avg != null ? h('span', null, `${s.avg}%`) : null, h('span', null, M.ago(s.seen)))),
      h('div', { class: 'right row nw' }, h('div', null, h('b', null, s.xp + ' XP'), h('small', { class: 'muted' }, `${s.place}-o‘rin`)),
        s.phone ? h('a', { class: 'callbtn', href: telLink(s.phone), 'aria-label': 'Qo‘ng‘iroq', onclick: (e) => e.stopPropagation() }, icon('phone', 's')) : null)))
      : h('div', { class: 'empty' }, icon('users'), h('p', null, list.length ? 'Hech kim topilmadi.' : 'Hali o‘quvchi yo‘q. «O‘quvchi qo‘shish» tugmasini bosing.')));
  }
  fill(main, h('div', { class: 'row', style: 'margin-bottom:12px' }, h('button', { class: 'btn grow', id: 'addBtn', onclick: () => addStudents(async () => { list = S.students = await call('t_students'); draw(); }) }, icon('plus', 's'), 'O‘quvchi qo‘shish'),
      h('button', { class: 'btn ghost', id: 'cardsBtn', onclick: () => { const l = shownNow.filter((s) => s.active); if (!l.length) return M.toast('Ro‘yxat bo‘sh', 'bad'); printCards(l); } }, icon('doc', 's'), 'Kirish kartalari')),
    q, h('div', { style: 'height:10px' }), chips, sorts, box);
  draw();
}
function parseRoster(text) {
  const rows = [], bad = [];
  text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach((l, i) => {
    let m = l.match(/^(\d{5})[\s,;.\t-]+(.+)$/), id = '', name = l, phone = '';
    if (m) { id = m[1]; name = m[2]; }
    const pm = name.match(/[\s,;]+(\+?\d[\d\s()-]{7,})$/); if (pm) { phone = pm[1]; name = name.slice(0, pm.index).trim(); }
    name = name.replace(/[,;]+$/, '').trim();
    if (id && id[0] === '0') bad.push(`${i + 1}-qator: ID 0 bilan boshlanmasin`);
    else if (name.length < 2 || name.length > 80) bad.push(`${i + 1}-qator: ism 2–80 belgi bo‘lsin`);
    else rows.push({ id, name, phone });
  });
  return { rows, bad };
}
function addStudents(after) {
  const groups = groupsOf(S.students || []).filter(Boolean);
  const ta = h('textarea', { class: 'inp', id: 'addNames', placeholder: 'Har bir qatorga bitta o‘quvchi:\n10001 Aliyev Sardor\n10002 Karimova Aziza +998 90 123 45 67\nyoki faqat ism: Rahimov Jasur' });
  const gr = h('input', { class: 'inp', id: 'addGroup', list: 'grpList', placeholder: 'Masalan: 9-A yoki Kechki guruh' });
  const err = h('div', { class: 'err' }), prev = h('div', { class: 'small muted' });
  ta.oninput = () => { const { rows, bad } = parseRoster(ta.value); fill(prev, rows.length ? `${rows.length} ta o‘quvchi: ${rows.filter((r) => r.id).length} tasida o‘z ID, ${rows.filter((r) => !r.id).length} tasiga yangi ID beriladi.` : '', bad.length ? h('div', { style: 'color:var(--red)' }, bad.slice(0, 3).join('; ')) : null); };
  const go = h('button', { class: 'btn grow', id: 'addGo' }, 'Qo‘shish');
  const m = M.modal({ title: 'O‘quvchi qo‘shish', body: [h('label', { class: 'field' }, h('span', null, 'Ro‘yxat («ID Familiya Ism» yoki faqat ism)'), ta, prev),
      h('label', { class: 'field' }, h('span', null, 'Guruh'), gr, h('datalist', { id: 'grpList' }, groups.map((g) => h('option', { value: g })))),
      groups.length ? h('div', { class: 'chips' }, groups.map((g) => h('button', { class: 'chip', type: 'button', onclick: () => { gr.value = g; } }, g))) : null, err,
      h('p', { class: 'small muted' }, 'O‘quvchilar birinchi kirishda o‘z parolini o‘zlari yaratadi. Sizga parol ko‘rinmaydi — unutsa, uni o‘chirib berasiz.')],
    foot: [h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Bekor qilish'), go] });
  go.onclick = async () => {
    err.textContent = '';
    const { rows, bad } = parseRoster(ta.value);
    if (bad.length) { err.textContent = bad[0]; return; }
    if (!rows.length) { err.textContent = 'Kamida bitta o‘quvchi yozing.'; return; }
    if (gr.value.trim().length > 40) { err.textContent = 'Guruh nomi 40 belgidan oshmasin.'; return; }
    M.busy(go, true, `0 / ${rows.length}`);
    const made = [];
    try {
      for (let i = 0; i < rows.length; i += 40) {
        const part = await call('t_students_add', { p_rows: rows.slice(i, i + 40).map((r) => ({ id: r.id, name: r.name, phone: r.phone, group: gr.value.trim() })) });
        made.push(...part); go.replaceChildren(h('span', { class: 'spin' }), ` ${made.length} / ${rows.length}`);
      }
    } catch (e) { err.textContent = M.msgOf(e) + (made.length ? ` (${made.length} tasi qo‘shildi)` : ''); }
    M.busy(go, false, 'Qo‘shish');
    if (made.length) { m.close(); await after(); showNew(made); }
  };
}
function showNew(list) {
  const m = M.modal({ title: 'Yangi o‘quvchilar', body: [h('p', { class: 'muted' }, 'Har biriga ID ni bering. Birinchi kirishda ular o‘z parolini yaratadi.'),
    h('div', { class: 'card flat scroll-x' }, h('table', { class: 'tbl', id: 'newTbl' }, h('thead', null, h('tr', null, h('th', null, 'O‘quvchi'), h('th', { class: 'num' }, 'ID'))),
      h('tbody', null, list.map((s) => h('tr', null, h('td', null, s.name, h('div', { class: 'tiny muted' }, s.group || '')), h('td', { class: 'num' }, h('b', null, s.id)))))))],
    foot: [h('button', { class: 'btn ghost grow', onclick: () => m.close() }, 'Yopish'), h('button', { class: 'btn gold grow', onclick: () => printCards(list) }, icon('doc', 's'), 'Kartalarni chop etish')] });
}
const printCards = (list) => M.printCards(list.map((s) => ({ id: s.id, name: s.name, group: s.group || '' })));

async function viewStudent(id) {
  const main = M.page({ title: 'O‘quvchi', back: '#/t/oquvchilar', tabs: 'teacher' });
  M.loading(main);
  const d = await call('t_student', { p_id: id }); const me = d.me, lv = M.level(me.xp);
  const nm = h('input', { class: 'inp', value: me.name }), gr = h('input', { class: 'inp', value: me.group }), ph = h('input', { class: 'inp', inputmode: 'tel', value: me.phone ? fmtPhone(me.phone) : '', placeholder: '+998 90 123 45 67' });
  const act = h('input', { type: 'checkbox', checked: me.active }); const err = h('div', { class: 'err' });
  const attempts = d.attempts.map((a) => {
    const det = h('div', { class: 'ansline hidden' }, (a.answers || []).map((x) => h('span', { class: x[2] ? '' : 'no', title: x[2] ? '' : `Javob: ${x[1] || '—'} · To‘g‘ri: ${x[3]}` }, `${x[0]}${x[2] ? '✓' : '✗'}${x[2] ? '' : ' ' + (x[1] || '—')}`)));
    return h('div', { class: 'li', style: 'cursor:pointer', onclick: () => det.classList.toggle('hidden') },
      h('span', { class: 'badge ' + (a.score / a.total >= .8 ? 'done' : a.score / a.total >= .5 ? 'go' : 'bad') }, Math.round(a.score / a.total * 100) + '%'),
      h('div', { class: 't' }, h('b', null, a.title || a.mtitle || a.kind), h('small', null, `${a.kind === 'mock' ? 'Mock · ' : a.kind === 'cards' ? 'Kartochkalar · ' : ''}${M.ago(a.at)}${a.secs ? ' · ' + M.mmss(a.secs) : ''}`), det),
      h('span', { class: 'sc' }, `${a.score}/${a.total}`));
  });
  fill(main,
    h('div', { class: 'card' }, h('div', { class: 'row nw', style: 'gap:14px' }, M.ava(me.avatar, me.xp), h('div', { class: 'grow' }, h('h2', { style: 'margin:0' }, me.name),
        h('div', { class: 'muted small' }, `${me.group || 'Guruhsiz'} · ID ${me.id} · ${lv.name}`)), me.phone ? h('a', { class: 'callbtn', href: telLink(me.phone), 'aria-label': 'Qo‘ng‘iroq' }, icon('phone', 's')) : null),
      h('div', { class: 'kpis', style: 'margin-top:14px' }, [[me.xp, 'XP'], [me.streak.cur, 'seriya'], [me.streak.total, 'jami kun'], [d.maps.reduce((s, m) => s + m.done, 0), 'qadam']].map(([b, s]) => h('div', null, h('b', null, b), h('span', null, s)))),
      h('p', { class: 'small muted', style: 'margin:12px 0 0' }, `Oxirgi kirish: ${M.ago(me.seen)} · Qo‘shilgan: ${M.fmtDate(me.created)}`)),
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', { style: 'margin:0' }, 'Parol'), me.pw ? h('span', { class: 'badge done' }, 'yaratilgan') : h('span', { class: 'badge warn' }, 'hali yaratilmagan')),
      h('p', { class: 'small muted' }, me.pw ? 'O‘quvchi parolni unutsa, uni o‘chiring — keyingi kirishda yangisini yaratadi. Barcha qurilmalardagi kirish yopiladi.' : 'O‘quvchi ID bilan birinchi kirganda parol yaratadi.'),
      h('div', { class: 'row' }, h('button', { class: 'btn soft', onclick: () => printCards([me]) }, icon('doc', 's'), 'Kirish kartasini chop etish'),
      me.pw ? h('button', { class: 'btn soft', onclick: async () => {
        if (!(await M.confirm(`${me.name} ning paroli o‘chirilsinmi? U keyingi kirishda yangi parol yaratadi.`, 'Parolni o‘chirish', true))) return;
        try { await call('t_student_reset_password', { p_id: me.id }); M.toast('Parol o‘chirildi', 'ok'); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, icon('key', 's'), 'Parolni qayta tiklash') : null)),
    h('div', { class: 'card' }, h('h3', null, 'Xaritalar'), d.maps.length ? d.maps.map((m) => h('details', { style: 'margin-bottom:10px' },
      h('summary', { style: 'cursor:pointer;font-weight:650' }, `${m.title} — ${m.done}/${m.total}`),
      h('div', { class: 'stepl', style: 'margin:10px 0 4px 6px' }, m.steps.map((s, i) => h('div', null, h('i', { class: s.done ? 'd' : s.opened ? 'o' : '' }), `${i + 1}. ${s.t}`, s.info ? h('span', { class: 'badge' }, s.info) : null,
        h('small', null, s.done ? 'bajardi ' + M.ago(s.done) : s.opened ? 'ochdi ' + M.ago(s.opened) : '—')))))) : h('p', { class: 'muted small' }, 'Bu o‘quvchiga hali xarita e’lon qilinmagan.')),
    h('div', { class: 'card lastres' }, h('h3', null, 'Natijalar'), h('p', { class: 'tiny muted', style: 'margin-top:-6px' }, 'Bosing — har bir javob ko‘rinadi.'), attempts.length ? attempts : h('p', { class: 'muted small' }, 'Hali natija yo‘q.')),
    h('div', { class: 'card' }, h('h3', null, 'Kirishlar (12 hafta)'), d.visits.length ? h('div', { class: 'lastres' }, d.visits.slice(0, 10).map((v) => h('div', { class: 'li' }, icon('calendar', 's'), h('div', { class: 't' }, h('b', null, M.fmtDate(v.day)), h('small', null, `${M.fmtTime(v.first)} – ${M.fmtTime(v.last)} · ${v.n} marta`)))))
      : h('p', { class: 'muted small' }, 'Hali kirmagan.')),
    d.paper.length ? h('div', { class: 'card' }, h('h3', null, 'Qog‘oz testlar'), d.paper.map((p) => h('div', { class: 'row between', style: 'padding:6px 0' }, h('span', null, `${p.title} · ${M.fmtDate(p.date)}`), h('b', null, `${p.total}/45`)))) : null,
    h('div', { class: 'card' }, h('h3', null, 'Ma’lumotlar'), h('label', { class: 'field' }, h('span', null, 'Ism-familiya'), nm), h('label', { class: 'field' }, h('span', null, 'Guruh'), gr),
      h('label', { class: 'field' }, h('span', null, 'Telefon'), ph), h('label', { class: 'switch' }, act, h('span', null, 'Faol (o‘chirilsa, kira olmaydi)')), err,
      h('button', { class: 'btn block', onclick: async () => {
        err.textContent = '';
        try { await call('t_student_update', { p_id: me.id, p_name: nm.value, p_group: gr.value, p_active: act.checked }); await call('t_student_phone', { p_id: me.id, p_phone: ph.value }); M.toast('Saqlandi', 'ok'); M.route(true); }
        catch (e) { err.textContent = M.msgOf(e); } } }, 'Saqlash')),
    h('button', { class: 'btn danger soft block', onclick: async () => {
      if (!(await M.confirm(`${me.name} o‘chirilsinmi? Uning barcha natijalari, XP va qadamlari ham o‘chadi.`, 'O‘chirish', true))) return;
      try { await call('t_student_delete', { p_id: me.id }); M.toast('O‘chirildi', 'ok'); location.hash = '#/t/oquvchilar'; } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, icon('trash', 's'), 'O‘quvchini o‘chirish'));
}

/* ------------------------------------------------------------ assignments: library, publish, maps */
function groupPicker(groups, sel, everyone) {
  const st = { groups: new Set(sel || []), everyone: !!everyone };
  const box = h('div');
  const draw = () => fill(box, h('div', { class: 'chips', style: 'flex-wrap:wrap' }, groups.length ? groups.map((g) => h('button', { type: 'button', class: 'chip' + (st.groups.has(g) ? ' on' : ''), onclick: () => { st.groups.has(g) ? st.groups.delete(g) : st.groups.add(g); draw(); } }, g || 'Guruhsiz'))
      : h('span', { class: 'small muted' }, 'Hali guruh yo‘q — avval o‘quvchi qo‘shing yoki «Hamma» ni tanlang.')),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: st.everyone, onchange: (e) => { st.everyone = e.target.checked; } }), h('span', null, h('b', null, 'Hamma (mehmonlar ham)'), h('br'), h('span', { class: 'small muted' }, 'Barcha o‘quvchilar va mehmonlar ko‘radi'))));
  draw();
  return { el: box, get: () => ({ groups: [...st.groups], everyone: st.everyone }) };
}
async function viewAssignments() {
  const main = M.page({ title: 'Topshiriqlar', tabs: 'teacher', cls: 'wide' });
  M.loading(main);
  const [mats, maps, students] = await Promise.all([call('t_materials'), call('t_maps'), S.students ? Promise.resolve(S.students) : call('t_students')]);
  S.students = students;
  const groups = groupsOf(students);
  const study = mats.filter((m) => m.role === 'study'), landing = mats.filter((m) => m.role === 'landing');
  const publish = (mt) => {
    const pk = groupPicker(groups, groups.length === 1 ? groups : [], false); const err = h('div', { class: 'err' });
    const go = h('button', { class: 'btn grow' }, 'E’lon qilish');
    const md = M.modal({ title: 'E’lon qilish', body: [h('p', null, h('b', null, mt.title), h('br'), h('span', { class: 'small muted' }, `${mt.steps.length} qadam × ${mt.xp} XP`)),
      mt.status === 'draft' ? h('div', { class: 'proof' }, icon('info'), h('div', null, 'Material hali tasdiqlanmagan: o‘quvchilar «ustoz tekshiruvida» belgisini ko‘radi.')) : null,
      h('h4', null, 'Kimlar ko‘radi?'), pk.el, err], foot: [h('button', { class: 'btn ghost', onclick: () => md.close() }, 'Bekor qilish'), go] });
    go.onclick = async () => { const v = pk.get(); if (!v.groups.length && !v.everyone) { err.textContent = 'Kamida bitta guruh yoki «Hamma» ni tanlang.'; return; }
      M.busy(go, true, ''); try { await call('t_publish', { p_material: mt.id, p_groups: v.groups, p_everyone: v.everyone }); md.close(); M.toast('E’lon qilindi', 'ok'); M.route(true); } catch (e) { err.textContent = M.msgOf(e); M.busy(go, false, 'E’lon qilish'); } };
  };
  const approve = async (mt) => {
    if (mt.status === 'approved') { if (!(await M.confirm(`«${mt.title}» tasdig‘i bekor qilinsinmi? O‘quvchilar yana «ustoz tekshiruvida» belgisini ko‘radi.`, 'Bekor qilish'))) return; }
    else if (!(await M.confirm(`«${mt.title}»: barcha faktlar, savollar va javoblarni tekshirdingizmi? Tasdiqlangach, o‘quvchilarda «tekshiruvda» belgisi yo‘qoladi.`, 'Ha, tasdiqlayman', false, 'Materialni tasdiqlash'))) return;
    try { await call('t_material_status', { p_id: mt.id, p_status: mt.status === 'approved' ? 'draft' : 'approved' }); M.toast(mt.status === 'approved' ? 'Qoralamaga qaytarildi' : 'Tasdiqlandi', 'ok'); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); }
  };
  const libCard = (mt) => h('div', { class: 'libcard' },
    h('div', { class: 'sw', style: `background:${BANNER[mt.banner] || BANNER.emerald}` }, icon(mt.role === 'landing' ? 'spark' : M.AREA_ICON[mt.area] || 'book')),
    h('div', { style: 'min-width:0' }, h('div', { class: 'row', style: 'gap:6px;margin-bottom:4px' }, h('span', { class: 'badge' }, mt.role === 'landing' ? 'Bosh sahifa sinovi' : M.AREA_S[mt.area]),
        mt.status === 'approved' ? h('span', { class: 'badge done' }, 'tasdiqlangan') : h('span', { class: 'badge warn' }, 'tekshirilmagan'), mt.maps ? h('span', { class: 'badge new' }, `${mt.maps} ta xaritada`) : null),
      h('h3', null, mt.title), h('div', { class: 'small muted' }, kindsOf(mt.sections), mt.role === 'study' ? ` · ${mt.steps.length} qadam × ${mt.xp} XP` : '')),
    h('div', { class: 'acts' }, h('a', { class: 'btn sm ghost', href: '#/t/material/' + mt.id }, icon('eye', 's'), 'Ko‘rib chiqish'),
      mt.role === 'study' ? h('button', { class: 'btn sm', onclick: () => publish(mt) }, icon('send', 's'), 'E’lon qilish') : null,
      h('button', { class: 'btn sm soft', onclick: () => approve(mt) }, icon('check', 's'), mt.status === 'approved' ? 'Tasdiqni bekor qilish' : 'Tasdiqlash'),
      h('a', { class: 'btn sm ghost', href: '#/t/yuklash/' + mt.id }, icon('pen', 's'), 'Tahrirlash'),
      mt.maps ? null : h('button', { class: 'btn sm danger soft', onclick: async () => {
        if (!(await M.confirm(`«${mt.title}» materiali o‘chirilsinmi? Buni qaytarib bo‘lmaydi.`, 'O‘chirish', true))) return;
        try { await call('t_material_delete', { p_id: mt.id }); M.toast('Material o‘chirildi', 'ok'); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, icon('trash', 's'), 'O‘chirish')));
  const publishAll = () => {
    const pk = groupPicker(groups, [], false); const err = h('div', { class: 'err' }); const go = h('button', { class: 'btn grow' }, `${study.length} tasini e’lon qilish`);
    const md = M.modal({ title: 'Hammasini e’lon qilish', body: [h('p', { class: 'muted' }, `Kutubxonadagi ${study.length} ta materialning har biri tanlangan guruhlar uchun alohida xarita bo‘lib e’lon qilinadi.`), pk.el, err],
      foot: [h('button', { class: 'btn ghost', onclick: () => md.close() }, 'Bekor qilish'), go] });
    go.onclick = async () => { const v = pk.get(); if (!v.groups.length && !v.everyone) { err.textContent = 'Kamida bitta guruh yoki «Hamma» ni tanlang.'; return; }
      if (!(await M.confirm(`${study.length} ta xarita e’lon qilinsinmi?`, 'Ha, e’lon qilish'))) return;
      M.busy(go, true, ''); let n = 0; for (const mt of study) { try { await call('t_publish', { p_material: mt.id, p_groups: v.groups, p_everyone: v.everyone }); n++; } catch (e) { err.textContent = M.msgOf(e); } }
      md.close(); M.toast(`${n} ta xarita e’lon qilindi`, 'ok'); M.route(true); };
  };
  const mapRow = (m) => h('div', { class: 'libcard', style: m.hidden ? 'opacity:.62' : '' },
    h('div', { class: 'sw', style: `background:${BANNER[m.banner] || BANNER.emerald}` }, icon('map')),
    h('div', { style: 'min-width:0' }, h('div', { class: 'row', style: 'gap:6px;margin-bottom:4px' }, m.hidden ? h('span', { class: 'badge bad' }, 'yashirin') : h('span', { class: 'badge done' }, 'ko‘rinadi'),
        m.everyone ? h('span', { class: 'badge new' }, 'Hamma (mehmonlar ham)') : null, m.groups.map((g) => h('span', { class: 'badge' }, g || 'Guruhsiz'))),
      h('h3', null, m.title), h('div', { class: 'small muted' }, `${m.steps.length} qadam × ${m.xp} XP · ${m.started} boshlagan · ${m.finished} tugatgan · ${M.fmtDate(m.created)}`)),
    h('div', { class: 'acts' }, h('button', { class: 'btn sm ghost', onclick: () => mapEditor(mats, groups, m) }, icon('pen', 's'), 'Tahrirlash'),
      h('button', { class: 'btn sm soft', onclick: async () => { try { await call('t_map_hide', { p_id: m.id, p_hidden: !m.hidden }); M.toast(m.hidden ? 'Xarita ko‘rinadi' : 'Xarita yashirildi', 'ok'); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, icon(m.hidden ? 'eye' : 'eyeoff', 's'), m.hidden ? 'Ko‘rsatish' : 'Yashirish'),
      h('button', { class: 'btn sm danger soft', onclick: async () => {
        if (!(await M.confirm(`«${m.title}» xaritasi o‘chirilsinmi? O‘quvchilarning bu xaritadagi qadamlari va XP si ham o‘chadi. Mashq natijalari profilda qoladi.`, 'O‘chirish', true))) return;
        try { await call('t_map_delete', { p_id: m.id }); M.toast('Xarita o‘chirildi', 'ok'); M.route(true); } catch (e) { M.toast(M.msgOf(e), 'bad'); } } }, icon('trash', 's'), 'O‘chirish')));
  fill(main,
    h('div', { class: 'sec-h', style: 'margin-top:4px' }, h('h2', null, 'Tayyor materiallar'), h('span', null, `${study.length} ta`)),
    h('div', { class: 'row', style: 'margin-bottom:12px' }, h('a', { class: 'btn', href: '#/t/yuklash', id: 'goUpload' }, icon('upload', 's'), 'Material yuklash'),
      study.length ? h('button', { class: 'btn ghost', onclick: publishAll }, icon('send', 's'), 'Hammasini e’lon qilish') : null, study.length ? h('button', { class: 'btn ghost', onclick: () => mapEditor(mats, groups, null) }, icon('plus', 's'), 'Yangi xarita') : null),
    study.length ? study.map(libCard) : h('div', { class: 'card empty' }, icon('upload'), h('h3', null, 'Hali material yo‘q'), h('p', null, 'Istalgan fandan dars, kartochka, mashq yoki mock imtihonni oddiy matn bilan yuklang.'), h('a', { class: 'btn', href: '#/t/yuklash' }, 'Material yuklash')),
    landing.length ? [h('div', { class: 'sec-h' }, h('h2', null, 'Bosh sahifadagi 1 daqiqalik sinov')), landing.map(libCard)] : null,
    h('div', { class: 'sec-h' }, h('h2', null, 'E’lon qilingan xaritalar'), h('span', null, `${maps.length} ta`)),
    maps.length ? maps.map(mapRow) : h('div', { class: 'card empty' }, icon('map'), h('p', null, 'Hali xarita yo‘q. Tayyor materialni «E’lon qilish» bilan guruhga yuboring.')));
}
function mapEditor(mats, groups, m) {
  const study = mats.filter((x) => x.role === 'study');
  const ttl = h('input', { class: 'inp', value: m ? m.title : '', placeholder: 'Masalan: Takrorlash — 1-hafta' });
  const note = h('input', { class: 'inp', value: m ? m.note : '', placeholder: 'Qisqa izoh (ixtiyoriy)' });
  const area = h('select', { class: 'inp' }, [...M.AREA_IDS, 0].map((a) => h('option', { value: a, selected: m ? m.area === a : a === M.AREA_IDS[0] }, M.AREA[a])));
  const xp = h('input', { class: 'inp', type: 'number', min: '1', max: '200', value: m ? m.xp : 10 });
  const banner = h('select', { class: 'inp' }, Object.keys(BANNER).map((b) => h('option', { value: b, selected: m ? m.banner === b : b === 'emerald' }, b)));
  const chosen = m ? m.steps.map((s) => ({ m: s.m, x: s.x, t: s.t })) : [];
  const list = h('div', { class: 'stepl', style: 'margin:8px 0' });
  const drawList = () => fill(list, chosen.length ? chosen.map((s, i) => h('div', null, h('b', { style: 'width:22px' }, i + 1), h('span', { class: 'grow' }, s.t),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Yuqoriga', disabled: i === 0, onclick: () => { [chosen[i - 1], chosen[i]] = [chosen[i], chosen[i - 1]]; drawList(); } }, '↑'),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Olib tashlash', onclick: () => { chosen.splice(i, 1); drawList(); drawPick(); } }, icon('x', 's')))) : h('p', { class: 'small muted' }, 'Pastdagi ro‘yxatdan qadamlarni tanlang.'));
  const pick = h('div', { class: 'picker' });
  const drawPick = () => fill(pick, study.map((mt) => [h('h4', null, mt.title), mt.sections.map((s) => {
    const on = chosen.some((c) => c.m === mt.id && c.x === s.id);
    return h('label', null, h('input', { type: 'checkbox', checked: on, onchange: (e) => { if (e.target.checked) chosen.push({ m: mt.id, x: s.id, t: s.title }); else { const k = chosen.findIndex((c) => c.m === mt.id && c.x === s.id); if (k >= 0) chosen.splice(k, 1); } drawList(); } }),
      icon((M.KIND[s.kind] || ['book'])[0], 's'), s.title);
  })]));
  drawList(); drawPick();
  const pk = groupPicker(groups, m ? m.groups : [], m ? m.everyone : false);
  const err = h('div', { class: 'err' }); const go = h('button', { class: 'btn grow' }, 'Saqlash');
  const md = M.modal({ title: m ? 'Xaritani tahrirlash' : 'Yangi xarita', full: true, body: [
    h('label', { class: 'field' }, h('span', null, 'Nomi'), ttl), h('label', { class: 'field' }, h('span', null, 'Izoh'), note),
    h('div', { class: 'row nw' }, h('label', { class: 'field grow' }, h('span', null, 'Yo‘nalish'), area), h('label', { class: 'field', style: 'width:120px' }, h('span', null, 'XP / qadam'), xp)),
    h('label', { class: 'field' }, h('span', null, 'Rang'), banner),
    m && (m.started || m.finished) ? h('div', { class: 'proof' }, icon('info'), h('div', null, 'Bu xaritani o‘quvchilar boshlagan. Qadamlar tartibini o‘zgartirsangiz, ularning belgilari qadam raqami bo‘yicha qoladi.')) : null,
    h('h4', null, 'Qadamlar'), list, pick, h('h4', { style: 'margin-top:16px' }, 'Kimlar ko‘radi?'), pk.el, err],
    foot: [h('button', { class: 'btn ghost', onclick: () => md.close() }, 'Bekor qilish'), go] });
  go.onclick = async () => {
    err.textContent = ''; const v = pk.get();
    if (!chosen.length) { err.textContent = 'Kamida bitta qadam tanlang.'; return; }
    if (!v.groups.length && !v.everyone) { err.textContent = 'Kamida bitta guruh yoki «Hamma» ni tanlang.'; return; }
    M.busy(go, true, '');
    try { await call('t_map_save', { p_map: { id: m ? m.id : null, title: ttl.value, note: note.value, area: +area.value, xp: +xp.value, banner: banner.value, steps: chosen, groups: v.groups, everyone: v.everyone, material: chosen[0].m } });
      md.close(); M.toast('Xarita saqlandi', 'ok'); M.route(true); }
    catch (e) { err.textContent = M.msgOf(e); M.busy(go, false, 'Saqlash'); }
  };
}
async function viewMaterial(id, secId) {
  const main = M.page({ title: 'Ko‘rib chiqish', back: secId ? '#/t/material/' + id : '#/t/topshiriqlar', tabs: 'teacher', cls: 'player' });
  M.loading(main);
  const mt = await call('t_material', { p_id: id });
  const secs = mt.content.sections;
  if (secId) {
    const sec = secs.find((s) => s.id === secId); if (!sec) { location.hash = '#/t/material/' + id; return; }
    fill(main, h('div', { class: 'proof' }, icon('eye'), h('div', null, 'Ko‘rib chiqish rejimi: o‘quvchi aynan shunday ko‘radi. Natijalar saqlanmaydi.')));
    const top = document.querySelector('.top'); if (top && sec.kind !== 'mock') top.insertBefore(M.fontTools(main), top.lastChild);
    M.renderSection(main, sec, { mode: 'preview', mat: mt, who: mt.who, step: 0, map: null, done: false, finish: () => {} });
    return;
  }
  fill(main, h('div', { class: 'card' }, h('span', { class: 'badge ' + (mt.status === 'approved' ? 'done' : 'warn') }, mt.status === 'approved' ? 'tasdiqlangan' : 'tekshirilmagan'),
      h('h2', { style: 'margin:10px 0 4px' }, mt.title), h('p', { class: 'muted small', style: 'margin:0' }, mt.role === 'landing' ? 'Bosh sahifadagi ochiq sinov.' : M.AREA[mt.area] || '')),
    h('div', { class: 'proof' }, icon('info'), h('div', null, mt.status === 'approved' ? 'Material tasdiqlangan. O‘zgartirsangiz, u yana «tekshirilmagan» bo‘ladi.' : 'Har bir bo‘limni ochib, faktlar, savollar va javoblarni tekshiring, so‘ng «Topshiriqlar» bo‘limida «Tasdiqlash»ni bosing.')),
    h('div', { class: 'row', style: 'margin:0 0 12px' }, h('a', { class: 'btn sm ghost', href: '#/t/yuklash/' + mt.id }, icon('pen', 's'), 'Tahrirlash'), h('a', { class: 'btn sm ghost', href: '#/t/topshiriqlar' }, icon('layers', 's'), 'Topshiriqlarga qaytish')),
    secs.map((s) => { const [ic, kl] = M.KIND[s.kind] || ['book', '']; const n = s.questions ? s.questions.length + ' savol' : s.cards ? s.cards.length + ' kartochka' : s.blocks ? s.blocks.length + ' blok' : '';
      return h('a', { class: 'card row nw', href: `#/t/material/${id}/${s.id}`, style: 'text-decoration:none;color:var(--ink)' }, h('div', { class: 'sheet-step', style: 'margin:0' }, h('div', { class: 'kind' }, icon(ic))),
        h('div', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'small muted' }, `${kl} · ${n}`)), icon('next')); }));
}

/* ------------------------------------------------------------ ranking, activity, guests */
async function viewRanking() {
  const main = M.page({ title: 'Reyting', tabs: 'teacher' });
  M.loading(main);
  const students = await call('t_students'); S.students = students;
  const groups = groupsOf(students);
  const want = decodeURIComponent((location.hash.split('?g=')[1] || ''));
  let g = groups.includes(want) ? want : (LS.get('rgrp') != null && groups.includes(LS.get('rgrp')) ? LS.get('rgrp') : (groups.find((x) => x) ?? groups[0]));
  const box = h('div');
  const chips = h('div', { class: 'chips' });
  const draw = async () => {
    fill(chips, groups.map((x) => h('button', { class: 'chip' + (x === g ? ' on' : ''), onclick: () => { g = x; LS.set('rgrp', x); draw(); } }, x || 'Guruhsiz')));
    if (g == null) { fill(box, h('div', { class: 'card empty' }, icon('trophy'), h('p', null, 'Hali o‘quvchi yo‘q.'))); return; }
    const rows = await call('t_ranking', { p_group: g });
    const pod = (x, cls) => x ? h('div', { class: 'p ' + cls }, M.ava(x.avatar, x.xp, x.rank === 1 ? 'l' : ''), h('div', { class: 'nm' }, x.name), h('div', { class: 'xp' }, x.xp + ' XP'), h('div', { class: 'st' }, x.rank)) : h('div');
    fill(box, rows.some((x) => x.xp > 0) ? h('div', { class: 'podium' }, pod(rows[1], 'p2'), pod(rows[0], 'p1'), pod(rows[2], 'p3')) : null,
      h('div', { class: 'rlist' }, rows.map((x) => h('a', { class: 'rrow', href: '#/t/oquvchi/' + x.id, style: 'text-decoration:none;color:var(--ink)' }, h('span', { class: 'pl' }, x.rank), M.ava(x.avatar, x.xp, 's'), h('span', { class: 'nm' }, x.name), h('span', { class: 'xp' }, x.xp + ' XP')))));
  };
  fill(main, chips, box); draw();
}
async function viewActivity() {
  const main = M.page({ title: 'Faollik', tabs: 'teacher', cls: 'wide' });
  M.loading(main);
  const a = await call('t_activity');
  const max = Math.max(1, ...a.days.map((d) => d.n));
  const ICONS = { step: 'check', exercise: 'pen', cards: 'cards', mock: 'clock' };
  fill(main,
    h('div', { class: 'card' }, h('h3', null, 'So‘nggi 14 kun: kirgan o‘quvchilar'), h('div', { class: 'bars' }, a.days.map((d, i) => h('div', null, h('b', null, d.n || ''), h('i', { class: i === a.days.length - 1 ? 't' : '', style: `height:${d.n / max * 100}%` }),
      h('small', null, String(d.day).slice(8, 10)))))),
    h('div', { class: 'kgrid4', style: 'grid-template-columns:1fr' },
      h('div', { class: 'card', style: 'margin:0' }, h('h3', null, `Bugun kirganlar (${a.today.length})`), a.today.length ? h('div', { class: 'lastres' }, a.today.map((v) => h('a', { class: 'li', href: v.kind === 'guest' ? '#/t/mehmonlar' : '#/t/oquvchi/' + v.id, style: 'text-decoration:none;color:var(--ink)' },
        icon(v.kind === 'guest' ? 'guest' : 'user', 's'), h('div', { class: 't' }, h('b', null, v.name), h('small', null, `${v.group || (v.kind === 'guest' ? 'mehmon' : 'guruhsiz')} · ${M.fmtTime(v.first)} – ${M.fmtTime(v.last)} · ${v.n} marta`)))))
        : h('p', { class: 'muted small' }, 'Bugun hali hech kim kirmagan.'))),
    h('div', { class: 'card' }, h('h3', null, `7 kundan beri kirmaganlar (${a.away.length})`), a.away.length ? h('div', { class: 'lastres' }, a.away.map((v) => h('div', { class: 'li' }, icon('user', 's'),
      h('a', { class: 't', href: '#/t/oquvchi/' + v.id, style: 'text-decoration:none;color:var(--ink)' }, h('b', null, v.name), h('small', null, `${v.group || 'guruhsiz'} · ${M.ago(v.seen)}`)),
      v.phone ? h('a', { class: 'callbtn', href: telLink(v.phone), 'aria-label': 'Qo‘ng‘iroq' }, icon('phone', 's')) : null))) : h('p', { class: 'muted small' }, 'Hamma faol — zo‘r!')),
    h('div', { class: 'card feed' }, h('h3', null, 'Jonli lenta'), a.feed.length ? a.feed.slice(0, 50).map((f) => h('div', { class: 'li' }, icon(ICONS[f.type] || 'activity', 's'),
      h('div', { class: 'grow' }, h('b', null, f.name), ' ', f.type === 'step' ? 'qadamni bajardi: ' : f.type === 'mock' ? 'mock topshirdi: ' : f.type === 'cards' ? 'kartochkalar: ' : 'mashq: ', f.title || '',
        f.total ? h('span', { class: 'badge ' + (f.score / f.total >= .8 ? 'done' : f.score / f.total >= .5 ? 'go' : 'bad'), style: 'margin-left:6px' }, `${f.score}/${f.total}`) : null,
        h('div', null, h('small', null, `${f.group || ''} · ${M.ago(f.at)}`))))) : h('p', { class: 'muted small' }, 'Hali faollik yo‘q.')));
}
async function viewGuests() {
  const main = M.page({ title: 'Mehmonlar', tabs: 'teacher' });
  M.loading(main);
  const [list, st] = await Promise.all([call('t_guests'), call('t_settings')]);
  const now = Date.now(), expired = list.filter((g) => new Date(g.until) < now).length;
  fill(main,
    h('div', { class: 'card' }, h('h3', null, 'Mehmon kodi'), st.guest_code ? h('div', { class: 'row between' }, h('b', { class: 'num', style: 'font-size:24px;letter-spacing:.06em' }, st.guest_code), h('a', { class: 'btn sm ghost', href: '#/t/sozlamalar' }, 'O‘zgartirish'))
      : h('p', { class: 'muted small' }, 'Kod o‘rnatilmagan — mehmon sifatida kirish yopiq. ', h('a', { href: '#/t/sozlamalar' }, 'Sozlamalarda kod kiriting.')),
      h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Mehmon ism, telefon va kodni yozadi, 3 kunlik G-ID oladi. U faqat «Hamma (mehmonlar ham)» deb e’lon qilingan xaritalarni ko‘radi.')),
    list.length ? h('div', { class: 'card lastres' }, h('div', { class: 'row between' }, h('h3', { style: 'margin:0' }, `Mehmonlar (${list.length})`),
        expired ? h('button', { class: 'btn sm danger soft', onclick: async () => { if (!(await M.confirm(`Muddati tugagan ${expired} ta mehmon o‘chirilsinmi?`, 'O‘chirish', true))) return; const r = await call('t_guests_purge'); M.toast(`${r.deleted} ta o‘chirildi`, 'ok'); M.route(true); } }, icon('trash', 's'), `Muddati tugaganlar (${expired})`) : null),
      list.map((g) => { const live = new Date(g.until) > now; return h('div', { class: 'li' }, icon('guest', 's'),
        h('div', { class: 't' }, h('b', null, g.name, ' ', h('span', { class: 'badge ' + (live ? 'new' : '') }, g.id)), h('small', null, `${fmtPhone(g.phone)} · ${M.ago(g.created)} · ${live ? 'tugashi: ' + M.fmtDate(g.until) : 'muddati tugagan'} · ${g.steps} qadam, ${g.tries} natija`)),
        g.phone ? h('a', { class: 'callbtn', href: telLink(g.phone), 'aria-label': 'Qo‘ng‘iroq' }, icon('phone', 's')) : null); }))
      : h('div', { class: 'card empty' }, icon('guest'), h('p', null, 'Hali mehmon yo‘q.')));
}

/* ------------------------------------------------------------ settings */
function resizePhoto(file) {
  return new Promise((res, rej) => {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); let q = .84, d = c.toDataURL('image/jpeg', q); while (d.length > 650000 && q > .4) { q -= .08; d = c.toDataURL('image/jpeg', q); } URL.revokeObjectURL(img.src); res(d);
    }; img.onerror = () => rej(new Error('Rasmni ochib bo‘lmadi')); img.src = URL.createObjectURL(file);
  });
}
async function viewSettings() {
  const main = M.page({ title: 'Sozlamalar', tabs: 'teacher' });
  M.loading(main);
  const st = await call('t_settings');
  const f = (v, attrs) => h('input', Object.assign({ class: 'inp', value: v || '' }, attrs || {}));
  const brand = f(st.brand, { id: 'setBrand', maxlength: '40' }), name = f(st.teacher), phone = f(st.phone, { inputmode: 'tel', placeholder: '+998 90 123 45 67' }), tg = f(st.tg, { placeholder: 'kanal_yoki_username' }), addr = f(st.addr, { placeholder: 'Shahar, ko‘cha, mo‘ljal' });
  const subject = f(st.subject, { id: 'setSubject', maxlength: '60', placeholder: 'Masalan: Matematika yoki Milliy sertifikat fanlari' });
  const headline = f(st.headline, { id: 'setHeadline', maxlength: '120', placeholder: 'Masalan: Matematikadan milliy sertifikatga tizimli tayyorgarlik' });
  const tagline = h('textarea', { class: 'inp', id: 'setTagline', maxlength: '240', placeholder: 'Bosh sahifadagi 1 gap: kimlar uchun va nima beradi', style: 'min-height:70px' }, st.tagline || '');
  const about = h('textarea', { class: 'inp', placeholder: 'Bosh sahifadagi bog‘lanish bo‘limi uchun 1–2 gap', style: 'min-height:90px' }, st.about || '');
  const code = f(st.guest_code, { placeholder: 'masalan MEHMON-25', autocapitalize: 'characters' });
  const rank = h('input', { type: 'checkbox', checked: st.show_rank });
  const e1 = h('div', { class: 'err' }), e2 = h('div', { class: 'err' });
  const gen = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(6)); code.value = (M.initials(brand.value) || 'MH') + '-' + [...b].map((x) => A[x % A.length]).join(''); };
  const old = M.pwField({ autocomplete: 'current-password' }), nw = M.pwField({ autocomplete: 'new-password' });

  /* colour: one hue recolours the whole platform; the change shows at once and is kept on Save.
     Leaving the page without saving puts the saved colour and name back. */
  let hue = +st.hue || 262;
  const restore = () => { window.removeEventListener('hashchange', restore); if (S.info) { S.info.hue = +st.hue || 262; S.info.brand = st.brand; M.applyTheme(); } };
  const preview = () => { S.info = Object.assign({}, S.info || {}, { hue, brand: brand.value || st.brand }); M.applyTheme(); drawHues(); fill(markBox, M.mark(), h('div', null, h('b', null, brand.value || 'Nomi'), h('span', null, subject.value || 'O‘quv platforma'))); };
  const hueBox = h('div', { class: 'huebox' });
  const custom = h('input', { type: 'color', class: 'huepick', 'aria-label': 'Boshqa rang', oninput: (e) => { const c = e.target.value; const r = parseInt(c.slice(1, 3), 16) / 255, g = parseInt(c.slice(3, 5), 16) / 255, bl = parseInt(c.slice(5, 7), 16) / 255;
    const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn; let hh = 0; if (d) { hh = mx === r ? ((g - bl) / d) % 6 : mx === g ? (bl - r) / d + 2 : (r - g) / d + 4; hh = Math.round(hh * 60); if (hh < 0) hh += 360; } hue = hh; preview(); } });
  const drawHues = () => fill(hueBox, M.HUES.map(([n, v]) => h('button', { type: 'button', class: 'huechip' + (v === hue ? ' on' : ''), style: `--hc:${M.paletteOf(v, false)['--brand']}`, title: n, 'aria-label': n, 'aria-pressed': v === hue ? 'true' : 'false', onclick: () => { hue = v; M.snd('tap'); preview(); } }, h('i'), h('span', null, n))),
    h('label', { class: 'huechip custom', title: 'Boshqa rang' }, custom, h('i'), h('span', null, 'Boshqa')));
  const markBox = h('div', { class: 'logo markprev' });
  brand.addEventListener('input', preview); subject.addEventListener('input', preview);

  /* sections ("yo‘nalishlar"): up to 12, each a name + icon; ones with materials cannot be removed */
  const used = new Set((st.used_areas || []).map(Number));
  let areas = (st.areas || []).map((x) => ({ id: +x.id, name: x.name, icon: x.icon || 'book' }));
  const areaBox = h('div', { class: 'arealist' });
  const pickIcon = (ar) => { const md = M.modal({ title: 'Belgi tanlang', body: h('div', { class: 'iconpick' }, M.SUBJECT_ICONS.map((ic) => h('button', { type: 'button', class: ic === ar.icon ? 'on' : '', 'aria-label': ic, onclick: () => { ar.icon = ic; md.close(); drawAreas(); } }, icon(ic)))) }); };
  const drawAreas = () => fill(areaBox, areas.map((ar, i) => h('div', { class: 'arearow' },
      h('button', { type: 'button', class: 'iconbtn areaic', 'aria-label': 'Belgini almashtirish', onclick: () => pickIcon(ar) }, icon(ar.icon)),
      h('input', { class: 'inp', value: ar.name, maxlength: '40', 'aria-label': `${i + 1}-yo‘nalish nomi`, oninput: (e) => { ar.name = e.target.value; } }),
      used.has(ar.id) ? h('span', { class: 'badge', title: 'Bu yo‘nalishda materiallar bor' }, 'ishlatilmoqda')
        : h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'O‘chirish', disabled: areas.length < 2, onclick: () => { areas.splice(i, 1); drawAreas(); } }, icon('trash')))),
    areas.length < 12 ? h('button', { type: 'button', class: 'btn sm ghost', id: 'addArea', onclick: () => { let id = 1; while (areas.some((x) => x.id === id)) id++; areas.push({ id, name: '', icon: M.SUBJECT_ICONS[areas.length % M.SUBJECT_ICONS.length] }); drawAreas(); const ins = areaBox.querySelectorAll('input'); if (ins.length) ins[ins.length - 1].focus(); } }, icon('plus', 's'), 'Yo‘nalish qo‘shish') : null);
  const pg = (st.pgroups || ['1-guruh savollar', '2-guruh savollar', '3-guruh savollar']).map((v) => f(v, { maxlength: '30' }));

  const photoBox = h('div', { class: 'row' });
  const drawPhoto = (has) => fill(photoBox, has ? h('span', { class: 'badge done' }, 'Rasm qo‘yilgan') : h('span', { class: 'badge' }, 'Rasm yo‘q — bosh sahifada platforma ekranlari ko‘rinadi'),
    h('label', { class: 'btn sm ghost', style: 'cursor:pointer' }, icon('upload', 's'), has ? 'Almashtirish' : 'Rasm yuklash', h('input', { type: 'file', accept: 'image/*', class: 'hidden', onchange: async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const d = await resizePhoto(file); await call('t_photo_save', { p_data: d }); S.info = null; M.toast('Rasm saqlandi', 'ok'); drawPhoto(true); } catch (er) { M.toast(M.msgOf(er), 'bad'); } } })),
    has ? h('button', { class: 'btn sm danger soft', onclick: async () => { if (!(await M.confirm('Rasm o‘chirilsinmi?', 'O‘chirish', true))) return; await call('t_photo_save', { p_data: null }); S.info = null; drawPhoto(false); } }, 'O‘chirish') : null);
  drawPhoto(st.photo);
  fill(main,
    h('div', { class: 'card' }, h('h2', null, 'Platforma ko‘rinishi'),
      h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'Nom, fan va rang hamma joyda — bosh sahifa, o‘quvchi kabineti, kirish kartalari va sertifikatlarda — birdan o‘zgaradi.'),
      markBox,
      h('label', { class: 'field' }, h('span', null, 'Markaz yoki platforma nomi'), brand),
      h('label', { class: 'field' }, h('span', null, 'Fan (logotip ostida)'), subject),
      h('label', { class: 'field' }, h('span', null, 'Bosh sahifa sarlavhasi'), headline),
      h('label', { class: 'field' }, h('span', null, 'Qisqa tavsif'), tagline),
      h('div', { class: 'field' }, h('span', null, 'Rang'), hueBox)),
    h('div', { class: 'card' }, h('h2', null, 'Yo‘nalishlar'),
      h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'O‘quvchi topshiriqlarni shu bo‘limlarda ko‘radi. Bitta fan bo‘lsa — mavzu bo‘limlari (masalan Algebra, Geometriya), bir nechta fan bo‘lsa — fanlar nomi. 12 tagacha.'),
      areaBox),
    h('div', { class: 'card' }, h('h2', null, 'Qog‘oz test savol guruhlari'),
      h('p', { class: 'small muted', style: 'margin-top:-4px' }, 'Qog‘oz testda har bir savol shu uch guruhdan biriga tegishli bo‘ladi va natijada alohida ko‘rsatiladi. Masalan: Oson / O‘rta / Qiyin.'),
      h('div', { class: 'pgrid' }, pg.map((x, i) => h('label', { class: 'field' }, h('span', null, `${i + 1}-guruh`), x)))),
    h('div', { class: 'card' }, h('h2', null, 'Bosh sahifa'), h('label', { class: 'field' }, h('span', null, 'Ustoz ismi'), name),
      h('label', { class: 'field' }, h('span', null, 'Qisqacha (bog‘lanish bo‘limida)'), about), h('div', { class: 'field' }, h('span', null, 'Ustoz rasmi'), photoBox,
        h('div', { class: 'hint' }, 'Rasm faqat bosh sahifada ko‘rinadi. Yonida hech narsa chiqmaydi.'))),
    h('div', { class: 'card' }, h('h2', null, 'Aloqa'), h('label', { class: 'field' }, h('span', null, 'Telefon'), phone), h('label', { class: 'field' }, h('span', null, 'Telegram'), tg, h('div', { class: 'hint' }, '«Darsga yozilish» tugmasi shu manzilga olib boradi.')),
      h('label', { class: 'field' }, h('span', null, 'Manzil'), addr)),
    h('div', { class: 'card' }, h('h2', null, 'Mehmonlar va reyting'), h('label', { class: 'field' }, h('span', null, 'Mehmon kodi'), h('div', { class: 'row nw' }, code, h('button', { class: 'btn ghost sm', type: 'button', onclick: gen }, 'Yangi kod')),
        h('div', { class: 'hint' }, 'Bo‘sh qoldirilsa, mehmon sifatida kirish yopiladi. Kodni faqat siz yozasiz — u hech qayerda ko‘rinmaydi.')),
      h('label', { class: 'switch' }, rank, h('span', null, 'Qog‘oz test natijasida o‘quvchiga o‘rnini ko‘rsatish'))),
    e1, h('button', { class: 'btn block big', id: 'setSave', onclick: async (ev) => {
      e1.textContent = '';
      const ar = areas.map((x) => ({ id: x.id, name: x.name.trim(), icon: x.icon }));
      if (ar.some((x) => !x.name)) { e1.textContent = 'Har bir yo‘nalishning nomini yozing (keraksizini o‘chiring).'; return; }
      if (pg.some((x) => !x.value.trim())) { e1.textContent = 'Qog‘oz test guruhlarining uchala nomini yozing.'; return; }
      M.busy(ev.currentTarget, true, '');
      try { await call('t_settings_save', { p_set: { brand: brand.value, teacher: name.value, about: about.value, phone: phone.value, tg: tg.value, addr: addr.value, guest_code: code.value, show_rank: rank.checked,
          subject: subject.value, headline: headline.value, tagline: tagline.value, hue, areas: ar, pgroups: pg.map((x) => x.value.trim()) } });
        window.removeEventListener('hashchange', restore); S.info = null; M.toast('Saqlandi', 'ok'); M.route(true); }
      catch (e) { e1.textContent = M.msgOf(e); M.busy(ev.currentTarget, false, 'Saqlash'); } } }, 'Saqlash'),
    h('div', { class: 'card', style: 'margin-top:14px' }, h('h2', null, 'Parolni almashtirish'), h('label', { class: 'field' }, h('span', null, 'Hozirgi parol'), old.el), h('label', { class: 'field' }, h('span', null, 'Yangi parol (kamida 6 belgi)'), nw.el), e2,
      h('button', { class: 'btn ghost block', onclick: async () => {
        e2.textContent = '';
        try { const r = await call('t_password', { p_old: old.inp.value, p_new: nw.inp.value });
          if (!r.ok) { e2.textContent = r.err === 'bad_login' ? 'Hozirgi parol noto‘g‘ri.' : M.msgOf(r.err); return; }
          old.inp.value = nw.inp.value = ''; M.toast('Parol almashtirildi. Boshqa qurilmalardagi kirishlar yopildi.', 'ok'); }
        catch (e) { e2.textContent = M.msgOf(e); } } }, 'Parolni almashtirish')),
    h('button', { class: 'btn danger soft block', onclick: M.logoutTeacher }, icon('out', 's'), 'Kabinetdan chiqish'));
  drawHues(); drawAreas(); preview();
  window.addEventListener('hashchange', restore);
}

M.on(/^t$/, viewOverview, 'teacher');
M.on(/^t\/oquvchilar$/, viewStudents, 'teacher');
M.on(/^t\/oquvchi\/([1-9]\d{4})$/, viewStudent, 'teacher');
M.on(/^t\/topshiriqlar$/, viewAssignments, 'teacher');
M.on(/^t\/material\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/, viewMaterial, 'teacher');
M.on(/^t\/reyting$/, viewRanking, 'teacher');
M.on(/^t\/faollik$/, viewActivity, 'teacher');
M.on(/^t\/mehmonlar$/, viewGuests, 'teacher');
M.on(/^t\/sozlamalar$/, viewSettings, 'teacher');
M.call = call;
})();
