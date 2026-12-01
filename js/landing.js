/* Platform · landing page (any subject), 1-minute quiz, free guide.
   Every word that names the centre, the subject or the sections comes from Settings (app_info). */
(function () {
'use strict';
const { h, fill, icon, rpc, S } = M;

const brand = () => M.brandName();
const subj = () => M.subject() || 'O‘quv platforma';
const tgUrl = (u) => 'https://t.me/' + u;
const telUrl = (p) => 'tel:' + String(p).replace(/[^\d+]/g, '');
const signUp = () => { const i = S.info || {}; return i.tg ? tgUrl(i.tg) : i.phone ? telUrl(i.phone) : null; };
const jumpTo = (e, href) => { if (href.startsWith('#') && !href.startsWith('#/')) { e.preventDefault(); const el = document.getElementById(href.slice(1)); if (el) el.scrollIntoView({ behavior: 'smooth' }); } };

function topbar(menuItems) {
  const open = () => {
    const ov = h('div', { class: 'lp-menu', role: 'dialog', 'aria-label': 'Menyu' },
      h('button', { class: 'xbtn', 'aria-label': 'Yopish', onclick: () => ov.remove() }, '×'),
      menuItems.map(([href, label]) => h('a', { href, onclick: (e) => { ov.remove(); jumpTo(e, href); } }, label)),
      h('div', { class: 'lp-menu-cta' }, h('a', { href: '#/kirish', class: 'btn big' }, 'O‘quvchi ID bilan kirish'), h('a', { href: '#/ustoz', class: 'btn big ghost' }, 'Ustoz kabinetiga kirish')));
    document.body.append(ov);
  };
  return h('header', { class: 'lp-top' },
    h('a', { class: 'logo', href: '#/', 'aria-label': brand() }, M.mark(), h('div', null, h('b', null, brand()), h('span', null, subj()))),
    h('nav', null, menuItems.map(([href, label]) => h('a', { href, onclick: (e) => jumpTo(e, href) }, label))),
    h('div', { class: 'grow' }), M.themeBtn(),
    h('a', { class: 'btn sm', href: '#/kirish', style: 'margin-left:4px' }, 'Kirish'),
    h('button', { class: 'iconbtn menu', 'aria-label': 'Menyu', onclick: open }, icon('menu')));
}

/* run once, when an element first comes into view */
const seen = (el, fn) => { if (!('IntersectionObserver' in window)) return fn(); const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { threshold: .35 }); io.observe(el); };
const zoom = (src) => { const z = h('div', { class: 'zoom', onclick: () => z.remove() }, h('img', { src, alt: '' })); document.body.append(z); };

/* teacher panel: real screens of a made-up demo class; each tab swaps the screen */
const TEACHER = [['students', 'users', 'O‘quvchilar'], ['upload', 'upload', 'Material yuklash'], ['tasks', 'layers', 'Topshiriqlar'], ['results', 'chart', 'Natijalar'], ['scan', 'scan', 'Skaner']];
function teacherPanel() {
  const src = h('source', { media: '(min-width: 760px)', srcset: `img/teacher-${TEACHER[0][0]}-d.webp` });
  const img = h('img', { src: `img/teacher-${TEACHER[0][0]}-m.webp`, alt: `Ustoz kabineti: ${TEACHER[0][2]}`, loading: 'lazy' });
  const frame = h('button', { class: 'tframe', id: 'tshot', 'aria-label': 'Ekranni kattalashtirish', onclick: () => zoom(img.currentSrc || img.src) },
    h('span', { class: 'tbar', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('picture', null, src, img));
  const tabs = h('div', { class: 'ttabs' }, TEACHER.map(([k, ic, t], i) => h('button', { class: 'ttab' + (i ? '' : ' on'), 'aria-pressed': i ? 'false' : 'true', 'aria-controls': 'tshot',
    onclick: (e) => {
      const on = e.currentTarget;
      tabs.querySelectorAll('.ttab').forEach((b) => { b.classList.toggle('on', b === on); b.setAttribute('aria-pressed', String(b === on)); });
      src.srcset = `img/teacher-${k}-d.webp`; img.src = `img/teacher-${k}-m.webp`; img.alt = `Ustoz kabineti: ${t}`;
    } }, icon(ic, 's'), h('span', null, t))));
  seen(frame, () => { const big = matchMedia('(min-width: 760px)').matches; TEACHER.slice(1).forEach(([k]) => { const im = new Image(); im.src = `img/teacher-${k}-${big ? 'd' : 'm'}.webp`; }); });
  return h('div', { class: 'tpanel' }, h('div', { class: 'tside' }, h('h2', null, 'Ustozlar uchun'),
    h('p', { class: 'muted', style: 'margin:-4px 0 14px' }, 'O‘quvchilar, materiallar, natijalar va qog‘oz testlar — bitta kabinetda.'), tabs), frame);
}

const FEATS = [
  ['upload', 'Istalgan fan', 'Darslik, kartochka, mashq va mock imtihonni oddiy matn bilan yuklaysiz — platforma o‘zi interaktiv qiladi.'],
  ['map', 'Qadamma-qadam xaritalar', 'Har bir mavzu — dars, kartochkalar va mashqdan iborat yo‘l. O‘quvchi XP yig‘adi va sertifikat oladi.'],
  ['clock', 'Vaqtli mock imtihonlar', 'Natija serverda hisoblanadi: javoblar topshirilgandan keyingina ochiladi.'],
  ['scan', 'Qog‘oz test skaneri', 'Javoblar varaqasini telefon kamerasi bilan tekshiring — natija va reyting darhol tayyor.'],
  ['chart', 'Tahlil va reyting', 'Har bir o‘quvchining zaif va kuchli mavzulari, guruh reytingi va faolligi.'],
  ['lock', 'Materiallar himoyada', 'Darslar ochiq internetda turmaydi: faqat siz bergan ID va parol bilan ko‘rinadi.'],
];

async function viewLanding() {
  const info = S.info || {}; const mats = info.materials || []; const c = info.counts || {};
  const contacts = info.phone || info.tg || info.addr;
  document.title = `${brand()} — ${subj()}`;
  const root = document.getElementById('app'); root.replaceChildren();
  const menu = [['#ustozlar', 'Ustozlar uchun'], ['#oquvchilar', 'O‘quvchilar uchun'], ['#yonalishlar', 'Yo‘nalishlar'], info.quiz ? ['#sinov', '1 daqiqalik sinov'] : null,
    contacts ? ['#aloqa', 'Bog‘lanish'] : null].filter(Boolean);
  const lp = h('div', { class: 'lp' });
  root.append(lp);
  lp.append(topbar(menu));

  /* hero: what it is, the two ways in, and the product itself (or the teacher's photo, once one is set) */
  const shot = h('div', { class: 'lp-shot', 'aria-hidden': 'true' }, h('img', { class: 'lap', src: 'img/teacher-results-d.webp', alt: '' }), h('img', { class: 'ph', src: 'img/shot-home.webp', alt: '' }));
  let visual = shot;
  if (info.photo) {
    visual = h('div', { class: 'lp-photo' });
    rpc('landing_photo').then((src) => { if (src) fill(visual, h('img', { src, alt: info.teacher ? `Ustoz ${info.teacher}` : 'Ustoz' })); else visual.replaceWith(shot); }).catch(() => visual.replaceWith(shot));
  }
  const su = signUp();
  const stats = [[c.lessons, 'dars'], [c.questions, 'savol'], [c.cards, 'kartochka'], [c.students, 'o‘quvchi']].filter(([n]) => n > 0);
  lp.append(h('section', { class: 'lp-sec lp-hero' },
    h('div', null,
      h('h1', null, info.headline || `${M.subject() ? M.subject() + ' bo‘yicha' : 'Har bir fan bo‘yicha'} tizimli tayyorgarlik`),
      h('p', { class: 'lead' }, info.tagline || 'Ustoz dars va topshiriqlarni boshqaradi, o‘quvchi ID bilan kirib qadamma-qadam tayyorlanadi.'),
      h('div', { class: 'cta2' }, h('a', { class: 'btn big', href: '#/kirish' }, 'O‘quvchi ID bilan kirish'), h('a', { class: 'btn big ghost', href: '#/ustoz' }, 'Ustoz kabinetiga kirish')),
      info.teacher || su ? h('p', { class: 'who' }, info.teacher ? `Ustoz ${info.teacher}` : null, info.teacher && su ? ' · ' : null,
        su ? h('a', { href: su, target: '_blank', rel: 'noopener' }, 'Darsga yozilish') : null) : null,
      stats.length ? h('div', { class: 'lp-stats' }, stats.map(([n, l]) => h('div', null, h('b', null, n), h('span', null, l)))) : null),
    visual));

  /* the sections the teacher named: shows at a glance that the platform fits his subject(s) */
  lp.append(h('section', { class: 'lp-sec', id: 'yonalishlar' }, h('h2', null, 'Yo‘nalishlar'),
    h('p', { class: 'lead', style: 'color:var(--ink2)' }, 'Har bir yo‘nalishda darslar, kartochkalar, mashqlar va mock imtihonlar bor.'),
    h('div', { class: 'lp-subjects' }, M.AREA_IDS.map((a) => h('span', null, icon(M.AREA_ICON[a] || 'book', 's'), M.AREA[a]))),
    (() => {
      const areas = M.AREA_IDS.map((a) => [a, mats.filter((m) => m.area === a)]).filter(([, l]) => l.length);
      const mocks = mats.filter((m) => !m.area);
      return [mocks.length ? h('div', { class: 'mats', style: 'margin-top:26px' }, mocks.map((m) => h('article', { class: 'mat mock' }, h('h3', null, m.title), m.note ? h('p', null, m.note) : null,
          h('a', { class: 'btn white', href: '#/kirish' }, 'Platformaga kirish', icon('next', 's'))))) : null,
        areas.length ? h('div', { class: 'topics' }, areas.map(([a, l]) => h('div', null, h('h3', null, M.AREA[a]), h('ul', null, l.map((m) => h('li', null, m.title)))))) : null];
    })()));

  /* for teachers: the real panel, one tab per section, then what makes it work for any subject */
  lp.append(h('section', { class: 'lp-sec', id: 'ustozlar' }, teacherPanel(),
    h('div', { class: 'lp-feats' }, FEATS.map(([ic, t, d]) => h('article', null, icon(ic), h('h3', null, t), h('p', null, d))))));
  lp.append(h('section', { class: 'lp-sec' }, h('div', { class: 'lp-upload' },
    h('div', null, h('h2', null, 'Yangi mavzu — 5 daqiqada'), h('p', null, 'Ustoz o‘z materialini oddiy matn bilan yozadi yoki Word’dan nusxa oladi. Platforma uni dars, kartochkalar va avtomatik tekshiriladigan mashqqa aylantiradi.'),
      h('p', null, 'Matematika, tarix, biologiya, ona tili, huquq yoki chet tili — format bir xil.')),
    h('pre', { 'aria-label': 'Material yozish namunasi', html: '<b># Hujayra tuzilishi</b>\n\n<b>## Dars:</b> Hujayra nima?\nHujayra — tirik organizmning eng kichik tuzilish birligi.\n\n<b>## Kartochkalar</b>\nMitoxondriya <i>—</i> hujayraning energiya stansiyasi\n\n<b>## Mashq:</b> Tez tekshiruv\n1. O‘simlik hujayrasida bo‘ladigan qism?\nA) Sentriola\nB) Xloroplast <i>*</i>' }))));

  /* for students: how to get in, and three screens (a row on a computer, one at a time on a phone) */
  const shots = [['img/shot-map.webp', 'Xarita: dars, kartochkalar, mashq'], ['img/shot-lesson.webp', 'Dars: o‘qing, belgilang, eslab qoling'], ['img/shot-mock.webp', 'Mock natijasi va tahlil']];
  const strip = h('div', { class: 'shots scroll-x' }, shots.map(([src, cap]) => h('figure', null, h('button', { class: 'shot', 'aria-label': cap + ' — kattalashtirish', onclick: () => zoom(src) },
    h('img', { src, alt: cap, loading: 'lazy', onerror: (e) => { e.target.closest('figure').remove(); } })), h('figcaption', null, cap))));
  const dots = h('div', { class: 'sdots', 'aria-hidden': 'true' }, shots.map((_, i) => h('i', { class: i ? null : 'on' })));
  let raf = 0;
  strip.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    const mid = strip.scrollLeft + strip.clientWidth / 2; let best = 0, bd = Infinity;
    [...strip.children].forEach((f, i) => { const d = Math.abs(f.offsetLeft + f.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === best)); }); }, { passive: true });
  lp.append(h('section', { class: 'lp-sec', id: 'oquvchilar' }, h('h2', null, 'O‘quvchilar uchun'),
    h('p', { class: 'lead' }, 'Ustozingiz bergan 5 xonali ID bilan kiring. Birinchi kirishda o‘zingiz uchun parol yaratasiz.'), strip, dots,
    h('div', { class: 'row', style: 'margin-top:18px' }, h('a', { class: 'btn', href: '#/kirish' }, 'ID bilan kirish'), h('a', { class: 'btn ghost', href: '#/qollanma' }, 'Qo‘llanma'))));

  /* quiz */
  if (info.quiz) { const q = h('section', { class: 'lp-sec', id: 'sinov' }); lp.append(q); quizBlock(q); }

  /* contacts */
  if (contacts) lp.append(h('section', { class: 'lp-sec', id: 'aloqa' }, h('h2', null, 'Bog‘lanish'),
    info.about ? h('p', { class: 'lead' }, info.about) : null,
    h('div', { class: 'contacts' },
      info.tg ? h('a', { class: 'contact', href: tgUrl(info.tg), target: '_blank', rel: 'noopener' }, icon('send'), h('div', null, h('b', null, 'Telegram'), h('span', null, '@' + info.tg))) : null,
      info.phone ? h('a', { class: 'contact', href: telUrl(info.phone) }, icon('phone'), h('div', null, h('b', null, 'Telefon'), h('span', null, info.phone))) : null,
      info.addr ? h('div', { class: 'contact' }, icon('pin'), h('div', null, h('b', null, 'Manzil'), h('span', null, info.addr))) : null)));

  lp.append(h('footer', { class: 'lp-foot' }, h('span', null, `© ${new Date().getFullYear()} ${brand()} · ${subj()}`),
    h('span', { class: 'row' }, h('a', { href: '#/qollanma' }, 'Qo‘llanma'), h('a', { href: '#/ustoz' }, 'Ustoz kabineti'))));
}

/* ------------------------------------------------------------ 1-minute quiz */
async function quizBlock(sec) {
  const box = h('div', { class: 'quiz' });
  fill(sec, box);
  let data = null;
  const start = async () => {
    if (!data) { try { data = await rpc('landing_quiz'); } catch (e) { M.toast(M.msgOf(e), 'bad'); return; } }
    run(data);
  };
  fill(box, h('div', { class: 'qintro' }, h('div', null, h('h2', null, '1 daqiqalik sinov'), h('p', null, 'Bir necha savol, 60 soniya. Ro‘yxatdan o‘tish shart emas.')),
    h('button', { class: 'btn big', onclick: start }, icon('play', 's'), 'Sinovni boshlash')));
  function run(d) {
    const qs = d.questions || []; let i = 0, timer = null, left = 60; const picks = [];
    const tEl = h('span', { class: 'timer' }), bar = h('i', { style: 'width:0%' });
    const finish = () => { clearInterval(timer); M.stopQuiz = null; result(qs, picks, d.status); };
    M.stopQuiz = () => clearInterval(timer);
    timer = setInterval(() => { left--; tEl.textContent = M.mmss(left); tEl.classList.toggle('low', left <= 10); if (left <= 0) finish(); }, 1000);
    tEl.textContent = M.mmss(left);
    const show = () => {
      if (i >= qs.length) return finish();
      const q = qs[i]; bar.style.width = (i / qs.length * 100) + '%';
      fill(box, h('div', { class: 'qtop' }, h('span', null, `${i + 1} / ${qs.length}`), h('span', null, icon('clock', 's'), ' ', tEl)), h('div', { class: 'bar' }, bar),
        h('div', { class: 'qq' }, q.q), q.o.map((o, k) => h('button', { class: 'opt', onclick: (e) => { picks[i] = k; M.snd('tap'); e.currentTarget.classList.add('on'); setTimeout(() => { i++; show(); }, 180); } },
          h('span', { class: 'l' }, 'ABCD'[k]), h('span', null, o))));
    };
    show();
  }
  function result(qs, picks, status) {
    const ok = qs.filter((q, k) => picks[k] === q.a).length, pc = qs.length ? ok / qs.length : 0;
    const lvl = pc >= 0.8 ? ['Zo‘r natija', 'Asos mustahkam. Mock imtihonlar va murakkab mavzular bilan davom eting.'] :
      pc >= 0.5 ? ['Yaxshi poydevor', 'Asosiy tushunchalar tanish. Xaritalar bo‘yicha muntazam mashq natijani tez oshiradi.'] :
      ['Endi boshlayapsiz', 'Darslar oddiydan murakkabga qarab boradi — qadamma-qadam yurish uchun ayni vaqt.'];
    M.snd(pc >= 0.7 ? 'done' : 'open');
    const wrong = qs.map((q, k) => [q, k]).filter(([q, k]) => picks[k] !== q.a);
    const su = signUp();
    fill(box, h('div', { class: 'result-head' }, h('div', { class: 'ring', style: `--p:${Math.round(pc * 100)}` }, h('b', null, ok, h('small', null, '/' + qs.length))),
        h('h3', null, lvl[0]), h('p', { class: 'muted' }, lvl[1])),
      wrong.length ? h('div', { style: 'margin-top:8px' }, h('h4', null, 'Xatolar va to‘g‘ri javoblar'), wrong.map(([q, k]) => h('div', { class: 'why', style: 'margin-bottom:10px' },
        h('b', null, q.q), h('div', { style: 'margin-top:6px' }, picks[k] != null ? h('div', { style: 'color:var(--red)' }, '✗ ', q.o[picks[k]]) : h('div', { class: 'muted' }, '— javob berilmadi'),
          h('div', { class: 'ra' }, '✓ ', q.o[q.a])), q.src ? h('q', null, q.src) : null, q.ref ? h('small', { class: 'muted' }, q.ref) : null))) : h('p', { class: 'center ok-msg' }, 'Hammasi to‘g‘ri — zo‘r natija!'),
      status === 'draft' ? h('p', { class: 'tiny muted center' }, 'Sinov savollari ustoz tekshiruvidan o‘tmoqda.') : null,
      h('div', { class: 'row', style: 'justify-content:center;margin-top:14px' }, su ? h('a', { class: 'btn', href: su, target: '_blank', rel: 'noopener' }, 'Darsga yozilish') : null,
        h('a', { class: 'btn ghost', href: '#/kirish' }, 'Platformaga kirish'), h('button', { class: 'btn ghost', onclick: () => quizBlock(box.parentNode) }, icon('refresh', 's'), 'Qayta')));
  }
}

/* ------------------------------------------------------------ guide (public, shareable): how to use the platform + the answer sheet */
async function viewGuide() {
  const root = document.getElementById('app'); root.replaceChildren();
  document.title = `Qo‘llanma — ${brand()}`;
  const lp = h('div', { class: 'lp' }); root.append(lp);
  lp.append(topbar([['#/', 'Bosh sahifa'], ['#boshlash', 'Boshlash'], ['#mock', 'Mock imtihon'], ['#varaq', 'Javoblar varaqasi']]));
  const share = async () => {
    const url = location.origin + location.pathname + '#/qollanma', title = `${brand()}: qo‘llanma`;
    if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); M.toast('Havola nusxalandi', 'ok'); } catch (e) { prompt('Havolani nusxalang:', url); }
  };
  const su = signUp();
  lp.append(h('section', { class: 'lp-sec guide' },
    h('h1', null, `${brand()}: o‘quvchi uchun qo‘llanma`),
    h('p', { class: 'lead', style: 'color:var(--ink2);font-size:18px' }, 'Platformaga qanday kirish, topshiriqlarni qanday bajarish va qog‘oz test javoblar varaqasini to‘g‘ri to‘ldirish.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: share }, icon('share', 's'), 'Ulashish'), h('a', { class: 'btn ghost', href: '#/kirish' }, 'Platformaga kirish')),
    h('h2', { id: 'boshlash', style: 'margin-top:40px' }, 'Boshlash'),
    h('ol', null,
      h('li', null, 'Ustozingizdan 5 xonali ID oling (kirish kartasidagi QR kod ham shu sahifani ochadi).'),
      h('li', null, '«Kirish» sahifasida ID ni yozing va birinchi marta o‘zingiz uchun 4–8 raqamli parol yarating.'),
      h('li', null, '«Topshiriqlar» bo‘limida xaritani oching: dars → kartochkalar → mashq. Har bir qadam XP beradi.'),
      h('li', null, 'Xaritani oxirigacha bajarsangiz, ismingiz yozilgan sertifikat ochiladi.')),
    h('div', { class: 'factgrid' }, [['XP', 'har bir bajarilgan qadam uchun'], ['Reyting', 'guruhdagi o‘rningiz'], ['Tahlil', 'zaif va kuchli mavzular'], ['Sertifikat', 'xarita tugagach']].map(([b, s]) => h('div', null, h('b', null, b), h('span', { class: 'muted' }, s)))),
    h('h2', { id: 'mock', style: 'margin-top:40px' }, 'Mock imtihon'),
    h('ul', null,
      h('li', null, 'Mock vaqtli o‘tadi. Sahifani yopsangiz ham vaqt to‘xtamaydi; vaqt tugaganda ish o‘zi topshiriladi.'),
      h('li', null, 'Test topshiriqlarida bitta javobni tanlang, ochiq topshiriqlarda javobni o‘zingiz yozing (son yoki so‘z).'),
      h('li', null, 'Natija, qismlar bo‘yicha ball va to‘g‘ri javoblar topshirgandan keyin ko‘rinadi.')),
    h('h2', { id: 'varaq', style: 'margin-top:40px' }, 'Qog‘oz test: javoblar varaqasi'),
    h('p', null, 'Qog‘oz testlarda 1–35-topshiriqlar — test (A, B, C yoki D), 36–45-topshiriqlar — yozma javob. Varaq telefon kamerasi bilan tekshiriladi.'),
    h('ol', null,
      h('li', null, 'Yuqoridagi kataklarga ism-familiya va guruhingizni yozing.'),
      h('li', null, 'ID ustunlarida har bir raqam uchun bitta doirachani to‘liq bo‘yang.'),
      h('li', null, 'Test qismida har bir qatorda faqat bitta doirachani to‘q rangli ruchka bilan to‘liq bo‘yang. Ikkita belgi xato hisoblanadi.'),
      h('li', null, 'Yozma qismda javobni katak ichiga aniq yozing.'),
      h('li', null, 'Varaqni bukmang va burchaklardagi qora belgilarni yopmang.')),
    h('p', null, h('a', { href: 'javoblar-varaqasi.pdf', target: '_blank', rel: 'noopener' }, icon('down', 's'), ' Javoblar varaqasini yuklab olish (PDF, A4)')),
    h('div', { class: 'lp-cta-band', style: 'margin-top:40px' }, h('div', null, h('h2', null, 'Mashq qilishni boshlang'), h('p', null, 'Darslar, kartochkalar, mashqlar va mock imtihonlar — ustoz bergan ID bilan.')),
      h('div', { class: 'row' }, h('a', { class: 'btn big white', href: '#/kirish' }, 'Platformaga kirish'), su ? h('a', { class: 'btn big line-w', href: su, target: '_blank', rel: 'noopener' }, 'Darsga yozilish') : null))));
  lp.append(h('footer', { class: 'lp-foot' }, h('span', null, `© ${new Date().getFullYear()} ${brand()} · ${subj()}`), h('a', { href: '#/' }, 'Bosh sahifa')));
}

M.on(/^$/, viewLanding);
M.on(/^qollanma$/, viewGuide);
const prevStop = M.stopAll;
M.stopAll = () => { if (M.stopQuiz) M.stopQuiz(); if (prevStop) prevStop(); };
})();
