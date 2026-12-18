// Probandenansicht: Fragebögen mit automatischen Seitenwechseln, Experiment- und Follow-up-Ablauf,
// Zeitsteuerung, Emotionsabfrage, Bildschirm-wach-halten und Signalton.

import { h, icon, smiley, toast, openModal, onLongPress, uid, last, fmtDateTime } from './util.js';
import { TYPES, renderBlock, isAnswered } from './blocks.js';
import { recordsOf, saveRecord, setActive, followupDone } from './store.js';

const HOLD_MS = 5000;

/* ---------- Bildschirm wach halten ---------- */

let wakeLock = null;
let wantWake = false;

export const wakeSupported = () => 'wakeLock' in navigator;

async function acquireWake() {
  if (!wakeSupported() || wakeLock) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
  } catch { wakeLock = null; }
}

function releaseWake() {
  wantWake = false;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}

document.addEventListener('visibilitychange', () => {
  if (wantWake && document.visibilityState === 'visible') acquireWake();
});

/* ---------- Signalton ---------- */

let actx = null;

function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* nicht unterstützt */ }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!actx) actx = new AC();
    if (actx.state !== 'running') actx.resume().catch(() => {});
    const src = actx.createBufferSource();
    src.buffer = actx.createBuffer(1, 1, 22050);
    src.connect(actx.destination);
    src.start(0);
  } catch { /* ohne Ton weiter */ }
}

function beep() {
  try {
    if (actx) {
      if (actx.state !== 'running') actx.resume().catch(() => {});
      const t0 = actx.currentTime + 0.03;
      [[880, 0], [1318.5, 0.2]].forEach(([f, dt]) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + dt);
        g.gain.exponentialRampToValueAtTime(0.6, t0 + dt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.18);
        o.connect(g).connect(actx.destination);
        o.start(t0 + dt);
        o.stop(t0 + dt + 0.2);
      });
    }
  } catch { /* ohne Ton weiter */ }
  try { if (navigator.vibrate) navigator.vibrate([150, 100, 150]); } catch { /* egal */ }
}

/* ---------- Vollbild & Zurück-Taste ---------- */

function enterFullscreen() {
  const el = document.documentElement;
  try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch { /* egal */ }
}
function exitFullscreen() {
  try { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch { /* egal */ }
}
const blockBack = () => history.pushState({ pv: 1 }, '');
const blockGesture = e => e.preventDefault();

/* ---------- Fragebogen mit automatischen Seitenwechseln ---------- */

function buildGroups(blocks) {
  const groups = [];
  let g = { heading: null, items: [] };
  for (const b of blocks) {
    if (b.type === 'section') {
      if (g.heading || g.items.length) groups.push(g);
      g = { heading: b, items: [] };
    } else g.items.push(b);
  }
  if (g.heading || g.items.length) groups.push(g);
  return groups;
}

// Zeigt einen Fragebogen ohne Scrollen: Jede Abschnittsüberschrift beginnt eine neue Seite;
// passt ein Abschnitt nicht auf den Bildschirm, wird er automatisch auf mehrere Seiten verteilt.
export function mountQuestionnaire(host, q, answers, { onChange = () => {}, onSubmit, submitLabel = 'Absenden' }) {
  const groups = buildGroups(q.blocks || []);
  const content = h('div', { class: 'qp-content' });
  const prev = h('button', { class: 'btn btn-lg prev', type: 'button' }, icon('back', 20), 'Zurück');
  const info = h('div', { class: 'qp-info' });
  const next = h('button', { class: 'btn btn-primary btn-lg next', type: 'button' }, 'Weiter');
  host.replaceChildren(h('div', { class: 'qp' }, content, h('div', { class: 'qp-nav' }, prev, info, next)));

  const set = (id, v) => {
    if (v === undefined || v === '') delete answers[id];
    else answers[id] = v;
    onChange();
  };
  const head = g => [q.name ? h('div', { class: 'q-title' }, q.name) : null, g.heading ? renderBlock(g.heading) : null].filter(Boolean);

  function paginate() {
    const out = [];
    for (const g of groups) {
      let items = [];
      content.replaceChildren(...head(g));
      for (const b of g.items) {
        const el = renderBlock(b, answers);
        content.append(el);
        if (items.length && content.scrollHeight > content.clientHeight + 1) {
          out.push({ g, items });
          items = [b];
          content.replaceChildren(...head(g), el);
        } else items.push(b);
      }
      out.push({ g, items });
    }
    content.replaceChildren();
    if (!out.length) out.push({ g: { heading: null, items: [] }, items: [] });
    return out;
  }

  let pages = paginate();
  let cur = 0;

  function show(i) {
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    cur = i;
    const pg = pages[i];
    content.replaceChildren(...head(pg.g), ...pg.items.map(b => renderBlock(b, answers, set)));
    content.scrollTop = 0;
    prev.style.visibility = i > 0 ? 'visible' : 'hidden';
    next.disabled = false;
    next.textContent = i === pages.length - 1 ? submitLabel : 'Weiter';
    info.className = 'qp-info';
    info.textContent = pages.length > 1 ? `Seite ${i + 1} von ${pages.length}` : '';
  }

  function validate() {
    const missing = new Set(pages[cur].items.filter(b => b.required && TYPES[b.type].question && !isAnswered(b, answers[b.id])).map(b => b.id));
    content.querySelectorAll('.q-item').forEach(el => el.classList.toggle('invalid', missing.has(el.dataset.id)));
    if (!missing.size) return true;
    info.className = 'qp-info err';
    info.textContent = 'Bitte alle mit * markierten Fragen beantworten.';
    const first = content.querySelector('.q-item.invalid');
    if (first) first.scrollIntoView({ block: 'nearest' });
    return false;
  }

  prev.addEventListener('click', () => { if (cur > 0) show(cur - 1); });
  next.addEventListener('click', () => {
    if (!validate()) return;
    if (cur < pages.length - 1) show(cur + 1);
    else { next.disabled = true; onSubmit(); }
  });

  // Bei Drehung des Geräts neu aufteilen (nicht beim Öffnen der Tastatur)
  let lastW = host.clientWidth;
  let lastH = host.clientHeight;
  const ro = new ResizeObserver(() => {
    const w = host.clientWidth;
    const hh = host.clientHeight;
    if (w === lastW && Math.abs(hh - lastH) < 2) return;
    const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (w === lastW && typing) return;
    lastW = w;
    lastH = hh;
    const pg = pages[cur];
    const anchorId = pg.items[0] ? pg.items[0].id : null;
    pages = paginate();
    const idx = pages.findIndex(p => (anchorId ? p.items.some(b => b.id === anchorId) : p.g === pg.g));
    show(Math.max(0, idx));
  });
  ro.observe(host);

  show(0);
  return { destroy: () => ro.disconnect() };
}

/* ---------- Vorschau im Editor ---------- */

export function openPreview(q) {
  const wrap = h('div', { class: 'pv-q' });
  let qh = null;
  const close = () => { if (qh) qh.destroy(); pv.remove(); document.body.classList.remove('pv-open'); };
  const bar = h('div', { class: 'pv-bar preview' }, h('span', null, 'Vorschau – es werden keine Daten gespeichert'),
    h('button', { class: 'pv-close', type: 'button', 'aria-label': 'Vorschau schließen', onClick: close }, icon('x', 20)));
  const pv = h('div', { class: 'pv' }, bar, h('div', { class: 'pv-body' }, wrap));
  document.body.append(pv);
  document.body.classList.add('pv-open');
  qh = mountQuestionnaire(wrap, q, {}, { onSubmit: () => { close(); toast('Vorschau beendet.'); } });
}

/* ---------- Durchführung (Experiment / Follow-up) ---------- */

const PHASE_LABEL = { code: 'Probandencode', pre: 'Prä-Fragebogen', wait: 'Interimsphase', interim: 'Interimsphase', post: 'Post-Fragebogen', followup: 'Follow-up-Fragebogen' };

function newMissingRecord(p, code, note) {
  const now = Date.now();
  return { id: uid(), projectId: p.id, code, createdAt: now, updatedAt: now, notes: [note], missingExperiment: true, experiment: null, followup: null };
}

// Markiert eine unterbrochene Durchführung als abgebrochen (z. B. wenn die App abgestürzt ist
// und nicht fortgesetzt werden soll).
export function markInterrupted(rec, active) {
  const now = Date.now();
  const e = rec.experiment;
  if (active.mode === 'experiment' && e && e.status === 'running') {
    e.status = 'aborted';
    e.endedAt = now;
    e.abortPhase = PHASE_LABEL[active.phase] || active.phase;
    if (e.pre.status === 'running') e.pre.status = 'aborted';
    const it = last(e.interims);
    if (it && it.status === 'running') it.status = 'aborted';
    if (e.post && e.post.status === 'running') e.post.status = 'aborted';
  }
  if (active.mode === 'followup' && rec.followup && rec.followup.status === 'running') {
    rec.followup.status = 'aborted';
    rec.followup.abortedAt = now;
  }
  rec.notes.push(`Durchführung unterbrochen und nicht fortgesetzt (${fmtDateTime(now)})`);
  saveRecord(rec);
}

export function startSession({ project: p, mode, resume = null, onExit }) {
  const bar = h('div', { class: 'pv-bar lp' });
  const body = h('div', { class: 'pv-body' });
  const pv = h('div', { class: 'pv' }, bar, body);
  document.body.append(pv);
  document.body.classList.add('pv-open');

  let phase = null;
  let rec = null;
  let nextDueAt = null;
  let tick = null;
  let qh = null;
  let closed = false;

  // Umgebung vorbereiten (läuft innerhalb des Klicks auf „Starten“)
  wantWake = true;
  acquireWake();
  unlockAudio();
  enterFullscreen();
  history.pushState({ pv: 1 }, '');
  window.addEventListener('popstate', blockBack);
  document.addEventListener('gesturestart', blockGesture);
  pv.addEventListener('pointerdown', () => { if (actx && actx.state !== 'running') actx.resume().catch(() => {}); }, true);
  const onVis = () => { if (document.visibilityState === 'visible') checkDue(); };
  document.addEventListener('visibilitychange', onVis);

  onLongPress(bar, HOLD_MS, barMenu);

  function persist() {
    if (rec) saveRecord(rec);
    setActive(rec && phase !== 'done' ? { recordId: rec.id, projectId: p.id, mode, phase, nextDueAt } : null);
  }

  function setPhase(ph) {
    phase = ph;
    stopTick();
    if (qh) { qh.destroy(); qh = null; }
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    persist();
    render();
  }

  function render() {
    const e = rec && rec.experiment;
    switch (phase) {
      case 'code': return renderCode();
      case 'pre': return renderQ('pre', e.pre, finishPre);
      case 'wait': return renderWait();
      case 'interim': return renderQ('interim', last(e.interims), finishInterim);
      case 'post': return renderQ('post', e.post, finishPost);
      case 'followup': return renderQ('followup', rec.followup, finishFollowup);
      case 'done': return renderDone();
    }
  }

  function renderQ(key, part, done) {
    const wrap = h('div', { class: 'pv-q' });
    body.replaceChildren(wrap);
    qh = mountQuestionnaire(wrap, p.q[key], part.answers, { onChange: persist, onSubmit: done });
  }

  /* --- Probandencode --- */

  function renderCode() {
    const len = Math.max(1, Math.min(20, p.codeLength || 1));
    const btn = h('button', { class: 'btn btn-primary btn-lg', type: 'button', disabled: true }, 'Bestätigen');
    const boxes = codeBoxes(len, () => { btn.disabled = boxes.value().length !== len; });
    btn.addEventListener('click', () => {
      const code = boxes.value();
      if (code.length !== len) return;
      if (mode === 'experiment') codeForExperiment(code);
      else codeForFollowup(code);
    });
    body.replaceChildren(h('div', { class: 'code-screen' },
      p.codeText ? h('div', { class: 'code-text' }, p.codeText) : null,
      h('div', { class: 'code-entry' }, h('div', { class: 'code-label' }, 'Probandencode'), boxes.el, btn)));
    setTimeout(() => boxes.focus(), 60);
  }

  function holdWarning({ title, text, onOverride }) {
    openModal((card, close) => {
      card.classList.add('lp', 'pv-modal');
      card.append(
        h('div', { class: 'modal-icon warn' }, icon('alert', 26)),
        h('h3', null, title),
        h('p', null, text),
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-primary btn-lg', type: 'button', onClick: close }, 'OK')));
      onLongPress(card, HOLD_MS, () => { close(); onOverride(); });
    }, { dismissable: false });
  }

  function codeForExperiment(code) {
    const exists = recordsOf(p.id).some(r => r.code === code && r.experiment);
    if (!exists) return createExperiment(code, []);
    holdWarning({
      title: 'Probandencode bereits vorhanden',
      text: 'Mit diesem Probandencode wurde in diesem Projekt bereits eine Durchführung gestartet. Bitte den Code prüfen.',
      onOverride: () => createExperiment(code, ['Probandencode war bereits vorhanden – Warnung überschrieben']),
    });
  }

  function createExperiment(code, notes) {
    const now = Date.now();
    rec = {
      id: uid(), projectId: p.id, code, createdAt: now, updatedAt: now, notes, missingExperiment: false,
      experiment: {
        projectVersion: p.version, startedAt: now, endedAt: null, status: 'running', abortPhase: null,
        pre: { startedAt: now, submittedAt: null, status: 'running', answers: {} },
        interimStartAt: null, intervalSec: p.intervalSec, interims: [], emotions: [], post: null,
      },
      followup: null,
    };
    setPhase('pre');
  }

  function codeForFollowup(code) {
    const recs = recordsOf(p.id).filter(r => r.code === code);
    const open = recs.filter(r => !followupDone(r));
    if (open.length) {
      // Bei mehrfach vergebenem Code: bevorzugt das neueste abgeschlossene Experiment
      const done = open.filter(r => r.experiment && r.experiment.status === 'completed');
      const target = last(done.length ? done : open);
      if (recs.length > 1) target.notes.push(`Probandencode ${recs.length}-mal im Projekt vorhanden – Follow-up diesem Datensatz zugeordnet`);
      return beginFollowup(target);
    }
    if (!recs.length) {
      holdWarning({
        title: 'Probandencode nicht gefunden',
        text: 'Dieser Probandencode ist in diesem Projekt nicht vorhanden. Bitte den Code prüfen.',
        onOverride: () => beginFollowup(newMissingRecord(p, code, 'Follow-up: Probandencode im Projekt nicht vorhanden – Fehlermeldung überschrieben')),
      });
    } else {
      holdWarning({
        title: 'Follow-up bereits durchgeführt',
        text: 'Für diesen Probandencode liegt bereits ein abgeschlossenes Follow-up vor. Bitte den Code prüfen.',
        onOverride: () => beginFollowup(newMissingRecord(p, code, 'Follow-up: für diesen Probandencode lag bereits ein Follow-up vor – Warnung überschrieben')),
      });
    }
  }

  function beginFollowup(r) {
    rec = r;
    if (rec.followup) {
      (rec.followupAttempts ||= []).push(rec.followup);
      rec.notes.push('Follow-up neu gestartet (vorheriger Versuch abgebrochen)');
    }
    rec.followup = { projectVersion: p.version, startedAt: Date.now(), submittedAt: null, status: 'running', answers: {} };
    setPhase('followup');
  }

  /* --- Abschluss der Fragebögen --- */

  function finishPre() {
    const now = Date.now();
    const e = rec.experiment;
    Object.assign(e.pre, { submittedAt: now, status: 'completed' });
    e.interimStartAt = now;
    nextDueAt = now + p.intervalSec * 1000;
    setPhase('wait');
  }

  function finishInterim() {
    const now = Date.now();
    Object.assign(last(rec.experiment.interims), { submittedAt: now, status: 'completed' });
    nextDueAt = now + p.intervalSec * 1000;
    setPhase('wait');
  }

  function finishPost() {
    const now = Date.now();
    const e = rec.experiment;
    Object.assign(e.post, { submittedAt: now, status: 'completed' });
    e.status = 'completed';
    e.endedAt = now;
    setPhase('done');
  }

  function finishFollowup() {
    Object.assign(rec.followup, { submittedAt: Date.now(), status: 'completed' });
    setPhase('done');
  }

  /* --- Interimsphase --- */

  function renderWait() {
    if (p.emotion.enabled) {
      const mk = (v, cls, label, happy) => {
        const b = h('button', { class: 'emo-btn ' + cls, type: 'button', 'aria-label': label || (v < 0 ? 'negativ' : 'positiv') }, smiley(happy, 104), label ? h('span', null, label) : null);
        b.addEventListener('click', () => {
          rec.experiment.emotions.push({ t: Date.now(), v, period: rec.experiment.interims.length + 1 });
          persist();
          b.classList.remove('flash');
          void b.offsetWidth;
          b.classList.add('flash');
          try { if (navigator.vibrate) navigator.vibrate(30); } catch { /* egal */ }
        });
        return b;
      };
      body.replaceChildren(h('div', { class: 'emo' }, mk(-1, 'neg', p.emotion.negLabel, false), mk(1, 'pos', p.emotion.posLabel, true)));
    } else {
      body.replaceChildren(h('div', { class: 'wait' }, h('p', null, p.waitText || 'Bitte warten. Die nächste Befragung erscheint automatisch.')));
    }
    tick = setInterval(checkDue, 500);
    checkDue();
  }

  function stopTick() { if (tick) { clearInterval(tick); tick = null; } }

  function checkDue() {
    if (closed || phase !== 'wait' || !nextDueAt || Date.now() < nextDueAt) return;
    const now = Date.now();
    const e = rec.experiment;
    e.interims.push({ n: e.interims.length + 1, scheduledAt: nextDueAt, shownAt: now, submittedAt: null, status: 'running', answers: {} });
    nextDueAt = null;
    setPhase('interim');
    beep();
  }

  /* --- Ende --- */

  function renderDone() {
    body.replaceChildren(h('div', { class: 'done' },
      h('div', { class: 'done-icon' }, icon('check', 44)),
      h('h2', null, 'Vielen Dank!'),
      h('p', null, mode === 'experiment' ? 'Die Befragung ist abgeschlossen.' : 'Das Follow-up ist abgeschlossen.')));
  }

  function goPost() {
    const now = Date.now();
    const e = rec.experiment;
    const it = last(e.interims);
    if (it && it.status === 'running') it.status = 'interrupted';
    e.endRequestedAt = now;
    e.post = { startedAt: now, submittedAt: null, status: 'running', answers: {} };
    nextDueAt = null;
    setPhase('post');
  }

  function abortExperiment() {
    if (!rec) return;
    const now = Date.now();
    const e = rec.experiment;
    e.status = 'aborted';
    e.endedAt = now;
    e.abortPhase = PHASE_LABEL[phase];
    if (e.pre.status === 'running') e.pre.status = 'aborted';
    const it = last(e.interims);
    if (it && it.status === 'running') it.status = 'aborted';
    if (e.post && e.post.status === 'running') e.post.status = 'aborted';
    rec.notes.push(`Experiment abgebrochen (${PHASE_LABEL[phase]}, ${fmtDateTime(now)})`);
    saveRecord(rec);
  }

  function abortFollowup() {
    if (!rec || !rec.followup || rec.followup.status !== 'running') return;
    const now = Date.now();
    rec.followup.status = 'aborted';
    rec.followup.abortedAt = now;
    rec.notes.push(`Follow-up abgebrochen (${fmtDateTime(now)})`);
    saveRecord(rec);
  }

  function exit() {
    closed = true;
    stopTick();
    if (qh) qh.destroy();
    releaseWake();
    exitFullscreen();
    window.removeEventListener('popstate', blockBack);
    document.removeEventListener('gesturestart', blockGesture);
    document.removeEventListener('visibilitychange', onVis);
    setActive(null);
    pv.remove();
    document.body.classList.remove('pv-open');
    onExit();
  }

  /* --- Blaue Leiste: 5 s gedrückt halten --- */

  function pvDialog({ title, text, yes = 'Ja', no = 'Nein', onYes, onYesHold }) {
    openModal((card, close) => {
      card.classList.add('pv-modal');
      const yesBtn = h('button', { class: 'btn btn-primary btn-lg' + (onYesHold ? ' lp' : ''), type: 'button' }, yes);
      yesBtn.addEventListener('click', () => { close(); onYes(); });
      if (onYesHold) onLongPress(yesBtn, HOLD_MS, () => { close(); onYesHold(); });
      card.append(h('h3', null, title), text ? h('p', null, text) : null,
        h('div', { class: 'modal-actions' }, h('button', { class: 'btn btn-lg', type: 'button', onClick: close }, no), yesBtn));
    }, { dismissable: false });
  }

  function barMenu() {
    if (closed || document.querySelector('.modal-backdrop')) return;
    if (phase === 'done') {
      openModal((card, close) => {
        card.classList.add('pv-modal');
        card.append(h('h3', null, mode === 'experiment' ? 'Durchführung abgeschlossen' : 'Follow-up abgeschlossen'),
          h('div', { class: 'stack' },
            h('button', { class: 'btn btn-primary btn-lg', type: 'button', onClick: () => { close(); rec = null; nextDueAt = null; setPhase('code'); } }, mode === 'experiment' ? 'Nächste Durchführung starten' : 'Nächstes Follow-up starten'),
            h('button', { class: 'btn btn-lg', type: 'button', onClick: () => { close(); exit(); } }, 'Zur Projektübersicht'),
            h('button', { class: 'btn btn-ghost btn-lg', type: 'button', onClick: close }, 'Abbrechen')));
      }, { dismissable: false });
      return;
    }
    if (mode === 'followup') {
      return pvDialog({ title: 'Follow-up abbrechen?', text: 'Bereits erfasste Angaben bleiben gespeichert.', onYes: () => { abortFollowup(); exit(); } });
    }
    if (phase === 'code' || phase === 'pre') {
      return pvDialog({ title: 'Experiment abbrechen?', text: 'Bereits erfasste Angaben bleiben gespeichert.', onYes: () => { abortExperiment(); exit(); } });
    }
    if (phase === 'wait' || phase === 'interim') {
      return pvDialog({
        title: 'Experiment beenden?', text: 'Anschließend wird der Post-Fragebogen angezeigt.',
        onYes: goPost,
        onYesHold: () => { abortExperiment(); exit(); },
      });
    }
    if (phase === 'post') {
      return pvDialog({ title: 'Experiment abbrechen?', text: 'Der Post-Fragebogen wurde noch nicht abgeschickt. Bereits erfasste Angaben bleiben gespeichert.', onYes: () => { abortExperiment(); exit(); } });
    }
  }

  /* --- Start --- */

  if (resume) {
    rec = resume.record;
    nextDueAt = resume.nextDueAt || null;
    rec.notes.push(`Durchführung nach Unterbrechung fortgesetzt (${fmtDateTime(Date.now())})`);
    if (resume.phase === 'wait' && !nextDueAt) nextDueAt = Date.now();
    setPhase(resume.phase);
  } else {
    setPhase('code');
  }
}

/* ---------- Eingabe des Probandencodes: ein Kästchen pro Zeichen ---------- */

function codeBoxes(len, onChange) {
  const inputs = [];
  const el = h('div', { class: 'code-boxes', style: `--n:${len}` });
  const clean = s => [...s.toUpperCase()].filter(c => /[\p{L}\p{N}]/u.test(c));
  for (let i = 0; i < len; i++) {
    const inp = h('input', {
      class: 'code-box', type: 'text', inputmode: 'text', autocomplete: 'off', autocorrect: 'off',
      autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: i === len - 1 ? 'done' : 'next', 'aria-label': `Zeichen ${i + 1} von ${len}`,
    });
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('input', () => {
      let chars = clean(inp.value);
      const prev = inp.dataset.prev || '';
      // Wurde in ein bereits gefülltes Kästchen getippt, gilt nur das neue Zeichen
      if (chars.length === 2 && prev && (chars[0] === prev || chars[1] === prev)) chars = [chars[0] === prev ? chars[1] : chars[0]];
      if (!chars.length) { inp.value = ''; inp.dataset.prev = ''; onChange(); return; }
      let j = i;
      for (const c of chars) { if (j >= len) break; inputs[j].value = c; inputs[j].dataset.prev = c; j++; }
      onChange();
      if (j < len) inputs[j].focus();
      else inputs[len - 1].blur();
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !inp.value && i > 0) { e.preventDefault(); inputs[i - 1].value = ''; inputs[i - 1].dataset.prev = ''; inputs[i - 1].focus(); onChange(); }
      else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); inputs[i - 1].focus(); }
      else if (e.key === 'ArrowRight' && i < len - 1) { e.preventDefault(); inputs[i + 1].focus(); }
    });
    inputs.push(inp);
    el.append(inp);
  }
  return {
    el,
    value: () => inputs.map(x => x.value).join(''),
    focus: () => { const firstEmpty = inputs.find(x => !x.value) || inputs[0]; firstEmpty.focus(); },
  };
}
