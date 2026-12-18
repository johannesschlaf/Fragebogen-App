// Datenexport: Tabellen aufbereiten, als Excel (.xlsx) oder CSV ausgeben

import { h, icon, openModal, toast, alertDialog, fmtDate, fmtTime, fmtDateTime, canShareFiles, downloadFiles, isTouch } from './util.js';
import { isQuestion } from './blocks.js';
import { QKEYS, QPREFIX, QLABEL } from './store.js';
import { buildXlsx, XLSX_MIME } from './xlsx.js';

const STATUS = { running: 'laufend', completed: 'abgeschlossen', aborted: 'abgebrochen', interrupted: 'unterbrochen (Ende)' };
const TYPE_NAME = {
  short: 'Freitext einzeilig', long: 'Freitext mehrzeilig', likert: 'Likert-Skala', date: 'Datum', number: 'Zahl',
  dropdown: 'Einfach-Auswahl (Liste)', single: 'Single Choice', multi: 'Multiple Choice',
};
const OPTS_KEY = 'iv.exportOpts';

const questions = q => q.blocks.filter(isQuestion);
const round1 = x => Math.round(x * 10) / 10;

function colsFor(b, prefix, opts) {
  const base = `${prefix}_${b.var || b.id}`;
  if (b.type === 'multi' && opts.codes) return (b.options || []).map((o, i) => ({ name: `${base}_${i + 1}`, b, opt: i + 1 }));
  return [{ name: base, b }];
}

// part: { answers, status } oder null (Fragebogen nicht erreicht)
function cellValue(col, part, M, opts) {
  if (!part) return M;
  const b = col.b;
  const v = part.answers ? part.answers[b.id] : undefined;
  if (col.opt) {
    if (Array.isArray(v)) return v.includes(col.opt) ? 1 : 0;
    return part.status === 'completed' ? 0 : M;
  }
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return M;
  switch (b.type) {
    case 'likert':
    case 'number':
      return v;
    case 'dropdown':
    case 'single':
      return opts.codes ? v : ((b.options || [])[v - 1] ?? v);
    case 'multi':
      return v.map(i => (b.options || [])[i - 1] ?? i).join('; ');
    default:
      return String(v);
  }
}

export function buildTables(p, recs, opts) {
  const M = /^-?\d+(\.\d+)?$/.test(String(opts.missing).trim()) ? Number(opts.missing) : String(opts.missing ?? '');
  const dt = ts => (ts ? fmtDateTime(ts) : M);
  const secs = (a, b) => (a && b ? Math.round((b - a) / 1000) : M);
  const qcols = {};
  for (const k of QKEYS) qcols[k] = questions(p.q[k]).flatMap(b => colsFor(b, QPREFIX[k], opts));
  const intCols = n => questions(p.q.interim).flatMap(b => colsFor(b, `INT${n}`, opts));
  const maxInt = Math.max(0, ...recs.map(r => (r.experiment ? r.experiment.interims.length : 0)));
  const showEmo = p.emotion.enabled || recs.some(r => r.experiment && r.experiment.emotions.length);
  const emoCount = (e, v, period) => e.emotions.filter(x => x.v === v && (period == null || x.period === period)).length;

  /* --- Breit: eine Zeile pro Proband --- */
  const wideHead = ['Nr', 'Code', 'Hinweise', 'Experiment_vorhanden', 'EXP_Projektversion', 'EXP_Datum', 'EXP_Startzeit', 'EXP_Endzeit',
    'EXP_Status', 'EXP_Abbruch_Phase', 'EXP_Dauer_min', 'EXP_Intervall_s', 'PRE_Abgeschickt', 'PRE_Dauer_s', ...qcols.pre.map(c => c.name), 'INT_Anzahl'];
  for (let n = 1; n <= maxInt; n++) {
    wideHead.push(`INT${n}_Geplant`, `INT${n}_Angezeigt`, `INT${n}_Abgeschickt`, `INT${n}_Dauer_s`, `INT${n}_Status`, ...intCols(n).map(c => c.name));
  }
  if (showEmo) wideHead.push('EMO_Negativ_n', 'EMO_Positiv_n');
  wideHead.push('POST_Start', 'POST_Abgeschickt', 'POST_Dauer_s', ...qcols.post.map(c => c.name),
    'FU_Projektversion', 'FU_Datum', 'FU_Startzeit', 'FU_Abgeschickt', 'FU_Dauer_s', 'FU_Status', ...qcols.followup.map(c => c.name));

  const wideRows = recs.map((r, idx) => {
    const o = { Nr: idx + 1, Code: r.code, Hinweise: (r.notes || []).join(' | '), Experiment_vorhanden: r.experiment ? 1 : 0 };
    const e = r.experiment;
    if (e) {
      Object.assign(o, {
        EXP_Projektversion: e.projectVersion || M, EXP_Datum: fmtDate(e.startedAt), EXP_Startzeit: fmtTime(e.startedAt),
        EXP_Endzeit: e.endedAt ? fmtTime(e.endedAt) : M, EXP_Status: STATUS[e.status] || e.status, EXP_Abbruch_Phase: e.abortPhase || '',
        EXP_Dauer_min: e.endedAt ? round1((e.endedAt - e.startedAt) / 60000) : M, EXP_Intervall_s: e.intervalSec || M,
        PRE_Abgeschickt: dt(e.pre.submittedAt), PRE_Dauer_s: secs(e.pre.startedAt, e.pre.submittedAt), INT_Anzahl: e.interims.length,
      });
      qcols.pre.forEach(c => { o[c.name] = cellValue(c, e.pre, M, opts); });
      e.interims.forEach((it, i) => {
        const n = i + 1;
        Object.assign(o, {
          [`INT${n}_Geplant`]: dt(it.scheduledAt), [`INT${n}_Angezeigt`]: dt(it.shownAt), [`INT${n}_Abgeschickt`]: dt(it.submittedAt),
          [`INT${n}_Dauer_s`]: secs(it.shownAt, it.submittedAt), [`INT${n}_Status`]: STATUS[it.status] || it.status,
        });
        intCols(n).forEach(c => { o[c.name] = cellValue(c, it, M, opts); });
      });
      if (showEmo) { o.EMO_Negativ_n = emoCount(e, -1); o.EMO_Positiv_n = emoCount(e, 1); }
      if (e.post) {
        Object.assign(o, { POST_Start: dt(e.post.startedAt), POST_Abgeschickt: dt(e.post.submittedAt), POST_Dauer_s: secs(e.post.startedAt, e.post.submittedAt) });
      }
      qcols.post.forEach(c => { o[c.name] = cellValue(c, e.post, M, opts); });
    }
    const f = r.followup;
    if (f) {
      Object.assign(o, {
        FU_Projektversion: f.projectVersion || M, FU_Datum: fmtDate(f.startedAt), FU_Startzeit: fmtTime(f.startedAt),
        FU_Abgeschickt: dt(f.submittedAt), FU_Dauer_s: secs(f.startedAt, f.submittedAt), FU_Status: STATUS[f.status] || f.status,
      });
    }
    qcols.followup.forEach(c => { o[c.name] = cellValue(c, f, M, opts); });
    return wideHead.map(k => (k in o ? o[k] : M));
  });

  /* --- Lang: eine Zeile pro Interims-Abfrage --- */
  const longItemCols = questions(p.q.interim).flatMap(b => colsFor(b, 'INT', opts));
  const longHead = ['Nr', 'Code', 'EXP_Projektversion', 'INT_Nr', 'Geplant', 'Angezeigt', 'Verzoegerung_s', 'Abgeschickt', 'Dauer_s', 'Status',
    ...(showEmo ? ['EMO_Negativ_n', 'EMO_Positiv_n'] : []), ...longItemCols.map(c => c.name)];
  const longRows = [];
  recs.forEach((r, idx) => {
    const e = r.experiment;
    if (!e) return;
    e.interims.forEach(it => {
      longRows.push([idx + 1, r.code, e.projectVersion || M, it.n, dt(it.scheduledAt), dt(it.shownAt), secs(it.scheduledAt, it.shownAt),
        dt(it.submittedAt), secs(it.shownAt, it.submittedAt), STATUS[it.status] || it.status,
        ...(showEmo ? [emoCount(e, -1, it.n), emoCount(e, 1, it.n)] : []),
        ...longItemCols.map(c => cellValue(c, it, M, opts))]);
    });
  });

  /* --- Emotionen: eine Zeile pro Tipp --- */
  let emotions = null;
  if (showEmo) {
    const rows = [['Nr', 'Code', 'EXP_Projektversion', 'Emo_Nr', 'Zeitpunkt', 'Sek_seit_Interimsstart', 'Intervall', 'Valenz_Code', 'Valenz']];
    recs.forEach((r, idx) => {
      const e = r.experiment;
      if (!e) return;
      e.emotions.forEach((x, k) => rows.push([idx + 1, r.code, e.projectVersion || M, k + 1, fmtDateTime(x.t),
        e.interimStartAt ? round1((x.t - e.interimStartAt) / 1000) : M, x.period, x.v, x.v < 0 ? 'negativ' : 'positiv']));
    });
    emotions = { title: 'Emotionen', file: 'emotionen', rows };
  }

  /* --- Codebuch --- */
  const cb = [['Variable', 'Fragebogen', 'Bausteintyp', 'Frage', 'Werte', 'Pflicht']];
  for (const k of QKEYS) {
    for (const b of questions(p.q[k])) {
      const pre = k === 'interim' ? 'INTn' : QPREFIX[k];
      const base = `${pre}_${b.var || b.id}`;
      const label = b.label || '';
      const req = b.required ? 'ja' : 'nein';
      if (b.type === 'multi' && opts.codes) {
        (b.options || []).forEach((o, i) => cb.push([`${base}_${i + 1}`, QLABEL[k], TYPE_NAME[b.type], `${label} – ${o}`, '0 = nicht gewählt; 1 = gewählt', req]));
        continue;
      }
      let values = '';
      if (b.type === 'likert') {
        const lo = b.smiley ? 'trauriger Smiley' : (b.minLabel || 'Minimum');
        const hi = b.smiley ? 'lächelnder Smiley' : (b.maxLabel || 'Maximum');
        values = `1 = ${lo} … ${b.points} = ${hi}`;
      } else if (b.type === 'dropdown' || b.type === 'single') {
        values = opts.codes ? (b.options || []).map((o, i) => `${i + 1} = ${o}`).join('; ') : 'Text der gewählten Option';
      } else if (b.type === 'multi') values = 'Texte der gewählten Optionen, getrennt mit „; “';
      else if (b.type === 'number') values = b.integer ? 'ganze Zahl' : 'Zahl';
      else if (b.type === 'date') values = 'Datum (JJJJ-MM-TT)';
      else values = 'Freitext';
      cb.push([base, QLABEL[k], TYPE_NAME[b.type], label, values, req]);
    }
  }
  cb.push([], ['Hinweise'],
    ['Fehlende Werte', '', '', `nicht beantwortet bzw. nicht erreicht: ${M === '' ? '(leer)' : M}`],
    ['INTn_…', '', '', 'n = laufende Nummer der Interims-Abfrage (1, 2, 3 …)'],
    ['…_Projektversion', '', '', 'Versionsnummer des Projekts (YYMMDD-HHMM), mit der die Durchführung stattfand'],
    ['Projektversion beim Export', '', '', p.version],
    ['Exportiert am', '', '', fmtDateTime(Date.now())]);

  return {
    wide: { title: 'Daten_breit', file: 'breit', rows: [wideHead, ...wideRows] },
    long: { title: 'Interims_lang', file: 'interims_lang', rows: [longHead, ...longRows] },
    emotions,
    codebook: { title: 'Codebuch', file: 'codebuch', rows: cb },
  };
}

function toCSV(rows, sep) {
  const dec = sep === ';' ? ',' : '.';
  const esc = v => {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return String(v).replace('.', dec);
    const s = String(v);
    return /[";,\n\r]/.test(s) || s !== s.trim() ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '\uFEFF' + rows.map(r => r.map(esc).join(sep)).join('\r\n') + '\r\n';
}

export const safeName = s => (String(s || 'Projekt').replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'Projekt').slice(0, 60);

export function buildFiles(p, recs, opts) {
  const t = buildTables(p, recs, opts);
  const base = `${safeName(p.name)}_v${p.version}_${fmtDate(Date.now())}`;
  const chosen = ['wide', 'long', 'emotions', 'codebook'].filter(k => opts.tables[k] && t[k]);
  if (opts.format === 'xlsx') {
    const blob = buildXlsx(chosen.map(k => ({ name: t[k].title, rows: t[k].rows })));
    return [new File([blob], base + '.xlsx', { type: XLSX_MIME })];
  }
  const sep = opts.format === 'csv-comma' ? ',' : ';';
  return chosen.map(k => new File([toCSV(t[k].rows, sep)], `${base}_${t[k].file}.csv`, { type: 'text/csv' }));
}

/* ---------- Dialog ---------- */

function loadOpts() { try { return JSON.parse(localStorage.getItem(OPTS_KEY) || '{}'); } catch { return {}; } }

export function openExportDialog(p, recs) {
  const saved = loadOpts();
  const hasEmo = p.emotion.enabled || recs.some(r => r.experiment && r.experiment.emotions.length);
  const opts = {
    format: saved.format || 'xlsx',
    codes: saved.codes ?? true,
    missing: saved.missing ?? '-99',
    tables: { wide: true, long: true, emotions: true, codebook: true, ...(saved.tables || {}) },
  };

  openModal((card, close) => {
    const radios = (name, items, get, set) => h('div', { class: 'opts compact' }, items.map(([value, label, desc]) => {
      const input = h('input', { type: 'radio', name, checked: get() === value });
      const lab = h('label', { class: 'opt' + (get() === value ? ' sel' : '') }, input, h('span', null, label, desc ? h('small', null, desc) : null));
      input.addEventListener('change', () => { set(value); lab.parentElement.querySelectorAll('.opt').forEach(x => x.classList.toggle('sel', x.querySelector('input').checked)); });
      return lab;
    }));
    const check = (key, label, desc, disabled) => {
      const input = h('input', { type: 'checkbox', checked: !disabled && opts.tables[key], disabled });
      const lab = h('label', { class: 'opt' + (input.checked ? ' sel' : '') + (disabled ? ' disabled' : '') }, input, h('span', null, label, desc ? h('small', null, desc) : null));
      input.addEventListener('change', () => { opts.tables[key] = input.checked; lab.classList.toggle('sel', input.checked); });
      return lab;
    };
    const missing = h('input', { class: 'inp inp-short', type: 'text', value: opts.missing, onInput: e => { opts.missing = e.target.value; } });

    const run = how => {
      if (!hasEmo) opts.tables.emotions = false;
      if (!Object.values(opts.tables).some(Boolean)) { toast('Bitte mindestens eine Tabelle auswählen.'); return; }
      localStorage.setItem(OPTS_KEY, JSON.stringify({ ...opts, tables: { ...opts.tables, emotions: opts.tables.emotions || !hasEmo } }));
      let files;
      try { files = buildFiles(p, recs, opts); } catch (e) { alertDialog('Export fehlgeschlagen', e.message); return; }
      if (how === 'share' && canShareFiles(files)) {
        navigator.share({ files, title: p.name || 'Export' }).then(close).catch(err => { if (err.name !== 'AbortError') { downloadFiles(files); close(); } });
        return;
      }
      if (how === 'share') toast('Teilen ist für diesen Dateityp nicht möglich – die Datei wird heruntergeladen.');
      downloadFiles(files);
      close();
    };

    card.classList.add('modal-wide');
    card.append(
      h('h3', null, 'Daten exportieren'),
      h('p', null, `${p.name || 'Unbenanntes Projekt'} · Version ${p.version} · ${recs.length} Datensätze`),
      h('div', { class: 'form-group' }, h('div', { class: 'group-label' }, 'Format'),
        radios('fmt', [
          ['xlsx', 'Excel-Arbeitsmappe (.xlsx)', 'Alle gewählten Tabellen als Blätter in einer Datei'],
          ['csv-semicolon', 'CSV mit Semikolon', 'Für Excel mit deutscher Spracheinstellung (Dezimalkomma)'],
          ['csv-comma', 'CSV mit Komma', 'Für R, SPSS, Python oder englisches Excel (Dezimalpunkt)'],
        ], () => opts.format, v => { opts.format = v; })),
      h('div', { class: 'form-group' }, h('div', { class: 'group-label' }, 'Tabellen'),
        h('div', { class: 'opts compact' },
          check('wide', 'Breit', 'Eine Zeile pro Proband mit allen Fragebögen'),
          check('long', 'Interims lang', 'Eine Zeile pro Interims-Abfrage'),
          check('emotions', 'Emotionen', hasEmo ? 'Eine Zeile pro Tipp auf die Emotions-Schaltflächen' : 'Emotionsabfrage in diesem Projekt nicht aktiv', !hasEmo),
          check('codebook', 'Codebuch', 'Variablennamen, Fragen und Antwortcodes'))),
      h('div', { class: 'form-group' }, h('div', { class: 'group-label' }, 'Antworten aus Auswahlfragen'),
        radios('codes', [
          [true, 'Als Zahlencodes', '1, 2, 3 … – Multiple Choice als 0/1-Spalten'],
          [false, 'Als Text', 'Wortlaut der gewählten Option'],
        ], () => opts.codes, v => { opts.codes = v; })),
      h('label', { class: 'field field-inline' }, h('span', { class: 'field-label' }, 'Code für fehlende Werte'), missing),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn', type: 'button', onClick: close }, 'Abbrechen'),
        navigator.share && isTouch() ? h('button', { class: 'btn', type: 'button', onClick: () => run('share') }, icon('share', 18), 'Teilen') : null,
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => run('download') }, icon('download', 18), 'Herunterladen')));
  });
}
