import fs from 'node:fs';
import { googleBackupName, isGoogleBackupName, normaliseGoogle, googleDue, newestFirst, toDelete, sizeText, dateOfName, googleWords, GOOGLE_KEEP, DAY_MS } from '../../src/googleBackupCore.js';

import { usableFolderUri, ensureSubfolder } from '../../src/driveIo.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Google Drive backup, like WhatsApp');
  const n = googleBackupName(new Date(2026, 9, 28, 21, 5, 9));
  ck('each backup has its own dated name', n === 'personal-tracker-gdrive-2026-10-28-210509.json' && isGoogleBackupName(n) && !isGoogleBackupName('photo.jpg'));
  ck('its date is read back from the name', dateOfName(n).getTime() === new Date(2026, 9, 28, 21, 5, 9).getTime() && dateOfName('x') === null);
  const f = (name, id) => ({ id, name });
  const files = [f('personal-tracker-gdrive-2026-10-26-210000.json', 'a'), f('personal-tracker-gdrive-2026-10-28-210000.json', 'c'), f('other.txt', 'x'), f('personal-tracker-gdrive-2026-10-27-210000.json', 'b')];
  ck('the newest backup comes first; other files are ignored', newestFirst(files).map((x) => x.id).join() === 'c,b,a');
  ck('two backups are kept, older ones deleted', GOOGLE_KEEP === 7 && toDelete(files, 2).map((x) => x.id).join() === 'a' && toDelete(files.slice(0, 2), 2).length === 0 && toDelete(files).length === 0);
  const now = new Date(2026, 9, 28, 12).getTime();
  ck('off: never due', !googleDue(normaliseGoogle({}), now));
  ck('on and never backed up: due', googleDue(normaliseGoogle({ on: true }), now));
  ck('backed up within a day: not due; after a day: due', !googleDue(normaliseGoogle({ on: true, lastAt: new Date(now - DAY_MS + 60000).toISOString() }), now) && googleDue(normaliseGoogle({ on: true, lastAt: new Date(now - DAY_MS - 60000).toISOString() }), now));
  ck('a failed try waits 3 hours before the next', !googleDue(normaliseGoogle({ on: true, lastTryAt: new Date(now - 3600000).toISOString() }), now) && googleDue(normaliseGoogle({ on: true, lastTryAt: new Date(now - 4 * 3600000).toISOString() }), now));
  ck('damaged settings fall back', JSON.stringify(normaliseGoogle({ on: 'yes', lastAt: 'x', lastSize: -4 })) === JSON.stringify({ on: false, keep: GOOGLE_KEEP, lastAt: null, lastTryAt: null, lastSize: 0, lastError: '' }));
  ck('sizes in words', sizeText(500) === '500 B' && sizeText(2048) === '2 KB' && sizeText(12.4 * 1024 * 1024) === '12.4 MB' && sizeText(2 * 1024 ** 3) === '2.0 GB');
  ck('Google\'s refusals in plain words', /connected again/.test(googleWords({ code: 'E_DRIVE_CONSENT' })) && /full/.test(googleWords(new Error('storageQuotaExceeded'))) && /not connected/.test(googleWords({ code: 'E_DRIVE_CANCELLED' })) && /not set up/.test(googleWords(new Error('10: DEVELOPER_ERROR'))));

  const g = src('src/googleBackup.js');
  ck('only the app\'s own hidden Drive folder is used (app data)', /spaces: 'appDataFolder'/.test(g) && /parents: \['appDataFolder'\]/.test(g));
  ck('the backup is the whole app, locked with the account key, uploaded by the phone without holding it in memory', /buildFullBackup\(all, readAttachmentAsBase64, BACKUP_SECTIONS, appExtras\)/.test(g) && /sealWhole\(payload, write/.test(g) && /FileSystem\.uploadAsync\(where, uri/.test(g) && /uploadType=resumable/.test(g));
  ck('the daily run never uploads an empty backup over a real one, and never shows a Google screen', /if \(onlyIfWorth && !worthBackup\(payload\)\) return null;/.test(g) && /googleBackupNow\(\{ interactive: false, onlyIfWorth: true \}\)/.test(g));
  ck('the temporary file is always removed', (g.match(/FileSystem\.deleteAsync\(/g) || []).length >= 2);
  const kt = src('modules/native-tools/android/src/main/java/expo/modules/nativetools/NativeToolsModule.kt');
  ck('Android asks Google for drive.appdata only, and shows Google\'s screen only when the person asked', /https:\/\/www\.googleapis\.com\/auth\/drive\.appdata/.test(kt) && /AsyncFunction\("driveAuthorize"\) \{ interactive: Boolean, promise: Promise ->/.test(kt) && /if \(!interactive \|\| activity == null \|\| pending == null\)/.test(kt) && /getAuthorizationResultFromIntent\(payload\.data\)/.test(kt));
  ck('the Google sign-in library is in the build', /play-services-auth:21\.2\.0/.test(src('modules/native-tools/android/build.gradle')));
  ck('the daily Google backup runs with the app opening and on the background schedule', /googleBackupIfDue\(\)/.test(src('src/AutoBackup.js')) && /require\('\.\/googleBackup'\)\.googleBackupIfDue\(\)/.test(src('src/autoBackup.js')));
  const card = src('src/GoogleBackupCard.js');
  ck('Settings: connect once, back up now, restore, turn off; a backup already in Drive is offered first', /title="Connect Google Drive"/.test(card) && /title="Back up now"/.test(card) && /title="Restore latest"/.test(card) && /'Backup found in Google Drive'/.test(card));
  const sc = src('src/StartChoice.js');
  ck('after signing in on a new phone: find the backup in Google Drive, then Restore', /title=\{google === 'looking' \? 'Looking in Google Drive…' : 'Find my backup in Google Drive'\}/.test(sc) && /choose\('google'\)/.test(sc));
  ck('Settings restores the newest Google Drive backup', /setTimeout\(\(\) => restoreFromGoogle\(\), 500\)/.test(src('src/screens/Settings.js')));

  section('Backup folder: the photos and PDFs folder is always one Android lets the app write into');
  const parent = 'content://com.android.externalstorage.documents/tree/primary%3APersonal%20Tracker%20app';
  ck('a folder Android handed out is usable; one made by joining names is not', usableFolderUri(`${parent}/document/primary%3APersonal%20Tracker%20app%2FMyPersonalTracker-Files`, parent) && usableFolderUri(parent, parent) && !usableFolderUri('content://com.android.externalstorage.documents/tree/primary%3APersonal%20Tracker%20app%2FMyPersonalTracker-Files/', parent) && usableFolderUri('file:///data/x/', 'file:///data/') && !usableFolderUri(null, parent));
  let made = '';
  try { await ensureSubfolder(parent, 'MyPersonalTracker-Files', async () => []); } catch (e) { made = e.message; }
  ck('for a picked folder the sub-folder is never made by joining names (that address is not writable)', !/directory:/.test(made));
  const bf = src('src/backupFiles.js');
  ck('a remembered address Android will not write into is dropped, and a refused write finds or makes the folder again once', /if \(remembered && !usableFolderUri\(remembered, parentUri\)\) remembered = null;/.test(bf) && /f = await filesFolder\(place, folderUri, null\);/.test(bf) && /writable\|permission/.test(bf));

  section('Home: the daily backup says when it is overdue');
  const { backupLine, DUE_AFTER } = await import('../../src/homeExtras.js');
  const H = 3600000; const NOWT = Date.parse('2026-11-15T13:55:00Z');
  const okLine = backupLine(null, { lastAt: new Date(NOWT - 20 * H).toISOString() }, NOWT);
  const dueLine = backupLine(null, { lastAt: new Date(NOWT - 28 * H).toISOString() }, NOWT);
  const failLine = backupLine(null, { lastAt: new Date(NOWT - 28 * H).toISOString(), lastTryAt: new Date(NOWT - H).toISOString(), lastError: 'No internet connection.' }, NOWT);
  ck('20 hours after a backup is fine (green); 28 hours is overdue (amber) with a due flag; the line turns amber at 25 hours, red after 7 days or never', okLine.level === 'ok' && !okLine.due && dueLine.level === 'warn' && dueLine.due && DUE_AFTER === 25 * H && backupLine(null, { lastAt: new Date(NOWT - 8 * 24 * H).toISOString() }, NOWT).level === 'bad' && backupLine(null, null, NOWT).never === true);
  ck('a try after the last backup that failed is passed on with its reason; an old error or a try before the last backup is not', failLine.failed === 'No internet connection.' && !dueLine.failed && !backupLine(null, { lastAt: new Date(NOWT - 28 * H).toISOString(), lastTryAt: new Date(NOWT - 30 * H).toISOString(), lastError: 'old' }, NOWT).failed);
  const ab = src('src/AutoBackup.js'); const hx = src('src/HomeExtrasCards.js'); const ih = src('src/iosHome.js');
  ck('the check runs a few seconds after opening or coming to the front, and waits at most 3 seconds for the phone to be idle', /const BACK_DELAY_MS = 2000;/.test(ab) && /const IDLE_WAIT_MS = 3000;/.test(ab) && /later\(4000\)/.test(ab));
  ck('Home shows Backup is due / the failure, offers Back up now (runs the Drive backup) and says Backing up… meanwhile', /Backup is due · tap to back up now/.test(hx) && /googleBackupNow\(\{ interactive: true \}\)/.test(hx) && /backing \? tr\('Backing up…'\)/.test(ih) && /onBackupNow=\{backupNow\.run\}/.test(ih));
}
