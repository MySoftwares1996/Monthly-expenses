/**
 * Backup & restore: the plan for the automatic backup (a folder you choose, how many to keep, how often, at what time), when the next one is
 * due, what the screen says, and the checks that make a backup lose nothing. Pure, tested in tests/suites/backup-plan.mjs. The files, the
 * folder and the schedule are in src/autoBackup.js.
 *
 * A backup is the WHOLE app: every section of the data (not only expenses), the receipt photos inside the file, and the small things the
 * phone keeps outside the data. Its `integrity` lists what it holds; a written file is read back and compared with it before an older
 * copy is removed, and a restore refuses a file that does not match its own list.
 */
import { REMOVED_SECTIONS } from './storeCore';
import { BACKUP_SECTIONS } from './backup';

export const KEEP_CHOICES = [5, 7, 10, 14];
export const EVERY_CHOICES = [{ days: 1, label: 'Every day' }, { days: 3, label: 'Every 3 days' }, { days: 7, label: 'Every week' }, { days: 14, label: 'Every 2 weeks' }, { days: 30, label: 'Every month' }];
export const TIME_CHOICES = ['06:00', '09:00', '12:00', '18:00', '21:00', '23:00'];
export const RETRY_MS = 3 * 3600000;

export const DEFAULT_PLAN = { enabled: true, driveOn: false, keep: 7, everyDays: 1, at: '18:00', lastOkAt: null, lastTryAt: null, lastDrive: null };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ms = (v) => { const n = v ? new Date(v).getTime() : NaN; return Number.isFinite(n) ? n : 0; };

/** A stored plan made safe: every field present, sane values only. */
const place = (v) => (v && typeof v === 'object' ? { ok: v.ok === true, at: v.at || null, name: String(v.name || ''), bytes: Number(v.bytes) || 0, error: v.error ? String(v.error) : '' } : null);
export function normalisePlan(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: r.enabled !== false,
    driveOn: r.driveOn === true,
    keep: KEEP_CHOICES.includes(Number(r.keep)) ? Number(r.keep) : DEFAULT_PLAN.keep,
    everyDays: EVERY_CHOICES.some((f) => f.days === Number(r.everyDays)) ? Number(r.everyDays) : 1,
    at: TIME_RE.test(String(r.at || '')) ? String(r.at) : DEFAULT_PLAN.at,
    lastOkAt: r.lastOkAt || null, lastTryAt: r.lastTryAt || null,
    lastDrive: place(r.lastDrive),
  };
}

const atOn = (day, hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0); };

/** When the next backup is due: the plan's time, `everyDays` after the last good one (today at that time when there is none yet). null when off or no folder. */
export function nextBackupAt(plan, now = new Date()) {
  const p = normalisePlan(plan);
  if (!p.enabled || !p.driveOn) return null;
  const last = ms(p.lastOkAt);
  if (!last) return atOn(now, p.at);
  const d = new Date(last);
  return atOn(new Date(d.getFullYear(), d.getMonth(), d.getDate() + p.everyDays), p.at);
}

/** Whether to back up now: the next time has come, and a failed try is not repeated within RETRY_MS. */
export function planDue(plan, now = new Date()) {
  const next = nextBackupAt(plan, now);
  if (!next || now.getTime() < next.getTime()) return false;
  const tried = ms(plan.lastTryAt);
  const okAt = ms(plan.lastOkAt);
  return !(tried > okAt && now.getTime() - tried < RETRY_MS);
}

const clock = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\bam\b/i, 'am').replace(/\bpm\b/i, 'pm');
/** "Today, 6:00 pm" / "Yesterday, 6:00 pm" / "Tomorrow, ..." / "2 Dec, 6:00 pm". */
export function dayWords(date, now = new Date()) {
  if (!date) return '';
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((a - b) / 86400000);
  const w = diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : diff === 1 ? 'Tomorrow' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${w}, ${clock(date)}`;
}
/** What the Backup & restore screen says: { next, last, latest, status }. */
export function planWords(plan, now = new Date()) {
  const p = normalisePlan(plan);
  const next = nextBackupAt(p, now);
  const lastOk = ms(p.lastOkAt);
  return {
    next: !p.driveOn ? 'Connect Google Drive first' : !p.enabled ? 'Off' : dayWords(next, now),
    last: lastOk ? dayWords(new Date(lastOk), now) : 'Never',
    latest: p.lastDrive && p.lastDrive.ok ? p.lastDrive.name : p.lastOkAt ? '' : 'None yet',
    status: p.lastDrive && !p.lastDrive.ok ? p.lastDrive.error || 'The last Google Drive backup failed' : '',
  };
}

/* ---------- the whole app, and proof that nothing was lost ---------- */

/** Every section of the data to back up: the known ones, plus anything else the data holds (never a removed tool's). */
export function fullSections(db) {
  const extra = Object.keys(db || {}).filter((k) => k !== 'schema' && db[k] !== undefined && !REMOVED_SECTIONS.includes(k) && !BACKUP_SECTIONS.includes(k));
  return [...BACKUP_SECTIONS.filter((k) => db && db[k] !== undefined), ...extra];
}

const len = (v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);
/** What a backup's data holds, counted: the list that goes in `integrity` and is checked again after writing and before restoring. */
export function countsOf(data) {
  const d = data || {};
  const ex = d.expenses || {};
  return {
    sections: Object.keys(d).sort().join(','),
    txns: len(ex.txns), accounts: len(ex.accounts), budgets: len(ex.budgets), settlements: len(ex.settlements), recurring: len(ex.recurring),
    loans: len(d.loans && d.loans.items), deliveryItems: len(d.deliveries && d.deliveries.items), deliveryMarks: len(d.deliveries && d.deliveries.marks), deliveryPaid: len(d.deliveries && d.deliveries.paid),
    dataLength: JSON.stringify(d).length,
  };
}
export const withIntegrity = (payload) => ({ ...payload, full: true, integrity: countsOf(payload.data) });

/** Whether a backup file's data matches its own list. { ok, problem } - a file without a list (an older one) is accepted. */
export function checkIntegrity(backup) {
  if (!backup || !backup.integrity) return { ok: true, problem: '' };
  const now = countsOf(backup.data);
  const want = backup.integrity;
  for (const k of Object.keys(want)) {
    if (now[k] !== want[k]) return { ok: false, problem: `${k}: the file lists ${want[k]} but holds ${now[k]}` };
  }
  return { ok: true, problem: '' };
}

/** What the person is told when Google's permission screen did not finish: what has to exist on Google's side for this app to be allowed in. */
export const SETUP_PACKAGE = 'com.monthlyexpenses.app';
/** The public SHA-1 fingerprint of the key this app's APK is signed with (shown by the "Show signing fingerprint" workflow). */
export const SETUP_SHA1 = '2B:D6:76:29:C6:DD:45:B5:10:6D:46:F3:19:D8:65:74:90:73:35:8D';
export const SETUP_STEPS = [
  'Open console.cloud.google.com and create a project (any name).',
  'Enable the Google Drive API for it (APIs & Services > Library).',
  'OAuth consent screen: choose External, fill the app name and your email, and add your own Gmail as a test user.',
  `Credentials > Create credentials > OAuth client ID > Android. Package name: ${SETUP_PACKAGE}. SHA-1 certificate fingerprint: ${SETUP_SHA1}.`,
  'Wait a few minutes, then tap Connect Google Drive again.',
];
/** Whether an error looks like Google not knowing this app (so the setup steps are shown), as opposed to no internet or a full Drive. */
export const needsGoogleSetup = (msg) => /not connected|not set up|DEVELOPER_ERROR|unregistered|refused|10:|12500|sign.?in/i.test(String(msg || ''));
