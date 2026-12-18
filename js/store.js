// Datenhaltung im Gerätespeicher (localStorage). Jeder Datensatz wird einzeln gespeichert,
// damit bei jeder Antwort nur wenig geschrieben werden muss und nichts verloren geht.

import { uid, clone, pad2 } from './util.js';

// Versionsnummer eines Projekts: Zeitpunkt der letzten inhaltlichen Änderung als YYMMDD-HHMM
export function versionStamp(ts = Date.now()) {
  const d = new Date(ts);
  return `${String(d.getFullYear()).slice(2)}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`;
}

const PKEY = 'iv.projects.v1';
const RPRE = 'iv.rec.';
const AKEY = 'iv.active';

export const QKEYS = ['pre', 'interim', 'post', 'followup'];
export const QLABEL = { pre: 'Prä-Fragebogen', interim: 'Interims-Fragebogen', post: 'Post-Fragebogen', followup: 'Follow-up-Fragebogen' };
export const QSHORT = { pre: 'Prä', interim: 'Interim', post: 'Post', followup: 'Follow-up' };
export const QPREFIX = { pre: 'PRE', interim: 'INT', post: 'POST', followup: 'FU' };

let projects = [];
const records = new Map();
let errorHandler = e => alert('Speichern fehlgeschlagen: ' + e.message);

export function onStorageError(fn) { errorHandler = fn; }

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    errorHandler(e);
    return false;
  }
}

export function loadAll() {
  try { projects = JSON.parse(localStorage.getItem(PKEY) || '[]'); } catch { projects = []; }
  projects.forEach(normalizeProject);
  records.clear();
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(RPRE)) continue;
    try {
      const r = JSON.parse(localStorage.getItem(k));
      if (r && r.id) records.set(r.id, r);
    } catch { /* beschädigter Eintrag wird übersprungen */ }
  }
}

/* ---------- Projekte ---------- */

function normalizeProject(p) {
  p.name ??= '';
  p.createdAt ??= Date.now();
  p.updatedAt ??= p.createdAt;
  p.version ??= versionStamp(p.updatedAt);
  p.codeText ??= '';
  p.codeLength ??= null;
  p.intervalSec ??= null;
  p.emotion ??= { enabled: false, negLabel: 'Starke negative Emotion', posLabel: 'Starke positive Emotion' };
  p.waitText ??= '';
  p.q ??= {};
  for (const k of QKEYS) {
    p.q[k] ??= { name: '', blocks: [] };
    p.q[k].name ??= '';
    p.q[k].blocks ??= [];
  }
  return p;
}

export function projectList() { return projects.slice().sort((a, b) => b.createdAt - a.createdAt); }
export function getProject(id) { return projects.find(p => p.id === id) || null; }
export function isStored(p) { return projects.includes(p); }

// Projektnamen sind eindeutig (ohne Beachtung der Groß-/Kleinschreibung) und nach dem Anlegen unveränderlich.
export function nameTaken(name, exceptId = null) {
  const n = String(name).trim().toLowerCase();
  return projects.some(p => p.id !== exceptId && p.name.trim().toLowerCase() === n);
}

export function createProject(name) {
  const p = normalizeProject({ id: uid(), name: String(name).trim(), createdAt: Date.now() });
  projects.push(p);
  saveProjects();
  return p;
}

// Speichert ein Projekt nach einer inhaltlichen Änderung und setzt dabei die Versionsnummer neu.
export function upsertProject(p) {
  p.updatedAt = Date.now();
  p.version = versionStamp(p.updatedAt);
  if (!projects.includes(p)) projects.push(p);
  saveProjects();
}

export function saveProjects() { return write(PKEY, projects); }

// Kopie eines Projekts (ohne Daten) unter neuem Namen; die Kopie erhält eine neue Versionsnummer.
export function duplicateProject(p, name) {
  const c = clone(p);
  c.id = uid();
  c.name = String(name).trim();
  c.createdAt = c.updatedAt = Date.now();
  c.version = versionStamp(c.updatedAt);
  projects.push(normalizeProject(c));
  saveProjects();
  return c;
}

export function deleteProject(p) {
  projects = projects.filter(x => x.id !== p.id);
  saveProjects();
  for (const r of recordsOf(p.id)) {
    records.delete(r.id);
    localStorage.removeItem(RPRE + r.id);
  }
}

/* ---------- Datensätze ---------- */

export function recordsOf(projectId) {
  return [...records.values()].filter(r => r.projectId === projectId).sort((a, b) => a.createdAt - b.createdAt);
}
export function getRecord(id) { return records.get(id) || null; }
export function saveRecord(r) {
  r.updatedAt = Date.now();
  records.set(r.id, r);
  return write(RPRE + r.id, r);
}

/* ---------- Laufende Durchführung (für Wiederaufnahme nach Absturz) ---------- */

export function getActive() { try { return JSON.parse(localStorage.getItem(AKEY) || 'null'); } catch { return null; } }
export function setActive(a) { if (a) write(AKEY, a); else localStorage.removeItem(AKEY); }

/* ---------- Status ---------- */

const hasBlocks = q => q.blocks.length > 0;

export function projectParts(p) {
  return [
    { key: 'codeText', label: 'Code-Text', ok: !!p.codeText.trim() },
    { key: 'codeLength', label: 'Stellen', ok: p.codeLength >= 1 },
    { key: 'pre', label: 'Prä', ok: hasBlocks(p.q.pre) },
    { key: 'interim', label: 'Interim', ok: hasBlocks(p.q.interim) },
    { key: 'interval', label: 'Abstand', ok: p.intervalSec > 0 },
    { key: 'post', label: 'Post', ok: hasBlocks(p.q.post) },
    { key: 'followup', label: 'Follow-up', ok: hasBlocks(p.q.followup) },
  ];
}

export function experimentMissing(p) {
  const m = [];
  if (!(p.codeLength >= 1)) m.push('Stellenanzahl');
  if (!hasBlocks(p.q.pre)) m.push('Prä');
  if (!hasBlocks(p.q.interim)) m.push('Interim');
  if (!(p.intervalSec > 0)) m.push('Zeitabstand');
  if (!hasBlocks(p.q.post)) m.push('Post');
  return m;
}

export function followupMissing(p) {
  const m = [];
  if (!(p.codeLength >= 1)) m.push('Stellenanzahl');
  if (!hasBlocks(p.q.followup)) m.push('Follow-up-Fragebogen');
  return m;
}

export const followupDone = r => !!(r.followup && r.followup.status === 'completed');

export function runStats(p) {
  const recs = recordsOf(p.id);
  const exp = recs.filter(r => r.experiment);
  return {
    total: recs.length,
    expCount: exp.length,
    expAborted: exp.filter(r => r.experiment.status === 'aborted').length,
    fuDone: recs.filter(followupDone).length,
  };
}

/* ---------- Projektdateien ---------- */

export function projectFile(p, withData) {
  return { app: 'intervallbefragung', kind: 'project', version: 1, exportedAt: new Date().toISOString(), project: p, records: withData ? recordsOf(p.id) : [] };
}

export const isProjectFile = obj => !!(obj && obj.app === 'intervallbefragung' && obj.kind === 'project' && obj.project && obj.project.id);
export const isBackupFile = obj => !!(obj && obj.app === 'intervallbefragung' && Array.isArray(obj.projects));

// Prüft, wie sich eine Projektdatei zum Bestand verhält:
//  'new'      – Projekt noch nicht vorhanden
//  'same'     – dasselbe Projekt in derselben Version vorhanden
//  'update'   – dasselbe Projekt in anderer Version vorhanden
//  'conflict' – ein anderes Projekt trägt bereits diesen Namen
export function importStatus(obj) {
  const src = obj.project;
  const ex = getProject(src.id);
  if (ex) return { kind: ex.version === src.version ? 'same' : 'update', local: ex };
  if (nameTaken(src.name)) return { kind: 'conflict', local: projects.find(p => p.name.trim().toLowerCase() === String(src.name).trim().toLowerCase()) };
  return { kind: 'new', local: null };
}

// Übernimmt Projekt (Name und Versionsnummer unverändert aus der Datei) und führt mitgelieferte
// Datensätze mit vorhandenen zusammen. Vorhandene Daten bleiben erhalten.
export function importProjectFile(obj) {
  if (!isProjectFile(obj)) throw new Error('Die Datei ist keine gültige Projektdatei dieser App.');
  const src = normalizeProject(clone(obj.project));
  const ex = getProject(src.id);
  if (!ex && nameTaken(src.name)) throw new Error(`Es gibt bereits ein anderes Projekt namens „${src.name}“.`);
  if (ex) Object.assign(ex, src);
  else projects.push(src);
  let nr = 0;
  for (const r of obj.records || []) {
    if (!r || !r.id || r.projectId !== src.id) continue;
    const exr = records.get(r.id);
    if (!exr || (r.updatedAt || 0) > (exr.updatedAt || 0)) {
      records.set(r.id, r);
      write(RPRE + r.id, r);
      nr++;
    }
  }
  saveProjects();
  return { project: ex || src, records: nr };
}

/* ---------- Gesamtsicherung ---------- */

export function backup() {
  return { app: 'intervallbefragung', kind: 'backup', version: 1, exportedAt: new Date().toISOString(), projects, records: [...records.values()] };
}

export function importBackup(obj) {
  if (!isBackupFile(obj)) throw new Error('Die Datei ist keine gültige Sicherung dieser App.');
  let np = 0;
  let nr = 0;
  const skipped = [];
  for (const p of obj.projects) {
    if (!p || !p.id) continue;
    const ex = getProject(p.id);
    if (!ex && nameTaken(p.name || '')) { skipped.push(p); continue; }
    if (!ex) { projects.push(normalizeProject(p)); np++; }
    else if ((p.updatedAt || 0) > (ex.updatedAt || 0)) { Object.assign(ex, normalizeProject(p)); np++; }
  }
  saveProjects();
  const skippedIds = new Set(skipped.map(p => p.id));
  for (const r of obj.records || []) {
    if (!r || !r.id || skippedIds.has(r.projectId)) continue;
    const ex = records.get(r.id);
    if (!ex || (r.updatedAt || 0) > (ex.updatedAt || 0)) {
      records.set(r.id, r);
      write(RPRE + r.id, r);
      nr++;
    }
  }
  return { projects: np, records: nr, skipped: skipped.map(p => p.name) };
}
