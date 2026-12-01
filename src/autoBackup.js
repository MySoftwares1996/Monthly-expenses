/**
 * Backup to Google Drive, the phone side (the rules are src/backupSchedule.js, the Drive calls src/googleBackup.js). The whole app is saved as one file in
 * a hidden folder of your own Google Drive (only this app sees it), by itself on a schedule - when the app opens or comes to the front, and by a background
 * run when the phone allows it - and "Back up now" does it at once. The file is checked to be whole before older ones are removed.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { quiet } from './errorLog';
import { buildFullBackup } from './backup';
import { normalisePlan, planDue, fullSections, withIntegrity, DEFAULT_PLAN } from './backupSchedule';
import { loadAll, assemble } from './storeCore';
import { peekDeliveryAnswers } from './deliveryAnswers';

const PLAN_KEY = 'MPT_BACKUP_PLAN_V1';
const TASK = 'MPT_AUTO_BACKUP_TASK';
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

/** The whole-app backup as text, plus what it holds. */
export async function buildBackupText(db) {
  const payload = await buildFullBackup(db, undefined, fullSections(db), { local: packPhoneLocal });
  const full = withIntegrity(payload);
  return { text: JSON.stringify(full), integrity: full.integrity };
}

/** Backs up to Google Drive now. `interactive`: the person asked, so Google may show its permission screen. Records the result in the plan. */
export async function backUpNow(db, { interactive = false } = {}) {
  if (running) return { ok: false, error: 'A backup is already running.' };
  running = true;
  const at = new Date().toISOString();
  try {
    await savePlan({ lastTryAt: at });
    const { text, integrity } = await buildBackupText(db);
    const g = await require('./googleBackup').googleUploadText(text, { interactive, keep: (await loadPlan()).keep });
    await savePlan({ lastOkAt: at, lastDrive: { ok: true, at, name: g.name, bytes: g.size, error: '' } });
    return { ok: true, name: g.name, bytes: g.size, counts: integrity, error: '' };
  } catch (e) {
    const msg = String((e && e.message) || e);
    await savePlan({ lastDrive: { ok: false, at, name: '', bytes: 0, error: msg } });
    return { ok: false, error: msg };
  } finally { running = false; }
}

/** Backs up when the plan says so (called when the app opens or returns to the front, and by the background run). Never shows a Google screen. */
export async function backUpIfDue(db, now = new Date()) {
  const plan = await loadPlan();
  if (!planDue(plan, now)) return null;
  return backUpNow(db, { interactive: false });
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
