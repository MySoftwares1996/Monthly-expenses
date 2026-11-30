/**
 * Google Drive backup, like WhatsApp: one backup file at a time in the app's own hidden folder of the person's Google Drive
 * ("app data"), made by itself every day and found by itself after the app is installed again. Pure parts, tested
 * (tests/suites/google-backup.mjs); the Drive calls are in src/googleBackup.js.
 */
const p2 = (n) => String(n).padStart(2, '0');
export const GOOGLE_PREFIX = 'monthly-expenses-gdrive-';
/** This run's file name (the phone's own date and time), so a new file never overwrites the last good one. */
export const googleBackupName = (d = new Date()) => `${GOOGLE_PREFIX}${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.json`;
const NAME_RE = /^monthly-expenses-gdrive-\d{4}-\d{2}-\d{2}-\d{6}\.json$/;
export const isGoogleBackupName = (n) => NAME_RE.test(String(n || ''));

/** How many backups stay in Drive: the person chooses (at least 5, so the five shown under "Recent backups" really are there); 7 unless changed. */
export const KEEP_CHOICES = [5, 7, 10, 14];
export const GOOGLE_KEEP = 7;
export const RECENT_SHOWN = 5;
export const keepOf = (cfg) => (KEEP_CHOICES.includes(Number(cfg?.keep)) ? Number(cfg.keep) : GOOGLE_KEEP);
export const DAY_MS = 24 * 60 * 60 * 1000;

/** The settings: { on, keep, lastAt, lastSize, lastError, lastTryAt } with anything missing or damaged at its default. */
export function normaliseGoogle(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const iso = (v) => (v && Number.isFinite(new Date(v).getTime()) ? String(v) : null);
  return { on: r.on === true, keep: KEEP_CHOICES.includes(Number(r.keep)) ? Number(r.keep) : GOOGLE_KEEP, lastAt: iso(r.lastAt), lastTryAt: iso(r.lastTryAt), lastSize: Number(r.lastSize) > 0 ? Number(r.lastSize) : 0, lastError: r.lastError ? String(r.lastError).slice(0, 300) : '' };
}

/** A daily backup is due: on, and none made (or tried) in the last day. A failed try waits 3 hours before the next. */
export function googleDue(cfg, now = Date.now()) {
  if (!cfg?.on) return false;
  const last = cfg.lastAt ? new Date(cfg.lastAt).getTime() : 0;
  const tried = cfg.lastTryAt ? new Date(cfg.lastTryAt).getTime() : 0;
  if (now - last < DAY_MS) return false;
  return !(tried > last && now - tried < 3 * 60 * 60 * 1000);
}

/** Drive's file list, newest first, only this app's backups ({ id, name, size, modifiedTime }). */
export function newestFirst(files) {
  return (files || []).filter((f) => f?.id && isGoogleBackupName(f.name))
    .sort((a, b) => (a.name < b.name ? 1 : a.name > b.name ? -1 : 0));
}

/** The files to delete after a new backup: all but the newest `keep` (the new one is among them). */
export const toDelete = (files, keep = GOOGLE_KEEP) => newestFirst(files).slice(keep);

/** A size in words: "12.4 MB". */
export function sizeText(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024 * 1024) return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

/** The date in a backup's name as a Date (its own local time), or null. */
export function dateOfName(name) {
  const m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})\.json$/.exec(String(name || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
}

export const DRIVE_FULL = 'Your Google Drive is full. Free some space in Google Drive, then back up again.';
export const DRIVE_BUSY = 'Google Drive is busy right now. The backup will try again by itself.';
/** Whether an error is Drive being out of room (the backup then makes room by removing its own older copies and tries once more). */
export const isDriveFull = (e) => String(e?.message || e || '').includes(DRIVE_FULL);

/**
 * The older copies to remove BEFORE a new backup is uploaded, so Drive never has to hold `keep` copies plus the new one: all but the
 * newest `keep - 1` (the new file makes `keep`). These are the same copies that would be removed after the upload anyway.
 */
export const makeRoomFor = (files, keep = GOOGLE_KEEP) => newestFirst(files).slice(Math.max(1, keep - 1));

/** When Drive is still full: every copy but the newest one, so there is room for the new file and a good backup is always left. */
export const makeRoomHard = (files) => newestFirst(files).slice(1);

/** A Google refusal in plain words. */
/** Google refused the saved sign-in: Drive answered 401 / "invalid authentication credentials", or the token was not an OAuth 2 access token. */
export const AUTH_REFUSED = 'Google did not accept the saved sign-in (error 401). Tap Back up now once more; if it fails again, open Settings > Backup and tap Connect Google Drive to sign in again.';
export const isAuthRefused = (e) => /answered 401\b|invalid authentication credentials|Expected OAuth 2 access token|UNAUTHENTICATED|^\s*401\b/i.test(String(e?.message || e || '')) || String(e?.message || e || '') === AUTH_REFUSED;

export function googleWords(e) {
  const code = String(e?.code || '');
  const msg = String(e?.message || e || '');
  if (code === 'E_DRIVE_CANCELLED' || /cancel/i.test(msg)) return 'Google Drive was not connected.';
  if (isAuthRefused(e)) return AUTH_REFUSED;
  if (code === 'E_DRIVE_CONSENT') return 'Google Drive needs to be connected again: open Settings > Backup and tap Connect Google Drive.';
  // Too many requests is not a full Drive: it clears by itself, so the person is told to wait, not to delete things.
  if (/rateLimitExceeded|userRateLimitExceeded|Quota exceeded for quota metric|too many requests|\b429\b/i.test(msg)) return DRIVE_BUSY;
  if (/storageQuotaExceeded|storage quota|not enough storage|insufficient storage/i.test(msg)) return DRIVE_FULL;
  if (/network|internet|timed? ?out|failed to connect/i.test(msg)) return 'No internet connection. The backup is made when the phone is online.';
  if (/DEVELOPER_ERROR|\b10\b:|not set up|unregistered/i.test(msg)) return 'Google Drive is not set up for this app yet. Please tell the app owner.';
  return msg || 'Google Drive did not work. Try again.';
}

/** The backups listed under "Recent backups": newest first, at most 5, each { id, name, size, at (Date) }. */
export function recentBackups(files, n = RECENT_SHOWN) {
  return newestFirst(files).slice(0, n).map((f) => ({ id: f.id, name: f.name, size: Number(f.size) || 0, at: dateOfName(f.name) || (f.modifiedTime ? new Date(f.modifiedTime) : null) }));
}

/** "6 Nov, 11:10 pm", for a backup row. */
export const backupWhen = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/** The question asked before restoring one backup. */
export const RESTORE_ASK = 'Restore the backup of {when}? This adds its data to this phone; nothing already here is deleted.';
export const restoreAsk = (when) => RESTORE_ASK.replace('{when}', when);

/**
 * Whether a downloaded backup is whole: its size on the phone is the size Drive gave for it (when Drive gave one). A download cut
 * off by the network (or by a second restore of the same backup) is shorter, and opening it failed with "Unexpected end of input".
 */
export function downloadComplete(gotBytes, expectedBytes) {
  const want = Number(expectedBytes);
  const got = Number(gotBytes);
  if (!(got > 0)) return false;
  return !(want > 0) || got === want;
}

/** A temporary name of its own for each download, so two restores at once never share (and delete) one file. Holds no user data. */
export const restoreTempName = (now = Date.now(), rnd = Math.random()) => `restore-${now}-${Math.floor(rnd * 1e9).toString(36)}.json`;

export const DOWNLOAD_CUT = 'The backup did not download completely. Check your connection and tap Restore again.';
