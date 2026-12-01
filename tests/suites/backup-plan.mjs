import { normalisePlan, nextBackupAt, planDue, planWords, dayWords, fullSections, countsOf, withIntegrity, checkIntegrity, RETRY_MS, DEFAULT_PLAN } from '../../src/backupSchedule.js';
import { restoreBackup } from '../../src/jsonBackupCore.js';
import { buildBackup } from '../../src/backup.js';
import { DEFAULT_DB } from '../../src/storeCore.js';
import { syncLinkedEntries } from '../../src/links.js';

export async function run({ ck: rawCk, section }) {
  const ck = (cond, msg) => rawCk(msg, cond);   // (condition, message); the runner takes (name, condition)
  section('Backup & restore: plan and zero loss');
  const now = new Date(2026, 11, 1, 9, 43);
  ck(normalisePlan(undefined).keep === 7 && normalisePlan(undefined).at === '18:00' && normalisePlan({ keep: 99, at: 'zz', everyDays: 4 }).keep === 7, 'defaults and repaired values');
  ck(nextBackupAt(DEFAULT_PLAN, now) === null, 'not connected: no next backup');
  const p0 = { ...DEFAULT_PLAN, driveOn: true };
  ck(nextBackupAt(p0, now).getHours() === 18 && nextBackupAt(p0, now).getDate() === 1, 'first one: today at the plan time');
  ck(!planDue(p0, now) && planDue(p0, new Date(2026, 11, 1, 18, 1)), 'due once the time has come');
  const done = { ...p0, lastOkAt: new Date(2026, 10, 30, 18, 0).toISOString() };
  ck(nextBackupAt(done, now).getDate() === 1 && nextBackupAt(done, now).getHours() === 18, 'every day: the day after the last, at the time');
  ck(nextBackupAt({ ...done, everyDays: 7 }, now).getDate() === 7, 'every week: seven days after');
  ck(!planDue({ ...p0, lastOkAt: new Date(2026, 11, 1, 9, 0).toISOString() }, new Date(2026, 11, 1, 18, 30)), 'done this morning: not due again at 6:30 pm');
  const failed = { ...p0, lastTryAt: new Date(2026, 11, 1, 18, 5).toISOString() };
  ck(!planDue(failed, new Date(2026, 11, 1, 18, 30)) && planDue(failed, new Date(2026, 11, 1, 21, 6)), 'a failed try waits three hours');
  ck(planDue({ ...p0, enabled: false }, new Date(2026, 11, 2)) === false, 'off: never due');
  ck(dayWords(new Date(2026, 11, 1, 18, 0), now) === 'Today, 6:00 pm' && dayWords(new Date(2026, 10, 30, 18, 0), now) === 'Yesterday, 6:00 pm', 'Today / Yesterday wording');
  ck(planWords(done, now).last === 'Yesterday, 6:00 pm' && planWords(DEFAULT_PLAN, now).next === 'Connect Google Drive first', 'the screen words');
  ck(normalisePlan({ driveOn: true, lastDrive: { ok: true, at: 'x', name: 'n', bytes: 5 } }).lastDrive.name === 'n' && normalisePlan({}).driveOn === false, 'the connection and the last result are kept');
  ck(planWords({ ...p0, lastDrive: { ok: false, error: 'Google Drive is full' } }, now).status === 'Google Drive is full', 'a Drive failure is worded');
  ck(!('folderUri' in normalisePlan({ folderUri: 'content://x' })), 'the old folder choice is dropped');

  // Zero loss: the whole app goes into the file and comes back as it was.
  const e = (id, over) => ({ id, type: 'spend', isExpense: true, amount: 10, at: '2026-11-10T10:00:00.000Z', category: 'Food', party: 'x', account: 'a', needsReview: false, ...over });
  let db = JSON.parse(JSON.stringify(DEFAULT_DB));
  db.expenses = { ...db.expenses, accounts: [{ id: 'a', name: 'Bank', kind: 'bank', opening: 100 }], txns: [e('1'), e('2', { category: 'Fuel' })], settlements: [], budgets: { '2026-11': 5000 }, retired: { spendCategories: ['Old'] }, budgetCarryOff: true, dupKept: ['k'] };
  db.settings = { ...db.settings, language: 'te', dupKept: ['z'] };
  db.loans = { items: [{ id: 'l1', dir: 'lent', person: 'Ravi', principal: 500, rate: 0, unit: 'month', type: 'simple', start: '2026-11-01', due: '', closed: false, payments: [{ id: 'p', date: '2026-11-05', amount: 100, account: 'a' }], account: 'a' }] };
  db.deliveries = { items: [{ id: 'm', name: 'Milk', qty: 1, price: 45, unit: 'L', days: [0, 1, 2, 3, 4, 5, 6], every: 1, start: '2026-11-01', times: ['06:30'], time: '06:30', remind: true, autoCount: false, boosts: [], prices: [], remindDays: [0, 1, 2, 3, 4, 5, 6] }], marks: { '2026-11-02': { m: { qty: 1, at: 1 } } }, paid: {}, duesFrom: '2026-12' };
  db.profile = { ...db.profile, name: 'Test' };
  db = syncLinkedEntries(db, new Date(2026, 10, 30, 12));
  ck(fullSections(db).includes('expenses') && fullSections(db).includes('loans') && fullSections(db).includes('profile') && fullSections(db).includes('workTracker'), 'every section of the data is included, not only expenses');
  const file = JSON.parse(JSON.stringify(withIntegrity(buildBackup(db, fullSections(db)))));
  ck(file.full === true && file.integrity.txns === db.expenses.txns.length, 'the file lists what it holds');
  const back = restoreBackup(JSON.parse(JSON.stringify(DEFAULT_DB)), file, 'replace');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of ['expenses', 'loans', 'deliveries', 'settings', 'profile']) ck(same(back[k], db[k]), `restored ${k} is exactly what was saved`);
  ck(back.expenses.txns.filter((x) => x.link).length === db.expenses.txns.filter((x) => x.link).length, 'tool links survive');
  const hurt = JSON.parse(JSON.stringify(file)); hurt.data.expenses.txns.pop();
  ck(!checkIntegrity(hurt).ok && (() => { try { restoreBackup(DEFAULT_DB, hurt, 'replace'); return false; } catch { return true; } })(), 'a file with an entry missing is refused');
  ck(checkIntegrity({ data: {} }).ok, 'an older file without a list is accepted');
  const merged = restoreBackup(back, file, 'merge');
  ck(merged.expenses.txns.length === back.expenses.txns.length, 'restoring the same file again adds nothing twice');
}

export async function runExtra({ ck, section }) {
  const { needsGoogleSetup, SETUP_STEPS, SETUP_PACKAGE } = await import('../../src/backupSchedule.js');
  section('Google setup guidance');
  ck('Google refusing the app shows the setup steps', needsGoogleSetup('Google Drive was not connected.') && needsGoogleSetup('Google Drive is not set up for this app yet. Please tell the app owner.'));
  ck('no internet or a full Drive does not', !needsGoogleSetup('No internet connection. The backup is made when the phone is online.') && !needsGoogleSetup('Your Google Drive is full. Free some space in Google Drive, then back up again.'));
  ck('five steps, with the package name and the fingerprint in them', SETUP_STEPS.length === 5 && SETUP_PACKAGE === 'com.monthlyexpenses.app' && SETUP_STEPS.some((x) => x.includes(SETUP_PACKAGE) && /SHA-1 certificate fingerprint: ([0-9A-F]{2}:){19}[0-9A-F]{2}/.test(x)));
}
