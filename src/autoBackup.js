/**
 * Automatic backup, the phone side (the rules are src/backupSchedule.js): a folder you choose (Android's folder picker), a new file there on
 * schedule - made when the app opens or comes to the front, and by a background run when the phone allows it - the newest N kept, and nothing
 * older removed until the new file has been written AND read back whole. "Back up now", "Save a copy" and "Share backup" use the same file.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { quiet } from './errorLog';
import { buildFullBackup } from './backup';
import { autoBackupName, namesToRemove, isAutoBackupName } from './autoBackupCore';
import { placesOf, normalisePlan, planDue, fullSections, withIntegrity, countsOf, DEFAULT_PLAN, fileAttempts, folderNameOf, folderRefusal, isOurBackupName, isDriveFolder, NEED_FIRST_FILE, DRIVE_NOT_USABLE } from './backupSchedule';
import { loadAll, assemble } from './storeCore';
import { peekDeliveryAnswers } from './deliveryAnswers';

const PLAN_KEY = 'MPT_BACKUP_PLAN_V1';
const TASK = 'MPT_AUTO_BACKUP_TASK';
const SAF = FileSystem.StorageAccessFramework;
let running = false;

export async function loadPlan() {
  try { return normalisePlan(JSON.parse((await AsyncStorage.getItem(PLAN_KEY)) || 'null')); } catch (e) { quiet('autoBackup')(e); return { ...DEFAULT_PLAN }; }
}
export async function savePlan(patch) {
  const next = normalisePlan({ ...(await loadPlan()), ...patch });
  await AsyncStorage.setItem(PLAN_KEY, JSON.stringify(next));
  return next;
}

/** The small things the phone keeps outside the data (answers waiting from a Milk & Water notice). */
export async function packPhoneLocal() {
  try { const deliveryAnswers = await peekDeliveryAnswers(); return deliveryAnswers.length ? { deliveryAnswers } : null; } catch (e) { quiet('autoBackup')(e); return null; }
}

/** The whole-app backup as text, plus what it holds (for the read-back check). */
export async function buildBackupText(db) {
  const payload = await buildFullBackup(db, undefined, fullSections(db), { local: packPhoneLocal });
  const full = withIntegrity(payload);
  return { text: JSON.stringify(full), integrity: full.integrity };
}

const nameOfUri = (uri) => { try { return decodeURIComponent(String(uri)).split('/').pop().split(':').pop(); } catch { return String(uri); } };
const withJson = (n) => (/\.json$/i.test(n) ? n : `${n}.json`);

/** The folder's name for the screen, from its address. */
export const folderLabel = folderNameOf;

/** Creates the file and writes it, trying the ways providers accept in turn; throws one readable reason when none works. */
async function createInFolder(folderUri, name, text) {
  let lastErr = null;
  for (const a of fileAttempts(name)) {
    let uri = null;
    try {
      uri = await SAF.createFileAsync(folderUri, a.name, a.mime);
      await SAF.writeAsStringAsync(uri, text, { encoding: 'utf8' });
      return uri;
    } catch (e) {
      lastErr = e;
      if (uri) await SAF.deleteAsync(uri, { idempotent: true }).catch(() => {});
    }
  }
  throw new Error(folderRefusal(folderUri, lastErr && lastErr.message));
}

const LOCAL_COPY = `${FileSystem.documentDirectory || ''}last-backup.json`;

/**
 * When a folder (Google Drive's) will not take a NEW file: the file of this app already in it is written over instead (a file saved there once with
 * "Save the first file to Drive"). A copy of the same text is kept in the app's own storage first, so a write cut short never leaves no good backup.
 */
async function updateExisting(folderUri, text) {
  const all = await SAF.readDirectoryAsync(folderUri);
  const found = all.filter((u) => isOurBackupName(nameOfUri(u))).sort((a, b) => (nameOfUri(a) < nameOfUri(b) ? 1 : -1))[0];
  if (!found) throw new Error(NEED_FIRST_FILE);
  await FileSystem.writeAsStringAsync(LOCAL_COPY, text, { encoding: 'utf8' }).catch(quiet('autoBackup'));
  await SAF.writeAsStringAsync(found, text, { encoding: 'utf8' });
  return found;
}

/** Asks Android for a folder; returns { folderUri, folderName } or null when cancelled. */
export async function pickFolder() {
  const res = await SAF.requestDirectoryPermissionsAsync();
  if (!res.granted) return null;
  // Tested straight away: a Google Drive folder that Android will not even list can never be written to, so it is not saved as the backup folder.
  try { await SAF.readDirectoryAsync(res.directoryUri); } catch (e) { if (isDriveFolder(res.directoryUri)) throw new Error(DRIVE_NOT_USABLE); }
  return { folderUri: res.directoryUri, folderName: folderLabel(res.directoryUri) };
}

/**
 * Writes one backup into `folderUri`, reads it back and compares it with what was meant to be written, and only then removes the older
 * automatic copies beyond `keep`. Returns { ok, name, bytes, counts } or throws with the reason (the older copies are untouched).
 */
export async function writeBackupToFolder(folderUri, db, keep, builtText = null, builtIntegrity = null) {
  const { text, integrity } = builtText ? { text: builtText, integrity: builtIntegrity } : await buildBackupText(db);
  const name = autoBackupName(new Date());
  let uri; let updated = false;
  try { uri = await createInFolder(folderUri, name, text); } catch (createErr) {
    try { uri = await updateExisting(folderUri, text); updated = true; } catch (e) {
      if (e && e.message === NEED_FIRST_FILE) throw e;
      if (isDriveFolder(folderUri)) throw new Error(DRIVE_NOT_USABLE);
      throw new Error(`${createErr.message} ${e && e.message ? `(${String(e.message).slice(0, 120)})` : ''}`.trim());
    }
  }
  const back = await SAF.readAsStringAsync(uri, { encoding: 'utf8' });
  let ok = back.length === text.length;
  if (ok) { try { const c = countsOf(JSON.parse(back).data); ok = Object.keys(integrity).every((k) => c[k] === integrity[k]); } catch { ok = false; } }
  if (!ok) { if (!updated) await SAF.deleteAsync(uri, { idempotent: true }).catch(() => {}); throw new Error(updated ? 'The file in the folder did not read back the same. A whole copy is kept in the app; tap Back up now to try again.' : 'The file written to the folder did not read back the same, so it was discarded. Your earlier backups are untouched.'); }
  // Older automatic copies beyond `keep` go only now.
  try {
    const all = await SAF.readDirectoryAsync(folderUri);
    const byName = new Map(all.map((u) => [withJson(nameOfUri(u)), u]));
    for (const n of namesToRemove([...byName.keys()].filter(isAutoBackupName), keep)) { const u = byName.get(n); if (u) await SAF.deleteAsync(u, { idempotent: true }).catch(quiet('autoBackup')); }
  } catch (e) { quiet('autoBackup')(e); }
  return { ok: true, name: updated ? nameOfUri(uri) : name, bytes: text.length, counts: integrity, updated };
}

/** Runs the backup now (Back up now) or when due, into every place that is on: the folder on this phone and Google Drive. Each place records its own result; one failing never stops the other. */
export async function backUpNow(db, { interactive = false } = {}) {
  if (running) return { ok: false, error: 'A backup is already running.', places: [] };
  running = true;
  const plan = await loadPlan();
  const pl = placesOf(plan);
  const at = new Date().toISOString();
  const result = { ok: false, error: '', counts: null, name: '', places: [], errors: {} };
  try {
    if (!pl.phone && !pl.drive) throw new Error('Choose where to back up first: this phone, Google Drive, or both.');
    await savePlan({ lastTryAt: at });
    const { text, integrity } = await buildBackupText(db);
    result.counts = integrity;
    if (pl.phone) {
      try {
        const r = await writeBackupToFolder(plan.folderUri, db, plan.keep, text, integrity);
        await savePlan({ lastOkAt: at, last: { ok: true, at, name: r.name, bytes: r.bytes, error: '' } });
        result.ok = true; result.name = r.name; result.places.push('phone');
      } catch (e) {
        const msg = /permission|denied|not found|no such/i.test(String(e?.message)) && !/^Google Drive|^Android would|^This Google Drive/.test(String(e?.message)) ? 'The backup folder is no longer available. Choose it again.' : String(e?.message || e);
        await savePlan({ last: { ok: false, at, name: '', bytes: 0, error: msg } });
        result.errors.phone = msg;
      }
    }
    if (pl.drive) {
      try {
        const g = await require('./googleBackup').googleUploadText(text, { interactive, keep: Math.min(14, Math.max(5, plan.keep)) });
        await savePlan({ lastOkAt: at, lastDrive: { ok: true, at, name: g.name, bytes: g.size, error: '' } });
        result.ok = true; result.places.push('drive'); if (!result.name) result.name = g.name;
      } catch (e) {
        const msg = String((e && e.message) || e);
        await savePlan({ lastDrive: { ok: false, at, name: '', bytes: 0, error: msg } });
        result.errors.drive = msg;
      }
    }
    result.error = Object.values(result.errors).join(' ');
    return result;
  } catch (e) {
    return { ...result, ok: false, error: String((e && e.message) || e) };
  } finally { running = false; }
}

/** Backs up when the plan says so (called when the app opens or returns to the front, and by the background run). Never shows a Google screen. */
export async function backUpIfDue(db, now = new Date()) {
  const plan = await loadPlan();
  if (!planDue(plan, now)) return null;
  return backUpNow(db, { interactive: false });
}

/** One backup file saved into a folder picked just now, or shared: the same whole-app file. */
export async function saveCopyToFolder(db) {
  const f = await pickFolder();
  if (!f) return null;
  const { text } = await buildBackupText(db);
  const uri = await createInFolder(f.folderUri, autoBackupName(new Date()).replace(/^monthly-expenses-auto-/, 'monthly-expenses-copy-'), text);
  return { name: nameOfUri(uri), folder: f.folderName };
}
export async function shareBackup(db) {
  const { text } = await buildBackupText(db);
  const uri = (FileSystem.documentDirectory || FileSystem.cacheDirectory) + autoBackupName(new Date()).replace(/^monthly-expenses-auto-/, 'monthly-expenses-backup-');
  await FileSystem.writeAsStringAsync(uri, text, { encoding: 'utf8' });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Save Monthly Expenses backup' });
  return uri;
}

/** The phone-only things of a restored backup (answers waiting from a Milk & Water notice) put back, merged with what is waiting. */
export async function restorePhoneLocal(local) {
  try {
    if (!local || !Array.isArray(local.deliveryAnswers) || !local.deliveryAnswers.length) return 0;
    const { recordDeliveryAnswer } = require('./deliveryAnswers');
    for (const a of local.deliveryAnswers) await recordDeliveryAnswer({ itemId: a.itemId, key: a.key, qty: a.qty });
    return local.deliveryAnswers.length;
  } catch (e) { quiet('autoBackup')(e); return 0; }
}

// The background run: the phone calls it now and then, even with the app closed; it backs up only when the plan says it is due.
if (!TaskManager.isTaskDefined(TASK)) {
  TaskManager.defineTask(TASK, async () => {
    try {
      const { core, slices } = await loadAll();
      if (!core) return BackgroundFetch.BackgroundFetchResult.NoData;
      const r = await backUpIfDue(assemble(core, slices || {}));
      return r && r.ok ? BackgroundFetch.BackgroundFetchResult.NewData : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch (e) { quiet('autoBackup')(e); return BackgroundFetch.BackgroundFetchResult.Failed; }
  });
}
/** Registers the background run once (it stays registered across restarts and reboots). */
export async function ensureBackgroundBackup() {
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK).catch(() => false)) return;
    await BackgroundFetch.registerTaskAsync(TASK, { minimumInterval: 60 * 60, stopOnTerminate: false, startOnBoot: true });
  } catch (e) { quiet('autoBackup')(e); }
}
