/* Platform core (any subject): DOM helpers, icons, API, storage, queue, theme + colours, sounds, router, page frame.
   Plain JS, no build step. Everything lives on window.M so the page scripts can share it. */
(function () {
'use strict';
const M = (window.M = window.M || {});
const CFG = Object.assign({ api: '', key: '', schema: 'public', store: 'platform.' }, window.PLATFORM || {}, window.PLATFORM_TEST || {});
M.CFG = CFG;

/* ------------------------------------------------------------------ storage (one prefix) */
const P = CFG.store || 'platform.';
const LS = {
  get(k) { try { return localStorage.getItem(P + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(P + k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem(P + k); } catch (e) {} },
  json(k, d) { try { const v = localStorage.getItem(P + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  put(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} },
  keys(prefix) { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(P + prefix)) out.push(k.slice(P.length)); } } catch (e) {} return out; },
};
M.LS = LS;

/* ------------------------------------------------------------------ DOM */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'html') el.innerHTML = v;
    else if (['checked', 'disabled', 'selected', 'muted', 'autoplay', 'hidden'].includes(k)) el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) { if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return el;
}
const fill = (el, ...kids) => { el.replaceChildren(...kids.flat(9).filter((k) => k != null && k !== false).map((k) => (k instanceof Node ? k : document.createTextNode(String(k))))); return el; };
const svgEl = (markup) => { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; };
Object.assign(M, { h, fill, svgEl });

/* line icons (24px grid, stroke) */
const I = {
  back: '<path d="M15 5l-7 7 7 7"/>', map: '<path d="M9 4L3 6.5v13L9 17l6 3 6-2.5v-13L15 7z"/><path d="M9 4v13M15 7v13"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3 3 0 0 0 3.6 4M16 6h3.5a3 3 0 0 1-3.6 4M12 13v4M8.5 20h7M9.5 17h5"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>', sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7.5h8M8 11h6"/>',
  cards: '<rect x="3" y="6" width="13" height="15" rx="2.2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/>', pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5L7 21l5-2.8 5 2.8-1.5-7.5"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.5 2.6-5.6 4.2-8.8.4 2 1.6 3.2 2.8 3.8.4-2.6 1.6-4.6 3.3-6.3.3 3.6 4.7 6 4.7 11.3 0 3.5-2.6 6.2-8.5 6.2z"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>', phone: '<path d="M5 3.5h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.6 6.6l1.4-2.3 4.5 1.8V19a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z"/>',
  send: '<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>', pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/>',
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6a9 9 0 0 1 1.4-.1C18 5.9 21.5 12 21.5 12a17 17 0 0 1-3 3.6M6.5 7.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4-1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2"/><circle cx="12" cy="12" r="7.2"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 12h10"/>',
  doc: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>', play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11"/>', vib: '<rect x="8" y="3.5" width="8" height="17" rx="2"/><path d="M4.5 8v8M19.5 8v8M2 10v4M22 10v4"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>', layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', guest: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/><path d="M17.5 3.5l3 3M20.5 3.5l-3 3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', spark: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14.5 8.5l2 2"/>', minus: '<path d="M5 12h14"/>', textup: '<path d="M4 19l5-13 5 13M6 14h6M17 11V5M14 8h6"/>',
  textdn: '<path d="M4 19l5-13 5 13M6 14h6M14 8h6"/>', next: '<path d="M9 5l7 7-7 7"/>', upload: '<path d="M12 20V9M7 13.5l5-5 5 5M5 4h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  xbook: '<path d="M6.5 3.5H18a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  flask: '<path d="M9 3h6M10 3v6L4.6 18.2A1.9 1.9 0 0 0 6.3 21h11.4a1.9 1.9 0 0 0 1.7-2.8L14 9V3"/><path d="M7.5 14h9"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15z"/><path d="M5 19l7-7"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  atom: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
  speech: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>', scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10v1a2 2 0 0 0 2 2"/><path d="M7 4a2 2 0 0 0-2 2v11M9 9h5M9 12.5h5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>', code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>', mountain: '<path d="M3 20l6.5-11 4 6 2.5-3.5L21 20z"/>',
  mark: '<path d="M4 20h4.5l10-10a2.6 2.6 0 0 0-3.7-3.7l-10 10z"/><path d="M13.5 7.5l3 3M3 22h18"/>', scale: '<path d="M12 4v16M8 20h8M5 7h14M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>',
};
const icon = (n, cls) => svgEl(`<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`);
M.icon = icon; M.ICONS = I;
/* the mark: double ring + the brand's initials, so it follows whatever name the teacher sets */
M.initials = (name) => {
  const b = String(name || (M.S && M.S.info && M.S.info.brand) || 'Platforma').trim().replace(/[‘’ʻʼ'`]/g, '');
  const w = b.split(/[\s\-–—·.,]+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : b.slice(0, 2)).toUpperCase();
};
const INITIALS = (c, txt) => { const t = M.esc(txt || M.initials()); return `<text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-family="Golos, system-ui, -apple-system, Arial, sans-serif" font-weight="800" font-size="${t.length > 1 ? 33 : 44}" letter-spacing="-1" fill="${c}">${t}</text>`; };
M.markSVG = (c = 'currentColor', ring2 = null, txt = null) => `<svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="${c}" stroke-width="5"/><circle cx="50" cy="50" r="37.5" fill="none" stroke="${ring2 || c}" stroke-width="1.8"/>${INITIALS(c, txt)}</svg>`;
M.mark = (c, r2) => svgEl(M.markSVG(c, r2));
M.MARK_INNER = INITIALS;

/* ------------------------------------------------------------------ words + formats */
/* sections ("yo‘nalishlar") are named by the teacher in Settings; 0 is always the mock exams */
M.AREA = { 0: 'Mock imtihonlar' }; M.AREA_S = { 0: 'Mock' }; M.AREA_ICON = { 0: 'clock' }; M.AREA_IDS = [];
M.PAREA = { 1: '1-guruh savollar', 2: '2-guruh savollar', 3: '3-guruh savollar' };
M.SUBJECT_ICONS = ['book', 'calc', 'flask', 'atom', 'leaf', 'globe', 'scroll', 'speech', 'scale', 'chart', 'code', 'music', 'heart', 'mountain', 'layers', 'star'];
M.setAreas = (info) => {
  const list = info && Array.isArray(info.areas) && info.areas.length ? info.areas : [{ id: 1, name: '1-yo‘nalish', icon: 'book' }];
  for (const o of [M.AREA, M.AREA_S, M.AREA_ICON]) for (const k of Object.keys(o)) if (k !== '0') delete o[k];
  for (const a of list) { M.AREA[a.id] = a.name; M.AREA_S[a.id] = a.name; M.AREA_ICON[a.id] = M.ICONS[a.icon] ? a.icon : 'book'; }
  M.AREA_IDS.splice(0, M.AREA_IDS.length, ...list.map((a) => a.id));
  const pg = info && Array.isArray(info.pgroups) && info.pgroups.length === 3 ? info.pgroups : null;
  if (pg) { M.PAREA[1] = pg[0]; M.PAREA[2] = pg[1]; M.PAREA[3] = pg[2]; }
};
M.subject = () => (M.S && M.S.info && M.S.info.subject) || '';
M.brandName = () => (M.S && M.S.info && M.S.info.brand) || 'Platforma';
M.KIND = { lesson: ['book', 'Dars'], cards: ['cards', 'Kartochkalar'], exercise: ['pen', 'Mashq'], mock: ['clock', 'Mock imtihon'] };
M.AVATARS = { a1: '🦁', a2: '🐯', a3: '🦊', a4: '🐼', a5: '🐨', a6: '🐸', a7: '🐧', a8: '🐬', a9: '🦒', a10: '🐢', a11: '🐝', a12: '🦋',
  g1: '🦉', g2: '🦅', g3: '🐆', g4: '🐉', g5: '🦄' };
M.GIFTS = [[3, 5, 'g1'], [7, 10, 'g2'], [14, 15, 'g3'], [30, 20, 'g4'], [60, 30, 'g5']];
M.LEVELS = [[0, 'Yangi', '#B7C4BE'], [50, 'Izlanuvchi', '#3DB47F'], [150, 'Bilimdon', '#1C9C9A'], [350, 'Mohir', '#2D7BC4'], [700, 'Ekspert', '#7A57C9'], [1200, 'Oltin daraja', '#E0A82E']];
M.level = (xp) => { let i = 0; for (let k = 0; k < M.LEVELS.length; k++) if (xp >= M.LEVELS[k][0]) i = k; const next = M.LEVELS[i + 1]; return { i, name: M.LEVELS[i][1], color: M.LEVELS[i][2], from: M.LEVELS[i][0], to: next ? next[0] : null }; };
/* readable text on a coloured badge: white or dark ink, whichever contrasts more */
M.inkOn = (hex) => { const c = String(hex).replace('#', ''); const L = (i) => { let v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const l = 0.2126 * L(0) + 0.7152 * L(2) + 0.0722 * L(4), dark = 0.0158; return (1.05) / (l + 0.05) >= (l + 0.05) / (dark + 0.05) ? '#fff' : '#10261E'; };
M.ava = (code, xp, cls) => h('span', { class: 'ava' + (cls ? ' ' + cls : ''), style: `--fr:${M.level(xp || 0).color}`, 'aria-hidden': 'true' }, M.AVATARS[code] || M.AVATARS.a1);
const OY = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const pad = (n) => String(n).padStart(2, '0');
M.fmtDate = (d) => { if (!d) return ''; const x = new Date(d); if (isNaN(x)) { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd}-${OY[+m - 1]}, ${y}`; } return `${x.getDate()}-${OY[x.getMonth()]}, ${x.getFullYear()}`; };
M.fmtTime = (d) => { const x = new Date(d); return `${pad(x.getHours())}:${pad(x.getMinutes())}`; };
M.ago = (d) => {
  if (!d) return 'hech kirmagan';
  const x = new Date(d), now = new Date(), s = (now - x) / 1000;
  if (s < 90) return 'hozirgina'; if (s < 3600) return `${Math.round(s / 60)} daqiqa oldin`;
  const day = (a) => new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime(), dd = Math.round((day(now) - day(x)) / 864e5);
  if (dd === 0) return 'bugun ' + M.fmtTime(x); if (dd === 1) return 'kecha ' + M.fmtTime(x); if (dd < 7) return `${dd} kun oldin`;
  return M.fmtDate(x);
};
M.today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
M.mmss = (s) => { s = Math.max(0, Math.round(s)); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return (hh ? hh + ':' + pad(mm) : mm) + ':' + pad(ss); };
M.uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
/* answers are compared like the server does: lower case, no apostrophes/quotes, single spaces, no end marks */
M.norm = (t) => String(t || '').toLowerCase().replace(/[‘’ʻʼ`´'«»“”"]/g, '').replace(/\s+/g, ' ').replace(/^[ .,;:!?]+|[ .,;:!?]+$/g, '');
/* written answers: same rules as the database (sql/005): number words = digits, the unit may be left out or joined
   ("30yosh" = "30 yosh" = "30"), an explanation after the right number is fine, a different unit or number is not */
const NUM_U = { bir: 1, ikki: 2, uch: 3, tort: 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, toqqiz: 9 };
const NUM_D = { on: 10, yigirma: 20, ottiz: 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, toqson: 90 };
M.numify = (t) => {
  const o = []; let acc = null; const flush = () => { if (acc !== null) { o.push(String(acc)); acc = null; } };
  for (const w of String(t || '').replace(/([0-9])([a-z])/g, '$1 $2').replace(/([a-z])([0-9])/g, '$1 $2').trim().split(/\s+/)) {
    if (!w) continue;
    if (w in NUM_D) { flush(); acc = NUM_D[w]; }
    else if (w in NUM_U) { if (acc !== null && acc >= 10 && acc <= 90 && acc % 10 === 0) { acc += NUM_U[w]; flush(); } else { flush(); acc = NUM_U[w]; } }
    else if (w === 'yuz') { if (acc !== null && acc >= 1 && acc <= 9) acc *= 100; else { flush(); acc = 100; } }
    else { flush(); o.push(w); }
  }
  flush(); return o.join(' ');
};
M.ansOk = (given, acc) => {
  const g = M.numify(M.norm(given)), a = M.numify(M.norm(acc));
  if (!g) return false; if (g === a) return true;
  const lead = /^([0-9]+(?:[.,:][0-9]+)?)/, all = /[0-9]+(?:[.,:][0-9]+)?/g;
  const ng = (g.match(lead) || [])[1], na = (a.match(lead) || [])[1];
  if (!ng || !na || (g.match(all) || []).length !== 1 || (a.match(all) || []).length !== 1) return false;
  const val = (s) => Number(s.replace(/[,:]/g, '.'));
  if (val(ng) !== val(na)) return false;
  const ug = (g.match(/^[^ ]+ ([^ ]+)/) || [])[1], ua = (a.match(/^[^ ]+ ([^ ]+)/) || [])[1];
  return !ua || !ug || ug.startsWith(ua);
};
M.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ------------------------------------------------------------------ feedback: toast, modal, confirm */
let toastTimer = null;
M.toast = (text, kind) => {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast ' + (kind || ''), role: 'status' }, text);
  document.body.append(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), kind === 'bad' ? 4400 : 2700);
};
const openModals = [];
M.modal = ({ title, body, foot, full, onClose, cls, sheet }) => {
  let closed = false;
  const close = () => { if (closed) return; closed = true; back.remove(); const i = openModals.indexOf(api); if (i >= 0) openModals.splice(i, 1); document.body.style.overflow = openModals.length ? 'hidden' : ''; if (onClose) onClose(); };
  const mb = h('div', { class: 'mb' }, body);
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back && !full) close(); } },
    h('div', { class: 'modal' + (full ? ' full' : '') + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' },
      sheet ? h('div', { class: 'grab' }) : null,
      h('div', { class: 'mh' }, h('h2', null, title || ''), h('button', { class: 'xbtn', 'aria-label': 'Yopish', onclick: close }, '×')),
      mb, foot ? h('div', { class: 'mf' }, foot) : null));
  document.body.append(back); document.body.style.overflow = 'hidden';
  const api = { el: back, body: mb, close };
  openModals.push(api);
  return api;
};
M.closeModals = () => openModals.slice().forEach((m) => m.close());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openModals.length) openModals[openModals.length - 1].close(); });
M.confirm = (text, yes = 'Ha', danger = false, title = 'Tasdiqlang') => new Promise((res) => {
  let done = false;
  const m = M.modal({ title, body: h('p', { style: 'margin:4px 0 8px;font-size:16px' }, text),
    foot: [h('button', { class: 'btn ghost grow', onclick: () => { done = true; m.close(); res(false); } }, 'Bekor qilish'),
           h('button', { class: 'btn grow ' + (danger ? 'danger' : ''), onclick: () => { done = true; m.close(); res(true); } }, yes)],
    onClose: () => { if (!done) res(false); } });
});
M.busy = (btn, on, label) => {
  if (on) { btn.dataset.label = btn.textContent; btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin' }), label || ''); }
  else { btn.disabled = false; btn.textContent = label || btn.dataset.label || ''; }
};
M.pwField = (attrs) => {
  const inp = h('input', Object.assign({ class: 'inp', type: 'password', style: 'padding-right:52px' }, attrs));
  const tog = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Ko‘rsatish', style: 'position:absolute;right:4px;top:4px',
    onclick: () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; fill(tog, icon(show ? 'eyeoff' : 'eye')); inp.focus(); } }, icon('eye'));
  return { inp, el: h('div', { style: 'position:relative' }, inp, tog) };
};

/* ------------------------------------------------------------------ errors */
M.MSG = {
  auth: 'Sessiya tugagan. Qaytadan kiring.', net: 'Internet bilan bog‘lanib bo‘lmadi.',
  locked: 'Juda ko‘p urinish. 15 daqiqadan keyin qayta urinib ko‘ring.', bad_login: 'ID yoki parol noto‘g‘ri.',
  bad_code: 'Kod noto‘g‘ri.', claimed: 'Kabinet allaqachon sozlangan. Parol bilan kiring.', weak_password: 'Parol kamida 6 ta belgidan iborat bo‘lsin.',
  not_ready: 'Kabinet hali sozlanmagan.', bad_name: 'Ism-familiya 2–80 belgi, guruh nomi 40 belgigacha bo‘lsin.', bad_input: 'Ma’lumot noto‘g‘ri kiritildi.',
  bad_title: 'Nomi 2–80 belgi bo‘lsin.', bad_key: 'Javoblar kaliti 35 ta harfdan (A–D) iborat bo‘lsin.', bad_areas: 'Bo‘limlar 45 ta raqamdan (1–3) iborat bo‘lsin.',
  bad_open: 'Yozma javoblar ro‘yxati noto‘g‘ri.', not_found: 'Topilmadi (yashirilgan yoki o‘chirilgan bo‘lishi mumkin).', no_student: 'Bunday ID li o‘quvchi yo‘q.',
  pw_format: 'Parol 4–8 ta raqamdan iborat bo‘lsin.', pw_mismatch: 'Ikki marta yozilgan parol bir xil emas.', pw_easy: 'Bu parol juda oson (masalan 1111 yoki 1234). Boshqasini o‘ylang.',
  already_set: 'Bu ID uchun parol allaqachon yaratilgan. Parol bilan kiring.', set_password: 'Avval parol yarating.', guest_off: 'Mehmon sifatida kirish hozir yopiq.',
  guest_expired: 'Mehmon kirishining 3 kuni tugagan. Darsga yozilish uchun ustoz bilan bog‘laning.', phone_format: 'Telefon raqamini to‘liq yozing (9 ta raqam).',
  bad_id: 'ID 5 ta raqamdan iborat bo‘lsin (0 bilan boshlanmasin).', id_taken: 'Bu ID band. Boshqa ID yozing.', bad_steps: 'Qadamlar noto‘g‘ri tanlangan.',
  locked_step: 'Avval oldingi qadamni bajaring.', need_proof: 'Avval topshiriqni bajaring.', locked_avatar: 'Bu avatar hali ochilmagan.',
  bad_photo: 'Faqat JPG, PNG yoki WEBP rasm (600 KB gacha).', bad_tg: 'Telegram nomi 4–40 ta lotin harf, raqam yoki _ belgisidan iborat bo‘lsin.',
  bad_phone: 'Telefon raqami noto‘g‘ri.', id_space: 'Bo‘sh ID qolmadi.',
  bad_area: 'Bunday yo‘nalish yo‘q. Avval Sozlamalarda yo‘nalish qo‘shing.', bad_areas_list: 'Yo‘nalishlar ro‘yxati noto‘g‘ri (1–12 ta, har birining nomi bo‘lsin).',
  area_in_use: 'Bu yo‘nalishda materiallar yoki xaritalar bor — uni o‘chirib bo‘lmaydi. Nomini o‘zgartirish mumkin.',
  in_use: 'Bu material e’lon qilingan xaritada ishlatilmoqda. Avval xaritani o‘chiring.',
};
M.msgOf = (e) => { const c = String((e && (e.code || e.message || e)) || ''); if (c.startsWith('bad_content: ')) return 'Materialda xato: ' + c.slice(13); return M.MSG[c] || (e && e.message) || 'Xatolik yuz berdi.'; };

/* ------------------------------------------------------------------ API */
M.onAuthLost = () => {};
M.rpc = async (fn, args = {}) => {
  let r;
  try {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => ac.abort(), 25000) : 0;   // a hung request counts as no connection
    try {
      r = await fetch(`${CFG.api}/rest/v1/rpc/${fn}`, { method: 'POST', signal: ac ? ac.signal : undefined,
        headers: Object.assign({ apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' },
          CFG.schema && CFG.schema !== 'public' ? { 'Content-Profile': CFG.schema, 'Accept-Profile': CFG.schema } : {}), body: JSON.stringify(args) });
    } finally { clearTimeout(timer); }
  } catch (e) { const er = new Error('net'); er.code = 'net'; er.net = true; throw er; }
  const t = await r.text();
  let j = null; if (t) { try { j = JSON.parse(t); } catch (e) { j = null; } }
  if (!r.ok) {
    const m = (j && j.message) || ('HTTP ' + r.status); const er = new Error(m); er.code = m; er.status = r.status;
    if (m === 'auth') M.onAuthLost(fn);
    throw er;
  }
  return j;
};
M.S = { info: null, me: null, home: null, tme: null };
M.tTok = () => LS.get('t'); M.sTok = () => LS.get('s');

/* results queue: stored until the server confirms (attempts, mock papers, scanned sheets) */
M.Q = {
  all() { return LS.json('queue', []); }, put(l) { LS.put('queue', l); },
  add(fn, args, key) { const l = M.Q.all().filter((x) => !(key && x.key === key)); l.push({ fn, args, key: key || null, at: Date.now() }); M.Q.put(l); },
  async flush() {
    const l = M.Q.all(); if (!l.length) return 0; let sent = 0; const keep = [];
    for (const it of l) {
      const tok = it.fn.startsWith('t_') ? M.tTok() : M.sTok();
      if (!tok) { keep.push(it); continue; }
      try { await M.rpc(it.fn, Object.assign({}, it.args, { p_token: tok })); sent++; }
      catch (e) { if (e.net) keep.push(it); }          // a refused item never gets better: drop it
    }
    M.Q.put(keep); return sent;
  },
  /* try now; keep in the queue if offline */
  async send(fn, args, key) {
    try { const tok = fn.startsWith('t_') ? M.tTok() : M.sTok(); return { ok: true, r: await M.rpc(fn, Object.assign({}, args, { p_token: tok })) }; }
    catch (e) { if (e.net) { M.Q.add(fn, args, key); return { ok: false, queued: true }; } throw e; }
  },
};
window.addEventListener('online', async () => { const n = await M.Q.flush(); if (n) M.toast(`${n} ta saqlanmagan natija yuborildi`, 'ok'); });

/* ------------------------------------------------------------------ theme (follows the phone on first visit) */
M.theme = () => LS.get('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
/* one hue → the whole palette (light + dark). Button colours are nudged until text on them stays readable. */
const hsl2rgb = (H, S, L) => { S /= 100; L /= 100; const k = (n) => (n + H / 30) % 12, a = S * Math.min(L, 1 - L), f = (n) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255)); };
const lum = (rgb) => { const c = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const fitL = (H, S, L, step, ok) => { for (let i = 0; i < 40 && !ok(lum(hsl2rgb(H, S, L))); i++) L += step; return Math.max(4, Math.min(96, L)); };
M.HUES = [['Binafsha', 262], ['Zumrad', 158], ['Moviy', 211], ['Firuza', 186], ['Qirmizi', 349], ['Yoqut', 8], ['Indigo', 232], ['Zaytun', 88]];
M.hue = () => { const i = M.S && M.S.info; const v = i && i.hue != null ? +i.hue : +(LS.get('hue') || 262); return isNaN(v) ? 262 : ((v % 360) + 360) % 360; };
M.paletteOf = (hue, dark) => {
  const H = ((+hue % 360) + 360) % 360, c = (S, L) => hex(hsl2rgb(H, S, L));
  if (!dark) {
    const bL = fitL(H, 62, 41, -1.5, (l) => 1.05 / (l + 0.05) >= 4.6);     // white text on the button
    return { '--bg': c(30, 95.5), '--bg2': c(24, 92), '--ink': c(32, 11), '--ink2': c(14, 29), '--mute': c(9, 39), '--line': c(20, 88), '--line2': c(17, 81),
      '--brand': c(62, bL), '--brand-d': c(64, bL - 8), '--brand-t': c(55, 93.5), '--brand-tt': c(50, 87), '--forest': c(42, 12), '--forest2': c(38, 19),
      '--on-dark': c(30, 94), '--on-dark2': c(22, 75), '--on-dark3': c(22, 80) };
  }
  const bL = fitL(H, 62, 64, 1.5, (l) => (l + 0.05) / 0.0569 >= 7);          // dark text on the button
  return { '--bg': c(26, 6.5), '--bg2': c(22, 8.5), '--card': c(20, 10.5), '--ink': c(22, 92), '--ink2': c(14, 77), '--mute': c(10, 61), '--line': c(16, 18), '--line2': c(15, 25),
    '--brand': c(62, bL), '--brand-d': c(52, bL - 7), '--brand-t': c(34, 18), '--brand-tt': c(32, 23), '--forest': c(30, 5), '--forest2': c(28, 10.5),
    '--on-dark': c(30, 94), '--on-dark2': c(22, 75), '--on-dark3': c(22, 80) };
};
M.brandHex = () => M.paletteOf(M.hue(), false)['--brand'];
M.hsl = (S, L, H) => hex(hsl2rgb(H == null ? M.hue() : H, S, L));
M.applyTheme = () => {
  const dark = M.theme() === 'dark', pal = M.paletteOf(M.hue(), dark), st = document.documentElement.style;
  document.documentElement.dataset.theme = M.theme();
  st.removeProperty('--card');
  for (const [k, v] of Object.entries(pal)) st.setProperty(k, v);
  LS.set('hue', String(M.hue())); LS.put('pal', pal);
  const mc = document.querySelector('meta[name=theme-color]'); if (mc) mc.content = pal['--bg'];
};
M.toggleTheme = () => { LS.set('theme', M.theme() === 'dark' ? 'light' : 'dark'); M.applyTheme(); M.snd('toggle'); M.route(true); };
M.themeBtn = () => h('button', { class: 'iconbtn', 'aria-label': M.theme() === 'dark' ? 'Yorug‘ rejim' : 'Tungi rejim', title: 'Rejim', onclick: M.toggleTheme }, icon(M.theme() === 'dark' ? 'sun' : 'moon'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!LS.get('theme')) { M.applyTheme(); } });
M.applyTheme();

/* ------------------------------------------------------------------ sounds (WebAudio, 10 short cues) + vibration */
const SND = {
  tap: [[660, .05, 'sine', .07]], ok: [[660, .09, 'sine', .12], [990, .15, 'sine', .12, .08]], no: [[230, .16, 'triangle', .12], [170, .22, 'triangle', .1, .12]],
  done: [[523, .1, 'sine', .11], [659, .1, 'sine', .11, .1], [784, .2, 'sine', .12, .2]], xp: [[1046, .06, 'square', .04], [1318, .14, 'square', .045, .06]],
  open: [[440, .07, 'sine', .06], [660, .08, 'sine', .06, .05]], lock: [[140, .14, 'sawtooth', .05], [110, .14, 'sawtooth', .05, .09]],
  cert: [[523, .12, 'triangle', .11], [659, .12, 'triangle', .11, .12], [784, .12, 'triangle', .11, .24], [1046, .45, 'triangle', .12, .36]],
  streak: [[880, .08, 'sine', .09], [1175, .08, 'sine', .09, .07], [1568, .18, 'sine', .1, .14]], toggle: [[520, .035, 'square', .03]],
};
let actx = null;
M.sndOn = () => LS.get('snd') !== '0'; M.vibOn = () => LS.get('vib') !== '0';
M.snd = (name) => {
  if (!M.sndOn() || !SND[name]) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t0 = actx.currentTime + .01;
    for (const [f, d, type, g, dl] of SND[name]) {
      const o = actx.createOscillator(), gn = actx.createGain(), t = t0 + (dl || 0);
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g || .1, t + .012); gn.gain.exponentialRampToValueAtTime(.0008, t + d);
      o.connect(gn).connect(actx.destination); o.start(t); o.stop(t + d + .02);
    }
  } catch (e) {}
};
M.vib = (p) => { if (M.vibOn() && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
M.reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
M.confetti = () => {
  if (M.reduced()) return;
  const c = h('canvas', { class: 'confetti' }), x = c.getContext('2d'), W = c.width = innerWidth * (devicePixelRatio || 1), H = c.height = innerHeight * (devicePixelRatio || 1);
  document.body.append(c);
  const cols = [M.brandHex(), M.paletteOf(M.hue(), true)['--brand'], '#E7B33A', '#F06A6A', '#2D7BC4', '#7A57C9'], ps = [];
  for (let i = 0; i < 150; i++) ps.push({ x: W / 2 + (Math.random() - .5) * W * .2, y: H * .45, vx: (Math.random() - .5) * W * .022, vy: -Math.random() * H * .02 - H * .006, s: 6 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length] });
  let t = 0;
  const step = () => {
    t++; x.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += H * .00055; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.globalAlpha = Math.max(0, 1 - t / 110); x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    if (t < 110) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
};
M.xpFly = (n) => { const el = h('div', { class: 'xpfly' }, `+${n} XP`); document.body.append(el); setTimeout(() => el.remove(), 1500); };
M.celebrate = (gain, big) => { if (gain > 0) { M.xpFly(gain); M.snd(big ? 'cert' : 'done'); setTimeout(() => M.snd('xp'), 260); M.vib(big ? [40, 60, 40, 60, 90] : [30, 40, 50]); M.confetti(); } };

/* ------------------------------------------------------------------ page frame */
const app = () => document.getElementById('app');
M.page = ({ title, sub, back, tabs, cls, actions } = {}) => {
  const root = app(); root.replaceChildren();
  const top = h('header', { class: 'top' },
    back ? h('button', { class: 'iconbtn', 'aria-label': 'Orqaga', onclick: () => { M.snd('tap'); if (typeof back === 'function') back(); else location.hash = back; } }, icon('back'))
         : h('a', { class: 'logo', href: '#/', 'aria-label': 'Bosh sahifa', style: 'padding-left:4px' }, M.mark()),
    h('div', { class: 'ttl' }, title || '', sub ? h('small', null, sub) : null),
    actions || null, M.themeBtn());
  const main = h('main', { class: (cls || '') + (tabs === 'student' ? ' withtabs' : '') + ' fade', id: 'main' });
  root.append(top);
  if (tabs === 'teacher') root.append(M.teacherNav());
  root.append(main);
  if (tabs === 'student') root.append(M.studentTabs());
  return main;
};
M.studentTabs = () => {
  const cur = location.hash.replace(/^#\/?/, '');
  const t = (path, ic, label, on) => h('a', { href: '#/' + path, class: on ? 'on' : '', onclick: () => M.snd('tap') }, icon(ic), label);
  return h('nav', { class: 'tabbar', 'aria-label': 'Bo‘limlar' },
    t('s', 'map', 'Topshiriqlar', cur === 's' || cur.startsWith('s/map')), t('s/tahlil', 'chart', 'Tahlil', cur.startsWith('s/tahlil') || cur.startsWith('s/xatolar')),
    t('s/reyting', 'trophy', 'Reyting', cur === 's/reyting'), t('s/profil', 'user', 'Profil', cur.startsWith('s/profil')));
};
/* press feedback on phones: iOS Safari shows :active only when the page listens to touches */
document.addEventListener('touchstart', () => {}, { passive: true });
M.teacherNav = () => {
  const cur = location.hash.replace(/^#\/?/, '');
  const T = [['t', 'grid', 'Umumiy'], ['t/oquvchilar', 'users', 'O‘quvchilar'], ['t/topshiriqlar', 'layers', 'Topshiriqlar'], ['t/reyting', 'trophy', 'Reyting'],
    ['t/faollik', 'activity', 'Faollik'], ['t/mehmonlar', 'guest', 'Mehmonlar'], ['t/qogoz', 'scan', 'Qog‘oz test'], ['t/sozlamalar', 'gear', 'Sozlamalar']];
  const on = (p) => (p === 't' ? cur === 't' : cur === p || cur.startsWith(p + '/') || (p === 't/oquvchilar' && cur.startsWith('t/oquvchi/')) || (p === 't/topshiriqlar' && cur.startsWith('t/material/')) || (p === 't/qogoz' && /^t\/(skaner|natijalar|testlar)/.test(cur)));
  const nav = h('nav', { class: 'tnav', 'aria-label': 'Kabinet bo‘limlari' }, T.map(([p, ic, l]) => h('a', { href: '#/' + p, class: on(p) ? 'on' : '' }, icon(ic), l)));
  setTimeout(() => { const a = nav.querySelector('.on'); if (a && a.scrollIntoView) a.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 0);
  return nav;
};
M.loading = (main) => fill(main, h('div', { class: 'card center', style: 'padding:40px' }, h('span', { class: 'spin dark' })));
M.offline = () => {
  const main = M.page({ title: 'Internet yo‘q', back: '#/' });
  main.append(h('div', { class: 'card center', style: 'padding:30px 18px' }, h('h2', null, 'Internet yo‘q'), h('p', { class: 'muted' }, 'Sahifani ochish uchun internet kerak. Ulanib, qayta urinib ko‘ring.'),
    h('button', { class: 'btn', onclick: () => M.route() }, icon('refresh'), 'Qayta urinish')));
};

/* ------------------------------------------------------------------ router */
const ROUTES = [];
M.on = (re, fn, guard) => ROUTES.push({ re, fn, guard });
let seq = 0, lastPath = null;
M.route = async (same) => {
  const my = ++seq;
  if (M.stopAll) M.stopAll();
  M.closeModals();
  const path = location.hash.replace(/^#\/?/, '').replace(/\?.*$/, '');
  const r = ROUTES.find((x) => x.re.test(path)) || ROUTES[0];
  const args = path.match(r.re) || [];
  if (!M.S.info) {
    try { M.S.info = await M.rpc('app_info'); } catch (e) { M.S.info = { brand: 'Platforma', ready: true, counts: {}, materials: [], areas: null }; }
    M.setAreas(M.S.info); M.applyTheme();
  }
  if (r.guard === 'teacher') {
    if (!M.tTok()) { location.hash = '#/ustoz'; return; }
    if (!M.S.tme) {
      try { M.S.tme = await M.rpc('whoami', { p_token: M.tTok() }); } catch (e) { if (e.net) return M.offline(); M.S.tme = null; }
      if (!M.S.tme || M.S.tme.role !== 'teacher') { LS.del('t'); M.S.tme = null; location.hash = '#/ustoz'; return; }
    }
  }
  if (r.guard === 'student') {
    if (!M.sTok()) { location.hash = '#/kirish'; return; }
    if (!M.S.me) {
      try { M.S.me = await M.rpc('whoami', { p_token: M.sTok() }); } catch (e) { if (e.net) { M.S.me = LS.json('me', null); if (!M.S.me) return M.offline(); } else M.S.me = null; }
      if (!M.S.me || M.S.me.role !== 'student') { LS.del('s'); M.S.me = null; location.hash = '#/kirish'; return; }
      LS.put('me', M.S.me);
      M.Q.flush();
    }
  }
  if (my !== seq) return;
  if (!same || path !== lastPath) window.scrollTo(0, 0);
  lastPath = path;
  try { await r.fn(...args.slice(1)); }
  catch (e) {
    if (e.code === 'auth') return; console.error(e); if (my !== seq) return;
    if (e.net) return M.offline();
    M.toast(M.msgOf(e), 'bad');
    /* never leave a page spinning: offer a retry where the loader was */
    const main = document.getElementById('main');
    if (main && main.querySelector('.spin.dark')) fill(main, h('div', { class: 'card center', style: 'padding:30px 18px' }, h('h2', null, 'Sahifa ochilmadi'),
      h('p', { class: 'muted' }, M.msgOf(e)), h('button', { class: 'btn', onclick: () => M.route(true) }, icon('refresh'), 'Qayta urinish')));
  }
};
M.onAuthLost = (fn) => {
  const teacher = String(fn || '').startsWith('t_') || location.hash.startsWith('#/t');
  if (teacher) { LS.del('t'); M.S.tme = null; } else { LS.del('s'); LS.del('me'); M.S.me = null; M.S.home = null; }
  M.toast(M.MSG.auth, 'bad'); location.hash = teacher ? '#/ustoz' : '#/kirish';
};
window.addEventListener('hashchange', () => M.route());
M.start = () => { M.route(); setTimeout(() => M.Q.flush(), 1500); };
})();
