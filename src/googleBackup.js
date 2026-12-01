import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { quiet } from './errorLog';
import NativeTools from '../modules/native-tools';
import { loadAll, assemble } from './storeCore';
import { buildFullBackup, BACKUP_SECTIONS } from './backup';
import { readAttachmentAsBase64 } from './attachments';
import { sealWhole } from './cloudBackup';
import { appExtras } from './appExtras';
import { makeSerial, withTimeout } from './serialQueue';
import { worthBackup } from './autoBackupCore';
import { normaliseGoogle, googleDue, googleBackupName, newestFirst, toDelete, googleWords, keepOf, isAuthRefused, downloadComplete, restoreTempName, DOWNLOAD_CUT, isDriveFull, makeRoomFor, makeRoomHard } from './googleBackupCore';
import { withRingLog } from './backupMoreCore';
import { getAlarmHistory } from './tracker';

/**
 * Google Drive backup, like WhatsApp. The person connects their Google account once; the app then keeps one backup (and the one
 * before it) in its own hidden folder of THEIR Google Drive ("app data": no one sees it in Drive, and the app sees nothing
 * else of their Drive), makes a new one every day by itself, and after the app is installed again finds it by itself.
 *
 * Each backup is the whole app in one file - records, photos and PDFs, the Scanner's PDFs, the saved logins - locked with the
 * account key like every backup file, so it opens only after signing in with the same email. Google's access comes from the
 * phone's own Google sign-in (NativeTools.driveAuthorize); nothing of it is kept by the app or put in a backup.
 */
const KEY = 'MPT_GDRIVE_V1';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const CALL_MS = 60 * 1000;
const RUN_MS = 30 * 60 * 1000;

const serial = makeSerial(30000, 'google backup settings');
const listeners = new Set();
export const onGoogleChanged = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Whether this build can use Google Drive (the native part came with it). */
export const googleAvailable = () => !!NativeTools?.driveAuthorize;

export async function loadGoogleCfg() {
  try { const raw = await AsyncStorage.getItem(KEY); return normaliseGoogle(raw ? JSON.parse(raw) : null); } catch (e) { quiet('googleBackup')(e); return normaliseGoogle(null); }
}
export const changeGoogleCfg = (patch) => serial(async () => {
  const next = normaliseGoogle(patch(await loadGoogleCfg()));
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((f) => { try { f(next); } catch { /* a listener's problem stays its own */ } });
  return next;
});

/** A Google access token. `interactive`: Google may show its account and permission screen (the person asked). */
async function token(interactive) {
  if (!googleAvailable()) throw new Error('This app version cannot use Google Drive yet. Update the app from the Play Store.');
  try {
    const r = await NativeTools.driveAuthorize(!!interactive);
    if (!r?.token) throw new Error('Google gave no access to Drive');
    return r.token;
  } catch (e) {
    const err = new Error(googleWords(e));
    err.code = e?.code;
    throw err;
  }
}

async function call(url, init = {}, ms = CALL_MS) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      let msg = body;
      try { msg = JSON.parse(body)?.error?.message || body; } catch { /* plain text */ }
      throw new Error(googleWords(new Error(`Google Drive answered ${res.status}: ${String(msg).slice(0, 200)}`)));
    }
    return res;
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error('Google Drive did not answer in time. Check the internet and try again.');
    throw e;
  } finally { clearTimeout(timer); }
}

/** Throws away the app's Google Drive access so the next interactive request makes a new token. False when this build cannot or Google refuses. */
async function resetGoogleAccess() {
  if (!NativeTools?.driveReset) return false;
  try { await NativeTools.driveReset(); return true; } catch (e) { quiet('googleBackup')(e); return false; }
}

/** This app's backups in the person's Drive, newest first: [{ id, name, size, modifiedTime }]. */
async function listFiles(tok) {
  const q = new URLSearchParams({ spaces: 'appDataFolder', fields: 'files(id,name,size,modifiedTime)', pageSize: '100', orderBy: 'modifiedTime desc' });
  const res = await call(`${API}/files?${q}`, { headers: { Authorization: `Bearer ${tok}` } });
  const body = await res.json();
  return newestFirst(body.files || []);
}

/** Connects Google Drive (Google asks the person once) and switches the daily backup on. Returns the backups already there. */
export async function connectGoogle() {
  let files;
  try { files = await listFiles(await token(true)); } catch (e) {
    if (!isAuthRefused(e) || !(await resetGoogleAccess())) throw e;
    files = await listFiles(await token(true));            // Google shows its permission screen again and makes a new token
  }
  await changeGoogleCfg((c) => ({ ...c, on: true, lastError: '' }));
  return files;
}

/** Switches the daily backup off here (the backups stay in Drive; connecting again finds them). */
export const disconnectGoogle = () => changeGoogleCfg((c) => ({ ...c, on: false }));

/** The backups in the person's Drive, newest first ({ id, name, size, modifiedTime }); throws with plain words when Drive cannot be read. */
export async function listGoogleBackups(interactive = false) {
  return listFiles(await token(interactive));
}

/** The newest backup in Drive, or null. `interactive`: may ask the person (a new phone). */
export async function findGoogleBackup(interactive = false) {
  const files = await listFiles(await token(interactive));
  return files[0] || null;
}

/**
 * The whole app as one locked file in the cache folder: { uri, size }; null when there is nothing of the person's own yet and
 * `onlyIfWorth` (the daily run): an empty backup would push a real one out of Drive (a new phone that started fresh).
 */
async function writeBackupFile(onProgress, onlyIfWorth = false) {
  const { core, slices } = await loadAll();
  const db = assemble(core, slices || {});
  const all = { ...db, alarms: withRingLog(db.alarms, await getAlarmHistory().catch(() => [])) };
  onProgress?.(0.05, 'Reading your data');
  const payload = await buildFullBackup(all, readAttachmentAsBase64, BACKUP_SECTIONS, appExtras);
  if (onlyIfWorth && !worthBackup(payload)) return null;
  const uri = `${FileSystem.cacheDirectory}${googleBackupName()}`;
  let first = true;
  const write = async (chunk) => { await FileSystem.writeAsStringAsync(uri, chunk, { encoding: 'utf8', append: !first }); first = false; };
  onProgress?.(0.3, 'Locking your backup');
  const text = await sealWhole(payload, write, undefined, { volumeBytes: Infinity });
  if (typeof text === 'string') await FileSystem.writeAsStringAsync(uri, text, { encoding: 'utf8' });
  const info = await FileSystem.getInfoAsync(uri);
  return { uri, size: info?.size || 0 };
}

/** Sends a file to the hidden folder: a resumable upload, the file itself sent by the phone (never held in memory). */
async function uploadFile(tok, uri, name) {
  const start = await call(`${UPLOAD}/files?uploadType=resumable`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify({ name, parents: ['appDataFolder'] }),
  });
  const where = start.headers.get('Location') || start.headers.get('location');
  if (!where) throw new Error('Google Drive did not start the upload. Try again.');
  const res = await FileSystem.uploadAsync(where, uri, { httpMethod: 'PUT', uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers: { 'Content-Type': 'application/json' } });
  if (res.status < 200 || res.status >= 300) throw new Error(googleWords(new Error(`Google Drive answered ${res.status}: ${String(res.body || '').slice(0, 200)}`)));
}

let running = null;
/**
 * Makes a backup in Google Drive now. `interactive`: the person asked (Google may ask them to connect). Calls made while one
 * runs share it. Returns { ok, size } or throws with plain words; the result is kept for the Settings line.
 */
export function googleBackupNow({ interactive = false, onProgress, onlyIfWorth = false } = {}) {
  if (!running) {
    running = withTimeout((async () => {
      await changeGoogleCfg((c) => ({ ...c, lastTryAt: new Date().toISOString() }));
      // Google's saved sign-in is sometimes refused (401): ask Google again after a short wait. If it is still refused and the person asked
      // for this backup, throw Google's access away (a screen asks them to allow Drive again) so Google makes a brand-new token.
      for (let attempt = 1; ; attempt++) {
        try { return await runOnce(); } catch (e) {
          if (!isAuthRefused(e)) throw e;
          if (attempt === 1) { await new Promise((r) => setTimeout(r, 1500)); continue; }
          if (attempt === 2 && interactive && (await resetGoogleAccess())) continue;
          throw e;
        }
      }
    })(), RUN_MS, 'Google Drive backup').finally(() => { running = null; });
  }
  return running;

  async function runOnce() {
      let file = null;
      try {
        const tok = await token(interactive);
        file = await writeBackupFile(onProgress, onlyIfWorth);
        if (!file) return { ok: false, skipped: true };
        onProgress?.(0.6, 'Uploading to Google Drive');
        const name = file.uri.split('/').pop();
        // Room first: Drive used to hold every older copy plus the new one while it uploaded, and failed with "full" when it was nearly full.
        // The copies past the number kept (less one, for the new file) go before the upload; they were going anyway.
        const removeOld = async (list) => { for (const old of list) await call(`${API}/files/${old.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } }); };
        try { await removeOld(makeRoomFor(await listFiles(tok), keepOf(await loadGoogleCfg()))); } catch (e) { quiet('googleBackup')(e); }
        try { await uploadFile(tok, file.uri, name); }
        catch (e) {
          if (!isDriveFull(e)) throw e;
          // Still full: remove all older copies but the newest one (a good backup always stays), then try once more.
          await removeOld(makeRoomHard(await listFiles(tok)));
          await uploadFile(tok, file.uri, name);
        }
        onProgress?.(0.95, 'Tidying old backups');
        try {
          const keep = keepOf(await loadGoogleCfg());
          for (const old of toDelete(await listFiles(tok), keep)) await call(`${API}/files/${old.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } });
        } catch (e) { quiet('googleBackup')(e); }       // an old copy left behind is no failure
        await changeGoogleCfg((c) => ({ ...c, on: true, lastAt: new Date().toISOString(), lastSize: file.size, lastError: '' }));
        onProgress?.(1, 'Done');
        return { ok: true, size: file.size };
      } catch (e) {
        await changeGoogleCfg((c) => ({ ...c, lastError: String(e?.message || e) })).catch(quiet('googleBackup'));
        throw e;
      } finally {
        if (file?.uri) FileSystem.deleteAsync(file.uri, { idempotent: true }).catch(quiet('googleBackup'));
      }
  }
}

/** The daily backup, when due (the app opening, the background task). Never shows a Google screen. */
export async function googleBackupIfDue() {
  const cfg = await loadGoogleCfg();
  if (!googleDue(cfg) || !googleAvailable()) return null;
  try { return await googleBackupNow({ interactive: false, onlyIfWorth: true }); } catch (e) { quiet('googleBackup')(e); return null; }
}

/**
 * Downloads a backup from Drive and returns its text (to open like any backup file). Each download has a temporary file of its own (two
 * restores of one backup used to share one, and the first to finish deleted it under the other), and the file is checked to be as big
 * as Drive says the backup is: a download cut short is tried once more, then reported in plain words instead of opened half-read.
 */
export async function downloadGoogleBackup(file, interactive = true) {
  const tok = await token(interactive);
  let expected = Number(file?.size) || 0;
  if (!expected) {
    try { const r = await call(`${API}/files/${file.id}?fields=size`, { headers: { Authorization: `Bearer ${tok}` } }); expected = Number((await r.json())?.size) || 0; } catch (e) { quiet('googleBackup')(e); }
  }
  for (let attempt = 1; attempt <= 2; attempt++) {
    const uri = `${FileSystem.cacheDirectory}${restoreTempName()}`;
    try {
      const res = await FileSystem.downloadAsync(`${API}/files/${file.id}?alt=media`, uri, { headers: { Authorization: `Bearer ${tok}` } });
      if (res.status < 200 || res.status >= 300) throw new Error(googleWords(new Error(`Google Drive answered ${res.status}`)));
      const info = await FileSystem.getInfoAsync(uri);
      if (!downloadComplete(info?.size, expected)) {
        if (attempt < 2) continue;
        throw new Error(DOWNLOAD_CUT);
      }
      return await FileSystem.readAsStringAsync(uri, { encoding: 'utf8' });
    } finally {
      FileSystem.deleteAsync(uri, { idempotent: true }).catch(quiet('googleBackup'));
    }
  }
  throw new Error(DOWNLOAD_CUT);
}

/**
 * Sends one backup text (the whole-app file made by src/autoBackup.js) to the app's hidden folder in the person's Google Drive, then checks Drive
 * holds a file of exactly that size before older copies are removed. Returns { ok, size, name }; throws with plain words.
 */
export async function googleUploadText(text, { interactive = false, keep } = {}) {
  const name = googleBackupName();
  const uri = `${FileSystem.cacheDirectory}${name}`;
  try {
    await changeGoogleCfg((c) => ({ ...c, lastTryAt: new Date().toISOString() }));
    const tok = await token(interactive);
    await FileSystem.writeAsStringAsync(uri, text, { encoding: 'utf8' });
    const size = (await FileSystem.getInfoAsync(uri))?.size || 0;
    const keepN = keep || keepOf(await loadGoogleCfg());
    const removeOld = async (list) => { for (const old of list) await call(`${API}/files/${old.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } }); };
    try { await removeOld(makeRoomFor(await listFiles(tok), keepN)); } catch (e) { quiet('googleBackup')(e); }
    try { await uploadFile(tok, uri, name); } catch (e) {
      if (!isDriveFull(e)) throw e;
      await removeOld(makeRoomHard(await listFiles(tok)));
      await uploadFile(tok, uri, name);
    }
    const there = (await listFiles(tok)).find((f) => f.name === name);
    if (!there || (Number(there.size) > 0 && Number(there.size) !== size)) throw new Error('Google Drive did not keep the whole file, so older backups were left as they are. Try again.');
    try { for (const old of toDelete(await listFiles(tok), keepN)) await call(`${API}/files/${old.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } }); } catch (e) { quiet('googleBackup')(e); }
    await changeGoogleCfg((c) => ({ ...c, on: true, lastAt: new Date().toISOString(), lastSize: size, lastError: '' }));
    return { ok: true, size, name };
  } catch (e) {
    await changeGoogleCfg((c) => ({ ...c, lastError: String(e?.message || e) })).catch(quiet('googleBackup'));
    throw e;
  } finally { FileSystem.deleteAsync(uri, { idempotent: true }).catch(quiet('googleBackup')); }
}
