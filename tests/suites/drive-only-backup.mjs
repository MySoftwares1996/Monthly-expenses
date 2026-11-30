import fs from 'node:fs';
import { normaliseGoogle, recentBackups, restoreAsk, RESTORE_ASK, KEEP_CHOICES, GOOGLE_KEEP, keepOf, toDelete, backupWhen } from '../../src/googleBackupCore.js';
import { newestBackup, backupLine, setupItems, warningShowing } from '../../src/homeExtras.js';
import { normaliseAuto } from '../../src/autoBackupCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Backup is Google Drive only');
  const card = src('src/GoogleBackupCard.js'); const st = src('src/screens/Settings.js'); const auto = src('src/autoBackup.js'); const run0 = src('src/AutoBackup.js');
  ck('the Backup screen is the Google Drive card: Back up now, Restore latest, Recent backups, Automatic, Turn off', ['title="Back up now"', 'title="Restore latest"', 'title="Recent backups"', 'title="Automatic"', 'Turn off Google Drive backup'].every((w) => card.includes(w)));
  ck('Settings no longer has the phone folder, folder pickers, Last results, Restore my latest backup, Choose a backup file, Older cloud backups or the backup file export',
    ['AutoBackupSettings', 'BackupQuickButtons', 'Restore my latest backup', 'Choose a backup file', 'Older cloud backups', 'label="Back up now"', 'Last results'].every((w) => !st.includes(w)) && !fs.existsSync(new URL('../../src/AutoBackupSettings.js', import.meta.url)) && !fs.existsSync(new URL('../../src/BackupQuickButtons.js', import.meta.url)));
  ck('the schedule runs only the Drive backup: the open app and the background task never call runAutoBackup, and folder backups are switched off',
    !/runAutoBackup/.test(run0) && /googleBackupIfDue/.test(run0) && /FOLDER_BACKUPS = false/.test(auto) && /defineTask\(AUTO_BACKUP_TASK[\s\S]{0,300}googleBackupIfDue/.test(auto) && !/backupToPhoneNow|backupToDriveNow|pickPhoneFolder|pickDriveFolder/.test(auto));
  ck('the folder library stays for reading old settings, but runAutoBackup returns at once without writing', /runAutoBackup\([^)]*\) \{\n[^\n]*\n[^\n]*\n  if \(!FOLDER_BACKUPS\) return Promise\.resolve\(\{ anyOk: false, skipped: true, results: \[\] \}\);/.test(auto));
  ck('old saved settings still load: the removed fields are ignored and nothing crashes', (() => {
    const old = normaliseAuto({ enabled: true, phone: { on: true, folderUri: 'content://x' }, drive: { on: true, folderUri: 'content://y' }, keep: 7, weird: 1 });
    return !!old && normaliseGoogle({ on: true, lastAt: '2026-11-06T17:40:00.000Z', lastSize: 31600000, phone: { on: true } }).on === true;
  })());

  section('Backup: the five recent backups and copies to keep');
  const files = ['2026-11-01-100000', '2026-11-06-231000', '2026-11-03-081500', '2026-11-05-120000', '2026-11-02-090000', '2026-11-04-070000', '2026-10-30-060000']
    .map((d, i) => ({ id: `f${i}`, name: `personal-tracker-gdrive-${d}.json`, size: String(1000 + i) }));
  const rec = recentBackups(files);
  ck('Recent backups: newest first and at most five', rec.length === 5 && rec[0].name.includes('2026-11-06-231000') && rec[4].name.includes('2026-11-02-090000') && rec.every((r, i, a) => !i || a[i - 1].at >= r.at));
  ck('files that are not this app\'s backups are left out, and an empty list is an empty list', recentBackups([{ id: 'x', name: 'photo.jpg' }]).length === 0 && recentBackups([]).length === 0 && recentBackups(null).length === 0);
  ck('restoring asks first, naming the backup: "Restore the backup of 6 Nov, 11:10 pm? This adds its data to this phone; nothing already here is deleted."', restoreAsk('6 Nov, 11:10 pm') === 'Restore the backup of 6 Nov, 11:10 pm? This adds its data to this phone; nothing already here is deleted.' && /\{when\}/.test(RESTORE_ASK));
  ck('the card lists with a Loading… state, a one-line error with Try again, an empty line, and asks before restoring one', /Loading…/.test(card) && /Tap to try again/.test(card) && /No backups yet/.test(card) && /restoreOne/.test(card) && /RESTORE_ASK/.test(card) && /onRestoreFile/.test(st));
  ck('copies to keep: at least 5, 7 by default, the choice is used when old ones are tidied', KEEP_CHOICES.every((n) => n >= 5) && GOOGLE_KEEP === 7 && keepOf({}) === 7 && keepOf({ keep: 10 }) === 10 && keepOf({ keep: 2 }) === 7 && toDelete(files, 5).length === 2 && toDelete(files, 14).length === 0 && /keepOf\(await loadGoogleCfg\(\)\)/.test(src('src/googleBackup.js')));
  ck('a failed backup shows its whole reason (never cut, with the time) with Try again, in the shared error card', /<ErrorCard title=\{`\$\{tr\('Backup did not finish'\)\}\$\{cfg\.lastTryAt \? ` · \$\{backupWhen\(cfg\.lastTryAt\)\}` : ''\}`\} text=\{cfg\.lastError\}/.test(card) && /Try again/.test(card));

  section('Backup: Home and the setup list follow Google Drive');
  const now = new Date('2026-11-07T12:00:00Z').getTime();
  ck('the newest backup is the Drive one; manual and folder stamps no longer count', newestBackup('2026-11-06T10:00:00Z', { lastAt: null }) === 0 && newestBackup(null, { lastAt: '2026-11-06T17:40:00.000Z' }) === new Date('2026-11-06T17:40:00.000Z').getTime() && backupLine(null, { lastAt: '2026-11-06T17:40:00.000Z' }, now).level === 'ok' && backupLine(null, {}, now).never === true);
  ck('no "folder lost" warning: only an old or missing Drive backup warns', !/folderLost/.test(src('src/HomeBackupWarning.js')) && !/folderLost/.test(src('src/HomeExtrasCards.js')) && warningShowing({ hasData: true, autoAt: null, now }) === true && warningShowing({ hasData: true, autoAt: '2026-11-06T17:40:00.000Z', now }) === false);
  ck('the setup list says "Back up to Google Drive" and is done once a Drive backup exists', (() => { const a = setupItems({ data: {}, driveCfg: { lastAt: '2026-11-06T17:40:00.000Z' }, notifications: true, exactAlarm: true }).find((r) => r.key === 'backup'); const b = setupItems({ data: {}, driveCfg: {}, notifications: true, exactAlarm: true }).find((r) => r.key === 'backup'); return a.done === true && b.done === false && a.title === 'Back up to Google Drive'; })());
  ck('the new-phone choice offers only Google Drive', !/listCloud|loadAutoCfg|newestBackupSet/.test(src('src/StartChoice.js')) && /Find my backup in Google Drive/.test(src('src/StartChoice.js')));
  ck('the privacy text says Drive only', /backs up only to your own Google Drive/.test(src('src/privacyCore.js')) && !/a folder on your phone, or a folder in your own Google Drive/.test(src('src/privacyCore.js')));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-14-drive-backup-only');
  ck('a release note says so (and that older phone-folder backups can no longer be restored), translated', !!note && /can no longer restore them/.test(note.items[0]) && /five most recent/.test(note.items[0]) && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
  ck('every new string has Telugu and Hindi', ['Recent backups', 'Restore latest', 'No backups yet', 'Tap to try again', 'Last backup', RESTORE_ASK, 'Turn off Google Drive backup'].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
