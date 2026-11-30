import fs from 'node:fs';
import { startBackup, pushBackup, pushFiles, pushPlace, cancelBackup, finishBackup, getBackupState, isCancelled, CANCELLED, dismissBackup } from '../../src/backupStatus.js';

const src = (p) => /(BackupQuickButtons|AutoBackupSettings)\.js$/.test(p) && !fs.existsSync(new URL(`../../${p}`, import.meta.url)) ? '' : fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Backup and restore: Cancel');
  startBackup('Backing up to this phone', true, ['phone']);
  pushBackup(0.2, 'Reading your data');
  cancelBackup();
  ck('Cancel shows "Cancelling" at once', getBackupState().cancelling === true && getBackupState().label === 'Cancelling');
  let stopped = null;
  try { pushBackup(0.3, 'Locking'); } catch (e) { stopped = e; }
  ck('the next step stops the work with a Cancelled error', isCancelled(stopped) && stopped.message === CANCELLED);
  let f = null; try { pushFiles(1, 9); } catch (e) { f = e; }
  let pl = null; try { pushPlace(0, 0.5, 'x'); } catch (e) { pl = e; }
  ck('photos and PDFs and each place stop too', isCancelled(f) && isCancelled(pl));
  finishBackup(false, CANCELLED);
  ck('once stopped the popup closes, no failure shown', getBackupState().phase === 'idle');
  startBackup('Backing up', true, ['phone']);
  let again = null; try { pushBackup(0.1, 'Reading'); } catch (e) { again = e; }
  ck('the next backup is not cancelled', again === null && getBackupState().phase === 'running');
  cancelBackup(); dismissBackup();
  ck('Cancel does nothing when nothing runs', (() => { cancelBackup(); return getBackupState().phase === 'idle'; })());
  const bp = src('src/BackupProgress.js');
  ck('the popup has Cancel next to Hide, and asks first', /onPress=\{s\.cancelling \? undefined : askCancel\}/.test(bp) && /'Cancel the backup\?'/.test(bp) && /'Cancel the restore\?'/.test(bp) && /onPress: cancelBackup/.test(bp));
  ck('a cancelled place keeps its last result (library level)', /results\[k\]\.error === CANCELLED\) delete results\[k\]/.test(src('src/autoBackup.js')) && /if \(!isCancelled\(e\)\) alertTr\('Restore failed'/.test(src('src/screens/Settings.js')));
  ck('photos and PDFs go in the chosen folder itself when the files folder still refuses them', /f = \{ uri: folderUri, inParent: true \};/.test(src('src/backupFiles.js')));
}
