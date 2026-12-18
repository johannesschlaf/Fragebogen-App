// Einstieg: Startbildschirm, Projektübersicht, Menüs, Import/Export von Projektdateien, Datensicherung

import {
  h, icon, toast, openModal, confirmDialog, alertDialog, promptDialog, popMenu, topbar, fmtDE, fmtDEtime, fmtDate, fmtInterval,
  canShareFiles, downloadFiles, isTouch, isIOS, isStandalone,
} from './util.js';
import * as S from './store.js';
import { renderEditor } from './editor.js';
import { startSession, openPreview, wakeSupported, markInterrupted } from './runner.js';
import { openExportDialog, safeName } from './export.js';

export const APP_VERSION = '1.0.0';
const root = document.getElementById('app');
let installPrompt = null;

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });

/* ---------- Startbildschirm ---------- */

export function showStart() {
  window.scrollTo(0, 0);
  const n = S.projectList().length;
  const tile = (ic, title, desc, onClick) => h('button', { class: 'tile', type: 'button', onClick },
    h('span', { class: 'tile-icon' }, icon(ic, 26)),
    h('span', { class: 'tile-text' }, h('strong', null, title), h('span', null, desc)),
    icon('chevron', 20));

  let install = null;
  if (!isStandalone()) {
    install = h('div', { class: 'note' }, icon('install', 18), h('span', null,
      installPrompt ? 'Für die Nutzung ohne Internet die App auf diesem Gerät installieren.'
        : isIOS() ? 'Für die Nutzung ohne Internet in Safari über „Teilen“ → „Zum Home-Bildschirm“ hinzufügen.'
          : 'Für die Nutzung ohne Internet über das Browsermenü „App installieren“ bzw. „Zum Startbildschirm hinzufügen“ wählen.'),
    installPrompt ? h('button', { class: 'btn btn-sm', type: 'button', onClick: async () => { installPrompt.prompt(); await installPrompt.userChoice.catch(() => {}); installPrompt = null; showStart(); } }, 'Installieren') : null);
  }

  root.replaceChildren(h('main', { class: 'start' },
    h('div', { class: 'start-head' },
      h('div', { class: 'logo' }, icon('clock', 30)),
      h('h1', null, 'Intervallbefragung'),
      h('p', null, 'Zeitgesteuerte Fragebögen für Studien – offline auf dem Gerät')),
    h('div', { class: 'tiles' },
      tile('filePlus', 'Projekterstellung', 'Neues Projekt mit Fragebögen anlegen', newProject),
      tile('list', 'Projektübersicht', n === 1 ? '1 Projekt' : `${n} Projekte`, showOverview)),
    install,
    h('div', { class: 'start-foot' },
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: pickImport }, icon('upload', 16), 'Projektdatei importieren'),
      h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onClick: backupDialog }, icon('database', 16), 'Datensicherung'),
      h('span', { class: 'ver' }, `App-Version ${APP_VERSION}`))));
}

/* ---------- Projektübersicht ---------- */

function chip(kind, ic, label, title) {
  return h('span', { class: 'chip ' + kind, title: title || null }, icon(ic, 14), label);
}

function projectCard(p) {
  const st = S.runStats(p);
  const menuBtn = h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Projektmenü' }, icon('dots', 22));
  menuBtn.addEventListener('click', () => projectMenu(menuBtn, p));

  let fu;
  if (!st.total) fu = chip('idle', 'empty', 'Follow-up', 'Noch keine Probanden');
  else if (st.fuDone >= st.total) fu = chip('ok', 'okFill', `Follow-up ${st.fuDone}/${st.total}`, 'Follow-up für alle Probanden abgeschlossen');
  else if (st.fuDone > 0) fu = chip('warn', 'half', `Follow-up ${st.fuDone}/${st.total}`, 'Follow-up begonnen');
  else fu = chip('idle', 'empty', `Follow-up 0/${st.total}`, 'Follow-up noch nicht begonnen');

  return h('article', { class: 'pcard' },
    h('div', { class: 'pcard-head' },
      h('div', { class: 'pcard-title' },
        h('h2', null, p.name || 'Unbenanntes Projekt'),
        h('div', { class: 'meta' }, `Version ${p.version} · erstellt ${fmtDE(p.createdAt)} · Interim alle ${fmtInterval(p.intervalSec)}`)),
      menuBtn),
    h('div', { class: 'chip-row' }, h('span', { class: 'chip-cap' }, 'Bestandteile'),
      h('div', { class: 'chips' },
        S.projectParts(p).map(x => chip(x.ok ? 'ok' : 'missing', x.ok ? 'okFill' : 'empty', x.label, x.ok ? 'angelegt' : 'fehlt')),
        chip('neutral', 'toggle', p.emotion.enabled ? 'Emotion an' : 'Emotion aus', 'Interims-Emotionsabfrage'))),
    h('div', { class: 'chip-row' }, h('span', { class: 'chip-cap' }, 'Durchführung'),
      h('div', { class: 'chips' },
        st.expCount
          ? chip('run', 'playFill', `Experiment ${st.expCount}`, `${st.expCount} Durchführungen, davon ${st.expAborted} abgebrochen`)
          : chip('idle', 'empty', 'Experiment', 'Noch nicht begonnen'),
        fu)));
}

function legend() {
  return h('div', { class: 'legend' },
    chip('ok', 'okFill', 'angelegt / abgeschlossen'),
    chip('missing', 'empty', 'fehlt / nicht begonnen'),
    chip('run', 'playFill', 'Experiment begonnen'),
    chip('warn', 'half', 'Follow-up teilweise'));
}

export function showOverview() {
  window.scrollTo(0, 0);
  const list = S.projectList();
  root.replaceChildren(
    topbar({
      back: showStart, title: 'Projektübersicht',
      right: h('div', { class: 'topbar-actions' },
        h('button', { class: 'btn btn-sm', type: 'button', onClick: pickImport, title: 'Projektdatei importieren' }, icon('upload', 16), h('span', { class: 'hide-xs' }, 'Importieren')),
        h('button', { class: 'btn btn-primary btn-sm', type: 'button', onClick: newProject }, icon('plus', 16), 'Neu')),
    }),
    h('main', { class: 'wrap' },
      list.length
        ? h('div', { class: 'plist' }, list.map(projectCard))
        : h('div', { class: 'empty big' }, h('p', null, 'Noch keine Projekte vorhanden.'),
          h('button', { class: 'btn btn-primary', type: 'button', onClick: newProject }, icon('plus', 18), 'Projekt erstellen')),
      list.length ? legend() : null));
}

function projectMenu(anchor, p) {
  const em = S.experimentMissing(p);
  const fm = S.followupMissing(p);
  popMenu(anchor, [
    { icon: 'edit', label: 'Bearbeiten', action: () => showEditor(p) },
    { icon: 'play', label: 'Experiment', disabled: em.length > 0, hint: em.length ? 'Fehlt: ' + em.join(', ') : null, action: () => askStart(p, 'experiment') },
    { icon: 'repeat', label: 'Follow-up', disabled: fm.length > 0, hint: fm.length ? 'Fehlt: ' + fm.join(', ') : null, action: () => askStart(p, 'followup') },
    { icon: 'download', label: 'Export', hint: 'Daten als Excel oder CSV', action: () => startExport(p) },
    '-',
    { icon: 'share', label: 'Projektdatei exportieren', hint: 'Zum Übertragen auf andere Geräte', action: () => projectFileDialog(p) },
    { icon: 'copy', label: 'Kopieren', hint: 'Neues Projekt mit gleichem Inhalt', action: () => copyProject(p) },
    { icon: 'trash', label: 'Löschen', danger: true, action: () => removeProject(p) },
  ]);
}

const nameCheck = v => (S.nameTaken(v) ? 'Ein Projekt mit diesem Namen gibt es bereits.' : null);

async function newProject() {
  const name = await promptDialog({
    title: 'Neues Projekt', label: 'Projektname', placeholder: 'z. B. Studie Lernstress WS 26/27', ok: 'Anlegen',
    text: 'Der Projektname kann später nicht mehr geändert werden. Ein Projekt lässt sich aber unter neuem Namen kopieren.',
    validate: nameCheck,
  });
  if (!name) return;
  showEditor(S.createProject(name));
}

async function copyProject(p) {
  const name = await promptDialog({
    title: 'Projekt kopieren', label: 'Name des neuen Projekts', value: `${p.name} (Kopie)`, ok: 'Kopieren',
    text: `Alle Fragebögen und Einstellungen von „${p.name}“ werden übernommen, erhobene Daten nicht. Die Kopie erhält eine eigene Versionsnummer.`,
    validate: nameCheck,
  });
  if (!name) return;
  S.duplicateProject(p, name);
  showOverview();
  toast(`Projekt „${name}“ angelegt.`);
}

async function removeProject(p) {
  const n = S.recordsOf(p.id).length;
  const first = await confirmDialog({
    title: 'Projekt löschen?',
    text: `„${p.name}“ wird mit allen Fragebögen${n ? ` und ${n} Datensätzen` : ''} gelöscht.${n ? '\n\nBitte vorher die Daten exportieren.' : ''}`,
    ok: 'Löschen', danger: true,
  });
  if (!first) return;
  const second = await confirmDialog({
    title: 'Wirklich endgültig löschen?',
    text: `„${p.name}“ kann danach nicht wiederhergestellt werden.${n ? ` ${n} Datensätze gehen verloren.` : ''}`,
    ok: 'Endgültig löschen', danger: true,
  });
  if (!second) return;
  S.deleteProject(p);
  showOverview();
  toast('Projekt gelöscht.');
}

export function showEditor(p, tab) {
  window.scrollTo(0, 0);
  renderEditor(root, p, { onBack: showOverview, onPreview: q => openPreview(q), tab });
}

/* ---------- Durchführung ---------- */

function askStart(p, mode) {
  openModal((card, close) => {
    const start = h('button', { class: 'btn btn-primary', type: 'button' }, 'Starten');
    // Start direkt im Klick, damit Vollbild, Ton und Wachhalten erlaubt sind
    start.addEventListener('click', () => { close(); beginSession(p, mode); });
    card.append(
      h('h3', null, mode === 'experiment' ? 'Durchführung starten?' : 'Follow-up starten?'),
      h('p', null, `${p.name || 'Unbenanntes Projekt'} · Version ${p.version}\n\nAb jetzt wird die Ansicht für Probanden angezeigt. Zum Abbrechen bzw. Beenden 5 Sekunden lang auf die blaue Leiste oben drücken.`),
      wakeSupported() ? null : h('div', { class: 'note warn' }, icon('alert', 18), h('span', null, 'Dieses Gerät bzw. dieser Browser kann die Bildschirmsperre nicht automatisch verhindern. Bitte die automatische Sperre in den Geräteeinstellungen ausschalten.')),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Abbrechen'), start));
  });
}

export function beginSession(p, mode, resume = null) {
  startSession({ project: p, mode, resume, onExit: showOverview });
}

function checkResume() {
  const a = S.getActive();
  if (!a) return;
  const rec = S.getRecord(a.recordId);
  const p = S.getProject(a.projectId);
  if (!rec || !p) { S.setActive(null); return; }
  openModal((card, close) => {
    const cont = h('button', { class: 'btn btn-primary', type: 'button' }, 'Fortsetzen');
    cont.addEventListener('click', () => { close(); beginSession(p, a.mode, { record: rec, phase: a.phase, nextDueAt: a.nextDueAt }); });
    card.append(
      h('div', { class: 'modal-icon warn' }, icon('alert', 26)),
      h('h3', null, 'Unterbrochene Durchführung'),
      h('p', null, `${p.name || 'Unbenanntes Projekt'} · Probandencode ${rec.code}\n${a.mode === 'experiment' ? 'Experiment' : 'Follow-up'}, zuletzt aktiv ${fmtDEtime(rec.updatedAt)}.\n\nDie App wurde während einer Durchführung geschlossen. Soll sie fortgesetzt werden?`),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn', type: 'button', onClick: () => { markInterrupted(rec, a); S.setActive(null); close(); toast('Als abgebrochen gespeichert.'); } }, 'Als abgebrochen speichern'),
        cont));
  }, { dismissable: false });
}

/* ---------- Datenexport ---------- */

async function startExport(p) {
  const recs = S.recordsOf(p.id);
  const open = recs.filter(r => !S.followupDone(r)).length;
  if (recs.length && open) {
    const ok = await confirmDialog({
      title: 'Follow-up unvollständig',
      text: `Für ${open} von ${recs.length} Probanden liegt noch kein abgeschlossenes Follow-up vor.\n\nTrotzdem exportieren?`,
      ok: 'Trotzdem exportieren',
    });
    if (!ok) return;
  }
  openExportDialog(p, recs);
}

/* ---------- Projektdateien ---------- */

function deliver(files, closeFn) {
  if (isTouch() && canShareFiles(files)) {
    navigator.share({ files }).then(closeFn).catch(err => { if (err.name !== 'AbortError') { downloadFiles(files); closeFn(); } });
  } else {
    downloadFiles(files);
    closeFn();
  }
}

function projectFileDialog(p) {
  const n = S.recordsOf(p.id).length;
  openModal((card, close) => {
    const withData = h('input', { type: 'checkbox', disabled: !n });
    const lab = h('label', { class: 'opt' + (n ? '' : ' disabled') }, withData,
      h('span', null, `Erhobene Daten einschließen (${n} Datensätze)`, h('small', null, 'Zum Zusammenführen der Daten mehrerer Geräte. Ohne Haken werden nur Fragebögen und Einstellungen exportiert.')));
    withData.addEventListener('change', () => lab.classList.toggle('sel', withData.checked));
    const make = () => {
      const data = withData.checked;
      const file = new File([JSON.stringify(S.projectFile(p, data), null, 1)],
        `${safeName(p.name)}_v${p.version}${data ? '_mit-Daten' : ''}.json`, { type: 'application/json' });
      deliver([file], close);
    };
    card.append(
      h('h3', null, 'Projektdatei exportieren'),
      h('p', null, `${p.name || 'Unbenanntes Projekt'}\nVersion ${p.version}\n\nDie Projektdatei enthält alle Fragebögen und Einstellungen und kann auf anderen Geräten über „Importieren“ eingelesen werden. Name und Versionsnummer werden dabei unverändert übernommen.`),
      h('div', { class: 'opts compact' }, lab),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn', type: 'button', onClick: close }, 'Abbrechen'),
        h('button', { class: 'btn btn-primary', type: 'button', onClick: make }, icon(isTouch() && navigator.share ? 'share' : 'download', 18), isTouch() && navigator.share ? 'Teilen / Speichern' : 'Herunterladen')));
  });
}

function pickImport() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  input.addEventListener('change', async () => {
    const f = input.files && input.files[0];
    input.remove();
    if (!f) return;
    let obj;
    try { obj = JSON.parse(await f.text()); } catch { alertDialog('Import nicht möglich', 'Die Datei konnte nicht gelesen werden.'); return; }
    if (S.isProjectFile(obj)) importProject(obj);
    else if (S.isBackupFile(obj)) importBackupFile(obj);
    else alertDialog('Import nicht möglich', 'Die Datei ist keine Projektdatei oder Sicherung dieser App.');
  });
  document.body.append(input);
  input.click();
}

// Name und Versionsnummer werden unverändert aus der Datei übernommen.
async function importProject(obj) {
  const src = obj.project;
  const nRec = (obj.records || []).length;
  const st = S.importStatus(obj);
  const finish = () => {
    try {
      const r = S.importProjectFile(obj);
      showOverview();
      toast(`„${r.project.name}“ · Version ${r.project.version} importiert${nRec ? ` · ${r.records} Datensätze übernommen` : ''}.`, 4500);
    } catch (e) { alertDialog('Import fehlgeschlagen', e.message); }
  };
  const fileInfo = `„${src.name}“ · Version ${src.version}${nRec ? `\nDie Datei enthält ${nRec} Datensätze.` : ''}`;

  if (st.kind === 'conflict') {
    alertDialog('Import nicht möglich',
      `${fileInfo}\n\nAuf diesem Gerät gibt es bereits ein anderes Projekt mit diesem Namen (Version ${st.local.version}), das nicht aus derselben Projektdatei stammt. Projektnamen sind eindeutig und können nicht geändert werden.\n\nUm die Datei zu importieren, das vorhandene Projekt vorher exportieren und löschen.`);
    return;
  }
  if (st.kind === 'new') {
    const ok = await confirmDialog({ title: 'Projekt importieren?', text: fileInfo, ok: 'Importieren' });
    if (ok) finish();
    return;
  }
  if (st.kind === 'same') {
    if (!nRec) { alertDialog('Bereits vorhanden', `„${src.name}“ ist in Version ${src.version} bereits auf diesem Gerät vorhanden.`); return; }
    const ok = await confirmDialog({
      title: 'Daten zusammenführen?',
      text: `${fileInfo}\n\nDas Projekt ist in derselben Version bereits vorhanden. Die Datensätze aus der Datei werden ergänzt; vorhandene Daten bleiben erhalten.`,
      ok: 'Zusammenführen',
    });
    if (ok) finish();
    return;
  }
  // andere Version desselben Projekts
  const localNewer = (st.local.version || '') > (src.version || '');
  openModal((card, close) => {
    card.append(
      h('h3', null, 'Andere Version vorhanden'),
      h('p', null, `„${src.name}“ ist auf diesem Gerät in einer anderen Version vorhanden.\n\nAuf diesem Gerät: Version ${st.local.version}\nIn der Datei: Version ${src.version}${nRec ? `\nDie Datei enthält ${nRec} Datensätze.` : ''}`),
      localNewer ? h('div', { class: 'note warn' }, icon('alert', 18), h('span', null, 'Die Version auf diesem Gerät ist neuer als die in der Datei.')) : null,
      h('small', { class: 'hint' }, 'Fragebögen und Einstellungen werden durch die Version aus der Datei ersetzt. Vorhandene Daten bleiben erhalten, Daten aus der Datei werden ergänzt.'),
      h('div', { class: 'modal-actions' },
        h('button', { class: 'btn', type: 'button', onClick: close }, 'Abbrechen'),
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => { close(); finish(); } }, `Version ${src.version} übernehmen`)));
  });
}

async function importBackupFile(obj) {
  const ok = await confirmDialog({
    title: 'Sicherung einspielen?',
    text: `Die Sicherung enthält ${obj.projects.length} Projekte und ${(obj.records || []).length} Datensätze. Vorhandene Daten werden nicht gelöscht; neuere Stände werden übernommen.`,
    ok: 'Einspielen',
  });
  if (!ok) return;
  try {
    const r = S.importBackup(obj);
    showStart();
    toast(`Sicherung eingespielt: ${r.projects} Projekte, ${r.records} Datensätze übernommen.`, 4000);
    if (r.skipped.length) alertDialog('Nicht alle Projekte übernommen', `Folgende Projekte wurden übersprungen, weil es auf diesem Gerät bereits ein anderes Projekt mit gleichem Namen gibt:\n\n${r.skipped.join('\n')}`);
  } catch (e) { alertDialog('Einspielen fehlgeschlagen', e.message); }
}

/* ---------- Datensicherung ---------- */

function backupDialog() {
  openModal((card, close) => {
    const make = () => {
      const f = new File([JSON.stringify(S.backup(), null, 1)], `Intervallbefragung_Sicherung_${fmtDate(Date.now())}.json`, { type: 'application/json' });
      deliver([f], close);
    };
    card.append(
      h('h3', null, 'Datensicherung'),
      h('p', null, 'Alle Projekte und erhobenen Daten liegen nur auf diesem Gerät. Bitte regelmäßig eine Sicherungsdatei erstellen und an einem anderen Ort ablegen.'),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-primary', type: 'button', onClick: make }, icon('download', 18), 'Sicherung aller Projekte erstellen'),
        h('button', { class: 'btn', type: 'button', onClick: () => { close(); pickImport(); } }, icon('upload', 18), 'Sicherung oder Projektdatei einspielen …')),
      h('small', { class: 'hint' }, 'Beim Einspielen werden keine vorhandenen Daten gelöscht.'),
      h('div', { class: 'modal-actions' }, h('button', { class: 'btn', type: 'button', onClick: close }, 'Schließen')));
  });
}

/* ---------- Start ---------- */

function init() {
  S.loadAll();
  S.onStorageError(e => alertDialog('Speichern fehlgeschlagen', `Der Gerätespeicher ist voll oder nicht verfügbar. Bitte umgehend die Daten exportieren.\n\n${e.message}`));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  showStart();
  checkResume();
}

init();
