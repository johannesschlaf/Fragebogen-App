// Hilfsfunktionen: DOM-Erzeugung, Icons, Dialoge, Langes Drücken, Formatierung, Dateiausgabe

const BOOL_PROPS = new Set(['checked', 'disabled', 'selected', 'hidden']);

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  let value;
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k === 'value') value = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (BOOL_PROPS.has(k)) el[k] = true;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  addChildren(el, children);
  if (value !== undefined) el.value = value;
  return el;
}

function addChildren(el, children) {
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) addChildren(el, c);
    else el.append(c instanceof Node ? c : String(c));
  }
}

/* ---------- Icons ---------- */

const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  chevron: '<path d="M9 18l6-6-6-6"/>',
  dots: '<circle cx="12" cy="5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.7" fill="currentColor" stroke="none"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="3"/>',
  filePlus: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  install: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3"/>',
  // Status-Symbole
  okFill: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M8 12.3l2.7 2.7L16 9.6" stroke="#fff" stroke-width="2.2"/>',
  empty: '<circle cx="12" cy="12" r="8"/>',
  half: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  playFill: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M10 8.5l5 3.5-5 3.5z" fill="#fff" stroke="none"/>',
  toggle: '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="2.5" fill="currentColor"/>',
  // Bausteintypen
  heading: '<path d="M6 4v16M18 4v16M6 12h12"/>',
  text: '<path d="M4 6h16M4 10h16M4 14h10M4 18h12"/>',
  input: '<rect x="3" y="8" width="18" height="8" rx="2"/><path d="M7 12h4"/>',
  textarea: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>',
  scale: '<circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="20" cy="12" r="2"/><path d="M6 12h4M14 12h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
  select: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M14 11l2 2 2-2"/>',
  radio: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  checkbox: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>',
};

function svgEl(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export function icon(name, size = 20) {
  return svgEl(`<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);
}

export function smiley(happy, size = 36) {
  const mouth = happy ? 'M7.8 14.2c1.1 1.8 2.5 2.7 4.2 2.7s3.1-.9 4.2-2.7' : 'M7.8 17.2c1.1-1.8 2.5-2.7 4.2-2.7s3.1.9 4.2 2.7';
  return svgEl(`<svg class="smiley" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-label="${happy ? 'lächelnder Smiley' : 'trauriger Smiley'}"><circle cx="12" cy="12" r="10"/><circle cx="8.8" cy="9.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.2" cy="9.6" r="1.15" fill="currentColor" stroke="none"/><path d="${mouth}"/></svg>`);
}

/* ---------- Kopfleiste ---------- */

export function topbar({ back, title, right }) {
  return h('header', { class: 'topbar' },
    back ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Zurück', onClick: back }, icon('back', 22)) : null,
    h('h1', null, title),
    right || null);
}

/* ---------- Toast ---------- */

let toastEl = null;
let toastTimer = null;
export function toast(msg, ms = 2800) {
  if (!toastEl) {
    toastEl = h('div', { class: 'toast', role: 'status' });
    document.body.append(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

/* ---------- Dialoge ---------- */

export function openModal(build, { dismissable = true, className = '' } = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const card = h('div', { class: 'modal ' + className, role: 'dialog', 'aria-modal': 'true' });
  backdrop.append(card);
  let open = true;
  const close = () => { if (open) { open = false; backdrop.remove(); } };
  if (dismissable) backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
  build(card, close);
  document.body.append(backdrop);
  return close;
}

export function confirmDialog({ title, text, ok = 'OK', cancel = 'Abbrechen', danger = false }) {
  return new Promise(resolve => {
    openModal((card, close) => {
      card.append(
        title ? h('h3', null, title) : null,
        text ? h('p', null, text) : null,
        h('div', { class: 'modal-actions' },
          cancel ? h('button', { class: 'btn', type: 'button', onClick: () => { close(); resolve(false); } }, cancel) : null,
          h('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), type: 'button', onClick: () => { close(); resolve(true); } }, ok)));
    }, { dismissable: false });
  });
}

export function alertDialog(title, text) {
  return confirmDialog({ title, text, cancel: null });
}

// Fragt einen Text ab. validate(wert) gibt eine Fehlermeldung zurück oder null.
// Ergebnis: der eingegebene (getrimmte) Text oder null bei Abbruch.
export function promptDialog({ title, text, label, value = '', placeholder = '', ok = 'OK', validate = () => null }) {
  return new Promise(resolve => {
    openModal((card, close) => {
      const input = h('input', { class: 'inp', type: 'text', value, placeholder, autocomplete: 'off', enterkeyhint: 'done' });
      const err = h('small', { class: 'hint err', hidden: true });
      const submit = () => {
        const v = input.value.trim();
        const msg = v ? validate(v) : 'Bitte einen Namen eingeben.';
        if (msg) { err.textContent = msg; err.hidden = false; input.classList.add('bad'); input.focus(); return; }
        close();
        resolve(v);
      };
      input.addEventListener('input', () => { err.hidden = true; input.classList.remove('bad'); });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      card.append(
        h('h3', null, title),
        text ? h('p', null, text) : null,
        h('label', { class: 'field' }, label ? h('span', { class: 'field-label' }, label) : null, input, err),
        h('div', { class: 'modal-actions' },
          h('button', { class: 'btn', type: 'button', onClick: () => { close(); resolve(null); } }, 'Abbrechen'),
          h('button', { class: 'btn btn-primary', type: 'button', onClick: submit }, ok)));
      setTimeout(() => { input.focus(); input.select(); }, 50);
    }, { dismissable: false });
  });
}

/* ---------- Langes Drücken ---------- */

// Ruft onLong auf, sobald das Element `ms` Millisekunden ununterbrochen gedrückt wurde.
// Der Klick, der beim Loslassen folgt, wird verschluckt.
export function onLongPress(el, ms, onLong) {
  let timer = null;
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clear();
    timer = setTimeout(() => { timer = null; swallowNextClick(); onLong(); }, ms);
  });
  el.addEventListener('pointerup', clear);
  el.addEventListener('pointercancel', clear);
  el.addEventListener('pointerleave', clear);
  el.addEventListener('contextmenu', e => e.preventDefault());
}

// Verhindert, dass der Klick beim Loslassen nach dem langen Drücken etwas auslöst
// (z. B. eine Schaltfläche, die inzwischen unter dem Finger erschienen ist).
function swallowNextClick() {
  const onClick = e => { e.stopPropagation(); e.preventDefault(); cleanup(); };
  const onDown = () => cleanup();
  const onUp = () => setTimeout(cleanup, 350);
  function cleanup() {
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('pointerup', onUp, true);
  }
  window.addEventListener('click', onClick, true);
  window.addEventListener('pointerup', onUp, true);
  setTimeout(() => window.addEventListener('pointerdown', onDown, true), 0);
}

/* ---------- Kontextmenü ---------- */

export function popMenu(anchor, items) {
  const layer = h('div', { class: 'menu-layer' });
  const menu = h('div', { class: 'menu', role: 'menu' });
  const close = () => layer.remove();
  layer.addEventListener('click', e => { if (e.target === layer) close(); });
  for (const it of items) {
    if (it === '-') { menu.append(h('hr')); continue; }
    menu.append(h('button', {
      class: 'menu-item' + (it.danger ? ' danger' : ''), type: 'button', role: 'menuitem', disabled: it.disabled,
      onClick: () => { close(); it.action(); },
    }, it.icon ? icon(it.icon, 18) : null, h('span', { class: 'menu-text' }, it.label, it.hint ? h('small', null, it.hint) : null)));
  }
  layer.append(menu);
  document.body.append(layer);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  let top = r.bottom + 4;
  if (top + mh > innerHeight - 8) top = Math.max(8, r.top - mh - 4);
  const left = Math.max(8, Math.min(r.right - mw, innerWidth - mw - 8));
  menu.style.top = top + 'px';
  menu.style.left = left + 'px';
  return close;
}

/* ---------- Formatierung ---------- */

export const pad2 = n => String(n).padStart(2, '0');
export function fmtDate(ts) { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
export function fmtTime(ts) { const d = new Date(ts); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; }
export function fmtDateTime(ts) { return `${fmtDate(ts)} ${fmtTime(ts)}`; }
export function fmtDE(ts) { const d = new Date(ts); return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`; }
export function fmtDEtime(ts) { const d = new Date(ts); return `${fmtDE(ts)}, ${pad2(d.getHours())}:${pad2(d.getMinutes())} Uhr`; }
export function fmtInterval(sec) {
  if (!sec) return '–';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m && s ? `${m} min ${s} s` : m ? `${m} min` : `${s} s`;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
export const clone = o => JSON.parse(JSON.stringify(o));
export const last = a => a[a.length - 1];

/* ---------- Geräte & Dateien ---------- */

export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;

export function canShareFiles(files) {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files })); } catch { return false; }
}

export function downloadFiles(files) {
  const one = f => {
    const url = URL.createObjectURL(f);
    const a = h('a', { href: url, download: f.name, style: 'display:none' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  files.forEach((f, i) => (i === 0 ? one(f) : setTimeout(() => one(f), i * 500)));
}
