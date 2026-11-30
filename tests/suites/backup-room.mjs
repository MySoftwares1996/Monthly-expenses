/** The Google Drive backup makes room before it uploads (src/googleBackupCore.js, src/googleBackup.js). */
import fs from 'node:fs';
import { googleWords, isDriveFull, makeRoomFor, makeRoomHard, toDelete, DRIVE_FULL, DRIVE_BUSY, googleBackupName } from '../../src/googleBackupCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Drive backup: room first');
  const files = Array.from({ length: 8 }, (_, i) => ({ id: `f${i}`, name: googleBackupName(new Date(2026, 10, 10 + i, 3, 0, 0)), size: 100 }));   // 8 copies, f7 the newest
  ck('before an upload, all but the newest keep-1 copies go (7 kept: the 6 newest stay, the new file makes 7)', makeRoomFor(files, 7).map((f) => f.id).join() === 'f1,f0' && makeRoomFor(files, 7).length === 2);
  ck('those are the copies that would go after the upload anyway', makeRoomFor(files, 7).every((f) => toDelete([...files, { id: 'new', name: googleBackupName(new Date(2026, 10, 20)), size: 1 }], 7).some((x) => x.id === f.id)));
  ck('with few copies nothing is removed first, and at least one is always kept', makeRoomFor(files.slice(0, 3), 7).length === 0 && makeRoomFor(files, 1).length === 7);
  ck('when Drive is still full: every copy but the newest goes, one good backup stays', makeRoomHard(files).length === 7 && !makeRoomHard(files).some((f) => f.id === 'f7') && makeRoomHard(files.slice(0, 1)).length === 0);
  ck('files that are not this app\'s backups are never touched', makeRoomHard([...files, { id: 'x', name: 'photo.jpg' }]).every((f) => f.id !== 'x') && makeRoomFor([...files, { id: 'x', name: 'photo.jpg' }], 7).every((f) => f.id !== 'x'));

  section('Drive backup: full is not busy');
  const e = (m) => googleWords(new Error(m));
  ck('a storage error is "full"', e('Google Drive answered 403: The user\'s Drive storage quota has been exceeded (storageQuotaExceeded)') === DRIVE_FULL && isDriveFull(new Error(DRIVE_FULL)));
  ck('too many requests is "busy", never "full"', e('Google Drive answered 429: Quota exceeded for quota metric Queries per minute') === DRIVE_BUSY && e('userRateLimitExceeded') === DRIVE_BUSY && !isDriveFull(new Error(DRIVE_BUSY)));
  ck('other errors are unchanged', e('Google Drive answered 500: backend error') === 'Google Drive answered 500: backend error' && e('no internet') === 'No internet connection. The backup is made when the phone is online.');
  const code = src('src/googleBackup.js');
  ck('the run makes room before uploading and, on a full Drive, removes older copies and tries once more', /makeRoomFor\(await listFiles\(tok\), keepOf\(await loadGoogleCfg\(\)\)\)/.test(code) && /if \(!isDriveFull\(e\)\) throw e;/.test(code) && /makeRoomHard\(await listFiles\(tok\)\)/.test(code));
  const rel = RELEASES.find((r) => r.id === '2027-08-03-backup-room'); const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  ck('a release note, translated (backup room)', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
  ck('the busy message is translated', !!rows.get(DRIVE_BUSY)?.[1] && !!rows.get(DRIVE_BUSY)?.[2]);

  section('Backup errors are shown whole');
  const home = src('src/HomeExtrasCards.js');
  ck('Home keeps the whole reason (no cut at 90 characters) and marks the line as failed', /text: `\$\{tr\('The last backup did not finish'\)\}: \$\{tr\(line\.failed\)\}`, level: 'warn', due: true, failed: true/.test(home) && !/line\.failed\.slice/.test(home));
  ck('the Today card gives a failed backup up to eight lines, a normal status one', /numberOfLines=\{backup\.failed && !backing \? 8 : 1\}/.test(src('src/iosHome.js')));
}
