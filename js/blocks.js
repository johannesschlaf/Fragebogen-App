// Bausteine der Fragebögen: Definitionen und Darstellung für Probanden

import { h, smiley, uid, pad2 } from './util.js';

export const TYPES = {
  section: { label: 'Abschnittsüberschrift', icon: 'heading', question: false },
  text: { label: 'Text', icon: 'text', question: false },
  short: { label: 'Freitext ohne Umbruch', icon: 'input', question: true },
  long: { label: 'Freitext mit Umbruch', icon: 'textarea', question: true },
  likert: { label: 'Likert-Skala', icon: 'scale', question: true },
  date: { label: 'Datumsabfrage', icon: 'calendar', question: true },
  number: { label: 'Zahlenabfrage', icon: 'hash', question: true },
  dropdown: { label: 'Einfach-Auswahl aus Liste', icon: 'select', question: true },
  single: { label: 'Single Choice', icon: 'radio', question: true },
  multi: { label: 'Multiple Choice', icon: 'checkbox', question: true },
};

export const isQuestion = b => !!(TYPES[b.type] && TYPES[b.type].question);
export const hasOptions = b => b.type === 'dropdown' || b.type === 'single' || b.type === 'multi';

export function sanitizeVar(s) {
  return String(s)
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9_]/g, '_');
}

export function nextVarName(q) {
  const used = new Set(q.blocks.map(b => b.var));
  let i = 1;
  while (used.has('F' + pad2(i))) i++;
  return 'F' + pad2(i);
}

export function uniqueVar(q, base, self = null) {
  const used = new Set(q.blocks.filter(b => b !== self).map(b => b.var));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

export function newBlock(type, q) {
  const b = { id: uid(), type };
  if (type === 'section') b.title = '';
  else if (type === 'text') b.text = '';
  else {
    b.label = '';
    b.var = nextVarName(q);
    b.required = false;
    if (type === 'likert') Object.assign(b, { points: 5, minLabel: '', maxLabel: '', smiley: false });
    if (type === 'number') b.integer = false;
    if (hasOptions(b)) b.options = [];
  }
  return b;
}

export function isAnswered(b, v) {
  if (b.type === 'multi') return Array.isArray(v) && v.length > 0;
  if (typeof v === 'string') return v.trim() !== '';
  return v !== undefined && v !== null;
}

/* ---------- Darstellung für Probanden ---------- */

// set(id, value) speichert eine Antwort; value === undefined löscht sie.
export function renderBlock(b, answers = {}, set = () => {}) {
  if (b.type === 'section') return h('h2', { class: 'q-section' }, b.title || '');
  if (b.type === 'text') return h('div', { class: 'q-text' }, b.text || '');

  const item = h('div', { class: 'q-item', 'data-id': b.id });
  item.append(h('div', { class: 'q-label' }, b.label || '', b.required ? h('span', { class: 'req', 'aria-label': 'Pflichtfrage' }, ' *') : null));
  const val = answers[b.id];
  const upd = v => { set(b.id, v); item.classList.remove('invalid'); };

  switch (b.type) {
    case 'short':
      item.append(h('input', { class: 'inp', type: 'text', value: val ?? '', autocomplete: 'off', enterkeyhint: 'done', onInput: e => upd(e.target.value) }));
      break;
    case 'long':
      item.append(h('textarea', { class: 'inp', rows: 4, value: val ?? '', onInput: e => upd(e.target.value) }));
      break;
    case 'date': {
      const inp = h('input', { class: 'inp inp-date', type: 'date', value: val ?? '' });
      const onDate = () => upd(inp.value || undefined);
      inp.addEventListener('input', onDate);
      inp.addEventListener('change', onDate);
      item.append(inp);
      break;
    }
    case 'number':
      item.append(numberInput(b, val, upd));
      break;
    case 'likert':
      item.append(likert(b, val, upd));
      break;
    case 'dropdown': {
      const sel = h('select', { class: 'inp' },
        h('option', { value: '' }, 'Bitte auswählen …'),
        (b.options || []).map((o, i) => h('option', { value: String(i + 1) }, o)));
      sel.value = val ? String(val) : '';
      sel.addEventListener('change', () => upd(sel.value ? Number(sel.value) : undefined));
      item.append(sel);
      break;
    }
    case 'single':
    case 'multi':
      item.append(choiceList(b, val, upd));
      break;
  }
  return item;
}

function numberInput(b, val, upd) {
  const re = b.integer ? /^-?\d*$/ : /^-?\d*([.,]\d*)?$/;
  let lastOk = val != null ? String(val).replace('.', ',') : '';
  const inp = h('input', { class: 'inp inp-num', type: 'text', inputmode: b.integer ? 'numeric' : 'decimal', autocomplete: 'off', enterkeyhint: 'done', value: lastOk });
  inp.addEventListener('input', () => {
    const v = inp.value.trim();
    if (!re.test(v)) {
      inp.value = lastOk;
      inp.classList.remove('shake');
      void inp.offsetWidth;
      inp.classList.add('shake');
      return;
    }
    lastOk = v;
    const n = parseFloat(v.replace(',', '.'));
    upd(v === '' || Number.isNaN(n) ? undefined : n);
  });
  return inp;
}

function likert(b, val, upd) {
  const n = Math.max(2, Math.min(11, Number(b.points) || 5));
  const row = h('div', { class: 'likert-row', role: 'radiogroup' });
  const btns = [];
  for (let i = 1; i <= n; i++) {
    const bt = h('button', { type: 'button', class: 'lk' + (val === i ? ' sel' : ''), role: 'radio', 'aria-checked': String(val === i) }, String(i));
    bt.addEventListener('click', () => {
      btns.forEach((x, j) => { x.classList.toggle('sel', j + 1 === i); x.setAttribute('aria-checked', String(j + 1 === i)); });
      upd(i);
    });
    btns.push(bt);
    row.append(bt);
  }
  let ends = null;
  if (b.smiley) ends = h('div', { class: 'likert-ends smiley' }, h('span', { class: 'end-min' }, smiley(false)), h('span', { class: 'end-max' }, smiley(true)));
  else if (b.minLabel || b.maxLabel) ends = h('div', { class: 'likert-ends' }, h('span', { class: 'end-min' }, b.minLabel || ''), h('span', { class: 'end-max' }, b.maxLabel || ''));
  return h('div', { class: 'likert' }, row, ends);
}

let nameSeq = 0;
function choiceList(b, val, upd) {
  const multi = b.type === 'multi';
  let cur = multi ? [...(Array.isArray(val) ? val : [])] : val;
  const name = 'c' + (++nameSeq);
  const rows = (b.options || []).map((o, i) => {
    const v = i + 1;
    const checked = multi ? cur.includes(v) : cur === v;
    const input = h('input', { type: multi ? 'checkbox' : 'radio', name, checked });
    const lab = h('label', { class: 'opt' + (checked ? ' sel' : '') }, input, h('span', null, o));
    input.addEventListener('change', () => {
      if (multi) {
        cur = input.checked ? [...cur.filter(x => x !== v), v].sort((a, z) => a - z) : cur.filter(x => x !== v);
        upd(cur.length ? [...cur] : undefined);
      } else {
        cur = v;
        upd(v);
      }
      rows.forEach(r => r.lab.classList.toggle('sel', r.input.checked));
    });
    return { lab, input };
  });
  return h('div', { class: 'opts' }, rows.map(r => r.lab));
}
