// Projekterstellung und -bearbeitung

import { h, icon, toast, confirmDialog, popMenu, openModal, uid, clone, topbar, fmtInterval } from './util.js';
import { TYPES, newBlock, uniqueVar, nextVarName, sanitizeVar, isQuestion, hasOptions } from './blocks.js';
import * as S from './store.js';

const TABS = [['general', 'Allgemein'], ['pre', 'Prä'], ['interim', 'Interim'], ['post', 'Post'], ['followup', 'Follow-up']];

/* ---------- kleine Formularbausteine ---------- */

function field(label, control, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('small', { class: 'hint' }, hint) : null);
}
function textInput(value, onInput, attrs = {}) {
  return h('input', { class: 'inp', type: 'text', value: value ?? '', ...attrs, onInput: e => onInput(e.target.value) });
}
function textArea(value, onInput, attrs = {}) {
  return h('textarea', { class: 'inp', rows: 3, value: value ?? '', ...attrs, onInput: e => onInput(e.target.value) });
}
function numInput(value, onInput, attrs = {}) {
  return h('input', {
    class: 'inp', type: 'number', inputmode: 'numeric', value: value ?? '', ...attrs,
    onInput: e => { const n = e.target.value === '' ? null : Number(e.target.value); onInput(Number.isFinite(n) ? n : null); },
  });
}
function toggle(label, checked, onChange) {
  const inp = h('input', { type: 'checkbox', role: 'switch', checked });
  inp.addEventListener('change', () => onChange(inp.checked));
  return h('label', { class: 'switch' }, inp, h('span', null, label));
}

/* ---------- Editor ---------- */

export function renderEditor(root, p, { onBack, onPreview, tab = 'general' }) {
  let current = tab;
  let timer = null;
  const state = h('span', { class: 'save-state' }, `Version ${p.version}`);

  function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    S.upsertProject(p);
    state.textContent = `Gespeichert · Version ${p.version}`;
  }
  function save() {
    clearTimeout(timer);
    state.textContent = 'Speichert …';
    timer = setTimeout(flush, 350);
    updateTabs();
  }
  function saveNow() { flush(); updateTabs(); }
  const onVis = () => { if (document.visibilityState === 'hidden' && timer) flush(); };
  document.addEventListener('visibilitychange', onVis);
  function back() {
    if (timer) flush();
    document.removeEventListener('visibilitychange', onVis);
    onBack();
  }

  const recCount = S.recordsOf(p.id).length;
  const tabsEl = h('div', { class: 'tabs', role: 'tablist' });
  const panel = h('div', { class: 'panel' });

  root.replaceChildren(
    topbar({ back, title: p.name, right: state }),
    h('main', { class: 'wrap' },
      h('div', { class: 'proj-head' },
        h('h2', null, p.name),
        h('small', { class: 'hint' }, 'Der Projektname ist fest. Jede Änderung am Projekt erzeugt eine neue Versionsnummer.')),
      recCount ? h('div', { class: 'note warn' }, icon('alert', 18),
        h('span', null, `Für dieses Projekt liegen bereits ${recCount} Datensätze vor. Änderungen an Fragen und Antwortoptionen wirken sich auf den Export aus – am besten vorher exportieren.`)) : null,
      tabsEl,
      panel));

  function tabOk(key) {
    if (key === 'general') return !!(p.codeText.trim() && p.codeLength >= 1);
    if (key === 'interim') return p.q.interim.blocks.length > 0 && p.intervalSec > 0;
    return p.q[key].blocks.length > 0;
  }

  function updateTabs() {
    tabsEl.replaceChildren(...TABS.map(([k, label]) => h('button', {
      class: 'tab' + (k === current ? ' active' : ''), type: 'button', role: 'tab', 'aria-selected': String(k === current),
      onClick: () => { if (current !== k) { current = k; updateTabs(); renderPanel(); } },
    }, h('span', { class: 'dot' + (tabOk(k) ? ' ok' : '') }), label)));
  }

  function renderPanel() {
    if (current === 'general') panel.replaceChildren(...general());
    else if (current === 'interim') panel.replaceChildren(interimSettings(), ...qEditor('interim'));
    else panel.replaceChildren(...qEditor(current));
  }

  /* --- Allgemein --- */

  function general() {
    const preview = h('div', { class: 'code-preview', 'aria-hidden': 'true' });
    const updPrev = () => {
      const n = Math.min(20, Math.max(0, p.codeLength || 0));
      preview.replaceChildren(...Array.from({ length: n }, () => h('span')));
      preview.hidden = !n;
    };
    updPrev();
    const flow = h('ol', { class: 'flow' },
      h('li', null, h('b', null, 'Probandencode'), ' eingeben'),
      h('li', null, h('b', null, 'Prä-Fragebogen')),
      h('li', null, h('b', null, 'Interimsphase: '), p.intervalSec ? `alle ${fmtInterval(p.intervalSec)}` : 'in festen Abständen', ' der Interims-Fragebogen mit Signalton', p.emotion.enabled ? ', dazwischen Emotionsabfrage' : ''),
      h('li', null, h('b', null, 'Post-Fragebogen'), ' – nach 5 s Drücken der blauen Leiste'),
      h('li', null, h('b', null, 'Follow-up-Fragebogen'), ' – später, separat gestartet'));
    return [
      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'Probandencode'),
        field('Erklärtext zur Generierung des Probandencodes', textArea(p.codeText, v => { p.codeText = v; save(); }, {
          rows: 6, placeholder: 'z. B. Bitte bilden Sie Ihren persönlichen Code aus den ersten beiden Buchstaben des Vornamens Ihrer Mutter, …',
        })),
        field('Stellenanzahl des Codes', numInput(p.codeLength, v => { p.codeLength = v && v > 0 ? Math.min(20, Math.round(v)) : null; save(); updPrev(); }, {
          min: 1, max: 20, placeholder: 'z. B. 6', class: 'inp inp-short',
        }), 'Jedes Zeichen bekommt ein eigenes Kästchen. Erlaubt sind Buchstaben und Ziffern.'),
        preview),
      h('section', { class: 'card' }, h('h2', { class: 'card-title' }, 'Ablauf'), flow),
    ];
  }

  /* --- Interims-Einstellungen --- */

  function interimSettings() {
    let m = p.intervalSec ? Math.floor(p.intervalSec / 60) : null;
    let s = p.intervalSec ? p.intervalSec % 60 : null;
    const upd = () => { const t = (m || 0) * 60 + (s || 0); p.intervalSec = t > 0 ? Math.round(t) : null; save(); };
    const emoFields = h('div', { class: 'row', hidden: !p.emotion.enabled },
      field('Beschriftung links (negativ)', textInput(p.emotion.negLabel, v => { p.emotion.negLabel = v; save(); }, { placeholder: 'leer = nur Smiley' })),
      field('Beschriftung rechts (positiv)', textInput(p.emotion.posLabel, v => { p.emotion.posLabel = v; save(); }, { placeholder: 'leer = nur Smiley' })));
    const waitField = h('div', { hidden: p.emotion.enabled },
      field('Text während der Wartezeit', textInput(p.waitText, v => { p.waitText = v; save(); }, { placeholder: 'Bitte warten. Die nächste Befragung erscheint automatisch.' })));
    return h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, 'Zeitsteuerung'),
      h('div', { class: 'row' },
        field('Interims-Zeitabstand: Minuten', numInput(m, v => { m = v; upd(); }, { min: 0, placeholder: '0' })),
        field('Sekunden', numInput(s, v => { s = v; upd(); }, { min: 0, max: 59, placeholder: '0' }))),
      h('small', { class: 'hint' }, 'Gemessen ab dem Absenden des Prä- bzw. des letzten Interims-Fragebogens.'),
      h('div', { class: 'sep' }),
      toggle('Interims-Emotionsabfrage', p.emotion.enabled, v => { p.emotion.enabled = v; emoFields.hidden = !v; waitField.hidden = v; save(); }),
      h('small', { class: 'hint' }, 'Während der Wartezeit ist der Bildschirm zweigeteilt: links für starke negative, rechts für starke positive Emotion. Jeder Tipp wird mit Uhrzeit gespeichert.'),
      emoFields,
      waitField);
  }

  /* --- Fragebogen-Editor --- */

  function qEditor(key) {
    const q = p.q[key];
    const list = h('div', { class: 'blk-list' });
    const renderList = () => {
      list.replaceChildren(...q.blocks.map((b, i) => blockEditor(q, b, i, renderList)));
      if (!q.blocks.length) list.append(h('div', { class: 'empty' }, 'Noch keine Bausteine vorhanden.'));
    };
    renderList();
    const head = h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, S.QLABEL[key]),
      field('Name', textInput(q.name, v => { q.name = v; save(); }, { placeholder: 'optional – wird oben auf jeder Seite angezeigt' })),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn-sm', type: 'button', onClick: () => copyFrom(key) }, icon('copy', 16), 'Übernehmen aus …'),
        h('button', { class: 'btn btn-sm', type: 'button', onClick: () => (q.blocks.length ? onPreview(q) : toast('Der Fragebogen ist noch leer.')) }, icon('eye', 16), 'Vorschau')),
      h('small', { class: 'hint' }, 'Jede Abschnittsüberschrift beginnt eine neue Seite. Passt ein Abschnitt nicht auf den Bildschirm, teilt die App ihn automatisch auf.'));
    const add = h('button', { class: 'btn btn-add', type: 'button' }, icon('plus', 18), 'Baustein hinzufügen');
    add.addEventListener('click', () => addMenu(add, q, renderList));
    return [head, list, add];
  }

  function addMenu(anchor, q, rerender) {
    popMenu(anchor, Object.entries(TYPES).map(([type, T]) => ({
      icon: T.icon, label: T.label,
      action: () => {
        const b = newBlock(type, q);
        q.blocks.push(b);
        saveNow();
        rerender();
        requestAnimationFrame(() => {
          const el = document.querySelector(`[data-bid="${b.id}"]`);
          if (!el) return;
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const f = el.querySelector('.blk-body input, .blk-body textarea');
          if (f) f.focus({ preventScroll: true });
        });
      },
    })));
  }

  function blockEditor(q, b, i, rerender) {
    const T = TYPES[b.type];
    const move = to => { const [x] = q.blocks.splice(i, 1); q.blocks.splice(to, 0, x); saveNow(); rerender(); };
    const iconBtn = (name, label, disabled, fn) => h('button', { class: 'icon-btn sm', type: 'button', title: label, 'aria-label': label, disabled, onClick: fn }, icon(name, 18));
    const head = h('div', { class: 'blk-head' },
      h('span', { class: 'blk-type' }, icon(T.icon, 16), T.label),
      iconBtn('up', 'Nach oben', i === 0, () => move(i - 1)),
      iconBtn('down', 'Nach unten', i === q.blocks.length - 1, () => move(i + 1)),
      iconBtn('copy', 'Duplizieren', false, () => {
        const c = clone(b);
        c.id = uid();
        if (c.var !== undefined) c.var = uniqueVar(q, c.var);
        q.blocks.splice(i + 1, 0, c);
        saveNow();
        rerender();
      }),
      iconBtn('trash', 'Löschen', false, async () => {
        if (await confirmDialog({ title: 'Baustein löschen?', text: `„${T.label}“ wird aus dem Fragebogen entfernt.`, ok: 'Löschen', danger: true })) {
          q.blocks.splice(i, 1);
          saveNow();
          rerender();
        }
      }));
    const body = h('div', { class: 'blk-body' });

    if (b.type === 'section') {
      body.append(field('Überschrift', textInput(b.title, v => { b.title = v; save(); }, { placeholder: 'z. B. Teil 1: Allgemeine Angaben' }), 'Beginnt eine neue Seite.'));
    } else if (b.type === 'text') {
      body.append(field('Text', textArea(b.text, v => { b.text = v; save(); }, { rows: 4, placeholder: 'Hinweis- oder Instruktionstext' })));
    } else {
      body.append(field('Frage', textArea(b.label, v => { b.label = v; save(); }, { rows: 2, placeholder: 'Fragetext' })));
      const varInp = h('input', { class: 'inp mono', type: 'text', value: b.var, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
      const dupHint = h('small', { class: 'hint err', hidden: true }, 'Dieser Variablenname kommt im Fragebogen mehrfach vor.');
      const checkDup = () => {
        const dup = q.blocks.some(o => o !== b && o.var && o.var === b.var);
        varInp.classList.toggle('bad', dup);
        dupHint.hidden = !dup;
      };
      varInp.addEventListener('input', () => {
        const c = sanitizeVar(varInp.value);
        if (c !== varInp.value) varInp.value = c;
        b.var = c;
        save();
        checkDup();
      });
      varInp.addEventListener('blur', () => {
        if (!b.var) { b.var = uniqueVar(q, nextVarName(q), b); varInp.value = b.var; save(); }
        checkDup();
      });
      checkDup();
      body.append(h('div', { class: 'row' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Variablenname (Export)'), varInp, dupHint),
        h('div', { class: 'field field-switch' }, toggle('Pflichtfrage', b.required, v => { b.required = v; save(); }))));

      if (b.type === 'likert') {
        const labels = h('div', { class: 'row', hidden: b.smiley },
          field('Bezeichnung Minimum', textInput(b.minLabel, v => { b.minLabel = v; save(); }, { placeholder: 'z. B. trifft gar nicht zu' })),
          field('Bezeichnung Maximum', textInput(b.maxLabel, v => { b.maxLabel = v; save(); }, { placeholder: 'z. B. trifft voll zu' })));
        body.append(
          h('div', { class: 'row' },
            field('Anzahl Stufen', numInput(b.points, v => { if (v) { b.points = Math.max(2, Math.min(11, Math.round(v))); save(); } }, { min: 2, max: 11, class: 'inp inp-short' }), '2 bis 11'),
            h('div', { class: 'field field-switch' }, toggle('Smileys statt Bezeichnungen', b.smiley, v => { b.smiley = v; labels.hidden = v; save(); }))),
          labels);
      }
      if (b.type === 'number') {
        body.append(toggle('Nur ganze Zahlen', b.integer, v => { b.integer = v; save(); }));
      }
      if (hasOptions(b)) {
        body.append(field('Antwortoptionen – eine pro Zeile', textArea((b.options || []).join('\n'), v => {
          b.options = v.split('\n').map(x => x.trim()).filter(Boolean);
          save();
        }, { rows: Math.max(3, (b.options || []).length + 1), placeholder: 'Option 1\nOption 2\nOption 3' }),
        b.type === 'multi' ? 'Export als Zahlencodes: eine 0/1-Spalte pro Option.' : 'Export als Zahlencodes: 1 = erste Option, 2 = zweite Option, …'));
      }
    }
    return h('div', { class: 'blk' + (b.type === 'section' ? ' blk-section' : '') + (isQuestion(b) ? '' : ' blk-static'), 'data-bid': b.id }, head, body);
  }

  /* --- Fragebogen aus anderem Bereich übernehmen --- */

  function copyFrom(key) {
    const target = p.q[key];
    const groups = [];
    const others = S.projectList().filter(x => x.id !== p.id);
    for (const proj of [p, ...others]) {
      const items = S.QKEYS.filter(k => !(proj === p && k === key) && proj.q[k].blocks.length).map(k => ({ proj, k }));
      if (items.length) groups.push({ title: proj === p ? 'Dieses Projekt' : (proj.name || 'Unbenanntes Projekt'), items });
    }
    openModal((card, close) => {
      card.append(h('h3', null, `${S.QLABEL[key]}: übernehmen aus …`),
        h('p', null, 'Die Bausteine werden kopiert und können danach unabhängig bearbeitet werden.'));
      if (!groups.length) card.append(h('div', { class: 'empty' }, 'Es gibt noch keinen anderen Fragebogen mit Inhalt.'));
      for (const g of groups) {
        card.append(h('div', { class: 'src-group' }, h('div', { class: 'src-title' }, g.title),
          g.items.map(({ proj, k }) => h('button', {
            class: 'src-item', type: 'button',
            onClick: async () => {
              close();
              if (target.blocks.length && !(await confirmDialog({
                title: 'Inhalt ersetzen?', text: `Der ${S.QLABEL[key]} enthält bereits ${target.blocks.length} Bausteine. Sie werden durch die Kopie ersetzt.`, ok: 'Ersetzen', danger: true,
              }))) return;
              target.blocks = clone(proj.q[k].blocks).map(b => ({ ...b, id: uid() }));
              saveNow();
              renderPanel();
              toast('Fragebogen übernommen.');
            },
          }, h('span', null, S.QLABEL[k]), h('small', null, `${proj.q[k].blocks.length} Bausteine${proj.q[k].name ? ' · ' + proj.q[k].name : ''}`)))));
      }
      card.append(h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Abbrechen')));
    });
  }

  updateTabs();
  renderPanel();
}
