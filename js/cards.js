/* Platform · printed login cards: A4 portrait, 4 portrait cards per sheet (88 × 128 mm, 3 mm bleed, crop marks),
   each with the student's name, ID, a QR code that opens sign-in with the ID filled in, and three how-to steps.
   Everything is drawn as SVG, so it prints the same with or without the browser's "background graphics" option. */
(function () {
'use strict';
const { h, icon } = M;
const C = { W: 88, H: 128, B: 3, G: 6, PW: 210, PH: 297, P: 6 };
C.X0 = (C.PW - (2 * C.W + C.G)) / 2; C.Y0 = (C.PH - (2 * C.H + C.G)) / 2;
const STEPS = ['Telefon kamerasini QR kodga tuting yoki pastdagi saytni oching.',
  'ID raqamingiz bilan kiring va o‘zingiz uchun 4–8 xonali parol yarating.',
  'Har kuni bir qadam: dars, kartochka, mashq. XP to‘plang, sertifikat oling.'];
const NOTE = 'Parolingizni hech kimga aytmang. Unutsangiz, ustozga ayting.';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = (v) => +v.toFixed(2);
/* Chrome lays SVG text out at its literal size, so millimetre text (2–7 units) gets pixel-rounded glyph widths.
   Text is therefore set at 10× size and scaled back down: spacing stays smooth and matches the canvas measurements. */
const TXT = (x, y, mm, attrs, body) => `<text transform="translate(${n2(x)} ${n2(y)}) scale(.1)" font-size="${n2(mm * 10)}" ${attrs}>${body}</text>`;
const GO = (w, fill, extra = '') => `font-family="Golos, system-ui, sans-serif" font-weight="${w}" fill="${fill}"${extra ? ' ' + extra : ''}`;
let cv = null;
const textW = (t, font) => { cv = cv || document.createElement('canvas').getContext('2d'); cv.font = font; return cv.measureText(t).width / 10; };   // fonts set at 10 px per mm
const golos = (w) => (mm) => `${w} ${mm * 10}px Golos, system-ui, sans-serif`;
const serif = (w) => (mm) => `${w} ${mm * 10}px Literata, Georgia, serif`;
function wrap(text, font, maxW) {
  const lines = []; let cur = '';
  for (const w of String(text).trim().split(/\s+/).filter(Boolean)) { const t = cur ? cur + ' ' + w : w; if (!cur || textW(t, font) <= maxW) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur); return lines;
}
function fit(text, fontOf, maxMm, minMm, maxW, maxLines) {
  for (let s = maxMm; s > minMm + 1e-6; s = Math.round((s - 0.1) * 100) / 100) {
    const f = fontOf(s), lines = wrap(text, f, maxW);
    if (lines.length <= maxLines && lines.every((l) => textW(l, f) <= maxW)) return { size: s, lines };
  }
  const f = fontOf(minMm); let lines = wrap(text, f, maxW);
  if (lines.length > maxLines) lines = lines.slice(0, maxLines - 1).concat(lines.slice(maxLines - 1).join(' '));
  lines = lines.map((l) => { if (textW(l, f) <= maxW) return l; while (l.length > 1 && textW(l + '…', f) > maxW) l = l.slice(0, -1); return l.trimEnd() + '…'; });
  return { size: minMm, lines };
}

/* guilloche: interlaced sine rings and waves, as on banknotes and diplomas */
const trace = (f, n) => { let d = ''; for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); d += (i ? 'L' : 'M') + n2(x) + ' ' + n2(y); } return d; };
const ring = (cx, cy, r, amp, lobes, strands) => { let d = ''; for (let j = 0; j < strands; j++) { const ph = (j / strands) * (Math.PI * 2 / lobes);
  d += trace((t) => { const a = t * Math.PI * 2, rr = r + amp * Math.sin(lobes * (a + ph)); return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; }, 300); } return d; };
const waves = (x0, x1, y, amp, len, strands) => { let d = ''; for (let j = 0; j < strands; j++) { const ph = (j / strands) * Math.PI;
  d += trace((t) => { const x = x0 + (x1 - x0) * t; return [x, y + amp * Math.sin((x / len) * Math.PI * 2 + ph)]; }, 140); } return d; };
/* card colours follow the platform's colour (Settings → Rang) */
const K = () => ({ g1: M.hsl(50, 31), g2: M.hsl(50, 17), g3: M.hsl(52, 9), forest: M.hsl(42, 12), ink: M.hsl(32, 11),
  mute: M.hsl(9, 39), mute2: M.hsl(10, 33), mint: M.hsl(40, 79), mint2: M.hsl(32, 81), bg: M.hsl(30, 95.5) });
let ART = null;
const art = () => ART || (ART = { rose: ring(71, 25, 21, 3.1, 16, 8) + ring(71, 25, 12.6, 2.1, 11, 6), band: waves(-3, C.W + 3, 78, 1.5, 21, 5) });

function defs(u) {
  const a = art();
  return `<defs>
<linearGradient id="g${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8E096"/><stop offset=".42" stop-color="#D6A642"/><stop offset=".7" stop-color="#B3821F"/><stop offset="1" stop-color="#EFCF72"/></linearGradient>
<radialGradient id="d${u}" cx=".86" cy=".1" r="1.08"><stop offset="0" stop-color="${K().g1}"/><stop offset=".52" stop-color="${K().g2}"/><stop offset="1" stop-color="${K().g3}"/></radialGradient>
<clipPath id="c${u}"><rect x="${-C.B}" y="${-C.B}" width="${C.W + 2 * C.B}" height="${C.H + 2 * C.B}"/></clipPath>
<clipPath id="k${u}"><rect x="${-C.B}" y="${-C.B}" width="${C.W + 2 * C.B}" height="${78 + C.B}"/></clipPath>
<path id="r${u}" d="${a.rose}"/><path id="w${u}" d="${a.band}"/>
</defs>`;
}

/* one card, drawn in its own trim coordinates (0..88 × 0..128 mm; the bleed reaches 3 mm further) */
function card(s, o, u) {
  const { W, H, B, P } = C;
  const nm = fit(s.name, serif(600), 7.4, 4.4, W - 2 * P, 2);
  const b1 = 24.3 + nm.size * 0.82, lh = nm.size * 1.12;
  const metaText = [s.group, o.teacher ? 'Ustoz: ' + o.teacher : null].filter(Boolean).join(' · ');
  const meta = metaText ? fit(metaText, golos(500), 2.5, 2.5, W - 2 * P, 1) : null;
  const metaY = b1 + (nm.lines.length - 1) * lh + 5.2;
  const q = M.qr(o.base + '#/kirish/' + s.id, 'M');
  const T = 29, qx = W - P - T, qy = 46.5, quiet = 3, cell = T / (q.size + 2 * quiet);
  const colW = qx - P - 3; let idMm = 10.4; while (idMm > 6 && textW(s.id, golos(800)(idMm)) + 4 * 0.9 > colW) idMm -= 0.2;
  // steps
  let y = 92.4; const tx = 12.8, tw = W - P - tx, sf = golos(500)(2.45);
  const steps = STEPS.map((t, i) => {
    const lines = wrap(t, sf, tw).slice(0, 2); const top = y;
    const out = `<circle cx="8.3" cy="${n2(top - 0.85)}" r="2.15" fill="url(#g${u})"/>${TXT(8.3, top, 2.3, GO(800, K().ink, 'text-anchor="middle"'), i + 1)}`
      + lines.map((l, k) => TXT(tx, top + k * 3.25, 2.45, GO(500, K().ink), esc(l))).join('');
    y += lines.length * 3.25 + 1.6; return out;
  }).join('');
  const noteY = Math.max(y + 1.6, 115.6);
  const scales = M.MARK_INNER('#E9C566', M.initials(o.brand));
  return `<g clip-path="url(#c${u})">
<rect x="${-B}" y="${-B}" width="${W + 2 * B}" height="${H + 2 * B}" fill="${K().bg}"/>
<rect x="${-B}" y="${-B}" width="${W + 2 * B}" height="${78 + B}" fill="url(#d${u})"/>
<g clip-path="url(#k${u})" fill="none" stroke="#E7B33A" stroke-width=".13" opacity=".3"><use href="#r${u}"/></g>
<circle cx="71" cy="25" r="5.2" fill="none" stroke="#E7B33A" stroke-width=".13" opacity=".35"/>
<use href="#w${u}" fill="none" stroke="url(#g${u})" stroke-width=".2"/>
<svg x="${P}" y="5.6" width="10.2" height="10.2" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#E9C566" stroke-width="5"/><circle cx="50" cy="50" r="37.5" fill="none" stroke="#E9C566" stroke-width="1.8"/>${scales}</svg>
${TXT(P + 12.6, 10.5, 3.9, GO(800, '#FFFFFF', 'letter-spacing="1.8"'), esc(o.brand))}
${TXT(P + 12.6, 14.5, 2.45, GO(500, K().mint), esc(M.subject() || 'O‘quv platforma'))}
${TXT(P, 22.4, 2.45, GO(600, '#E9C566', 'letter-spacing=".8"'), 'Shaxsiy kirish kartasi')}
${nm.lines.map((l, k) => TXT(P, b1 + k * lh, nm.size, 'font-family="Literata, Georgia, serif" font-weight="600" fill="#FFFFFF"', esc(l))).join('')}
${meta ? TXT(P, metaY, 2.5, GO(500, K().mint2), esc(meta.lines[0])) : ''}
${TXT(P, 53.6, 2.45, GO(600, '#E9C566'), 'ID raqamingiz')}
${TXT(P - 0.3, 66, idMm, GO(800, '#EBC768', 'letter-spacing="9"'), esc(s.id))}
${TXT(P, 72.2, 2.3, GO(500, K().mint2), 'Kirishda shu raqamni yozasiz')}
<rect x="${qx}" y="${qy}" width="${T}" height="${T}" rx="2.2" fill="#FFFFFF"/>
<rect x="${n2(qx - 0.9)}" y="${n2(qy - 0.9)}" width="${T + 1.8}" height="${T + 1.8}" rx="2.8" fill="none" stroke="url(#g${u})" stroke-width=".35"/>
<path fill="${K().forest}" d="${M.qrPath(q, qx + quiet * cell, qy + quiet * cell, cell)}"/>
${TXT(P, 86.2, 2.8, GO(700, K().forest), 'Qanday boshlash')}
${steps}
<g transform="translate(${P + 0.2} ${n2(noteY - 2.15)})" fill="none" stroke="${K().mute}" stroke-width=".32" stroke-linecap="round"><rect x=".2" y="1" width="2.4" height="1.9" rx=".35"/><path d="M.75 1V.55a.65.65 0 0 1 1.3 0V1"/></g>
${TXT(P + 4, noteY, 2.2, GO(500, K().mute2), esc(NOTE))}
<rect x="${-B}" y="121" width="${W + 2 * B}" height="${7 + B}" fill="${K().forest}"/>
<rect x="${-B}" y="121" width="${W + 2 * B}" height=".35" fill="url(#g${u})"/>
${TXT(W / 2, 125.75, 2.5, GO(600, '#FFFFFF', 'text-anchor="middle" letter-spacing=".5"'), esc(o.short))}
</g>`;
}

function marks(n) {
  const out = [], gap = C.B + 1.2, len = 4.5;
  for (let i = 0; i < n; i++) {
    const col = i % 2, row = i >> 1, x = C.X0 + col * (C.W + C.G), y = C.Y0 + row * (C.H + C.G);
    for (const xx of [x, x + C.W]) out.push(row === 0 ? [xx, y - gap - len, xx, y - gap] : [xx, y + C.H + gap, xx, y + C.H + gap + len]);
    for (const yy of [y, y + C.H]) out.push(col === 0 ? [x - gap - len, yy, x - gap, yy] : [x + C.W + gap, yy, x + C.W + gap + len, yy]);
  }
  return out.map(([a, b, c, d]) => `<line x1="${n2(a)}" y1="${n2(b)}" x2="${n2(c)}" y2="${n2(d)}"/>`).join('');
}
function sheetSVG(list, o, u, print) {
  const size = print ? 'width="210mm" height="297mm"' : 'width="100%"';
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size} viewBox="0 0 ${C.PW} ${C.PH}" role="img" aria-label="Kirish kartalari varag‘i">${defs(u)}<rect width="${C.PW}" height="${C.PH}" fill="#FFFFFF"/>
${list.map((s, i) => `<g transform="translate(${n2(C.X0 + (i % 2) * (C.W + C.G))} ${n2(C.Y0 + (i >> 1) * (C.H + C.G))})">${card(s, o, u)}</g>`).join('')}
<g stroke="#1A1A1A" stroke-width=".2">${marks(list.length)}</g></svg>`;
}
const cardSVG = (s, o, u) => `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${C.W} ${C.H}" role="img" aria-label="Kirish kartasi: ${esc(s.name)}">${defs(u)}${card(s, o, u)}</svg>`;

function options() {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  return { base, short: base.replace(/^https?:\/\//, '').replace(/\/$/, ''), brand: M.brandName(),
    teacher: (M.S.info && M.S.info.teacher) || (M.S.tme && M.S.tme.name) || '' };
}
const fontsReady = () => Promise.all(['600 20px Literata', '500 20px Golos', '600 20px Golos', '700 20px Golos', '800 20px Golos']
  .map((f) => (document.fonts && document.fonts.load ? document.fonts.load(f) : Promise.resolve()).catch(() => {})));

const unprint = () => { const s = document.getElementById('lcPage'); if (s) s.remove(); document.body.classList.remove('lc-print'); };
function print() {
  let st = document.getElementById('lcPage');
  if (!st) { st = document.createElement('style'); st.id = 'lcPage'; st.textContent = '@page { size: A4 portrait; margin: 0; }'; document.head.append(st); }
  document.body.classList.add('lc-print');
  const done = () => { window.removeEventListener('afterprint', done); unprint(); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
}

/* list: [{ id, name, group }] → preview window, then print */
M.printCards = async (list) => {
  list = (list || []).filter((s) => s && s.id);
  if (!list.length) return M.toast('Ro‘yxat bo‘sh', 'bad');
  await fontsReady();
  const o = options(), sheets = [], tag = Date.now().toString(36);
  for (let i = 0; i < list.length; i += 4) sheets.push(list.slice(i, i + 4));
  document.getElementById('print').innerHTML = sheets.map((c, k) => `<div class="lsheet">${sheetSVG(c, o, `${tag}s${k}`, true)}</div>`).join('');
  const one = h('div', { class: 'lcone' }); one.innerHTML = cardSVG(list[0], o, tag + 'c');
  const page = h('div', { class: 'lcpage' }); page.innerHTML = sheetSVG(sheets[0], o, tag + 'p', false);
  const go = h('button', { class: 'btn grow', id: 'lcPrint', onclick: print }, icon('doc', 's'), 'Chop etish');
  const m = M.modal({ title: 'Kirish kartalari', cls: 'lcmodal', onClose: unprint, body: [
    h('p', { class: 'muted', style: 'margin-top:0' }, list.length > 1 ? `${list.length} ta karta · ${sheets.length} ta A4 varaq, har birida 4 tadan.` : '1 ta karta · A4 varaqning chap yuqori burchagiga chiqadi.'),
    h('div', { class: 'lcprev' }, h('figure', null, one, h('figcaption', null, list.length > 1 ? `Namuna: ${list[0].name}` : list[0].name)),
      h('figure', null, page, h('figcaption', null, sheets.length > 1 ? `1-varaq (${sheets.length} tadan)` : 'A4 varaq'))),
    h('ul', { class: 'lctips' }, h('li', null, 'Qog‘oz: A4, yaltiroq (glossy) fotoqog‘oz.'), h('li', null, 'Chop etish oynasida masshtab 100% (Actual size) bo‘lsin.'),
      h('li', null, 'Kartalarni chetdagi ingichka chiziqlar bo‘ylab qirqing — ortiqcha qog‘ozda hech qanday yozuv yo‘q.'))],
    foot: [h('button', { class: 'btn ghost', onclick: () => m.close() }, 'Yopish'), go] });
};
M.cardParts = { C, card, sheetSVG, cardSVG, options };
})();
