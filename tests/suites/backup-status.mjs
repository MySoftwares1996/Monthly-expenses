import fs from 'node:fs';
import { startBackup, pushBackup, pushPlace, placeDone, finishBackup, dismissBackup, getBackupState, subscribeBackup, etaFor } from '../../src/backupStatus.js';

const read = (f) => fs.readFileSync(f, 'utf8');

export async function run({ ck, section }) {
  section('Backup popup: the state');
  dismissBackup();
  ck('idle at first', getBackupState().phase === 'idle');
  const seen = [];
  const off = subscribeBackup((s) => seen.push(s.phase));
  startBackup('Backing up to Google Drive', true, ['drive'], 1000);
  ck('starting: running at 0%, asked for by hand', getBackupState().phase === 'running' && getBackupState().pct === 0 && getBackupState().manual === true);
  pushBackup(0.4, 'Locking your data', 11000);
  ck('progress: percent and stage', getBackupState().pct === 40 && getBackupState().label === 'Locking your data');
  ck('time left from how far it got (4 s for 40% in 10 s: about 15 s)', /15 s left/.test(getBackupState().etaText), getBackupState().etaText);
  pushBackup(0.2, undefined, 12000);
  ck('the bar never goes backwards', getBackupState().pct === 40);
  pushBackup(5, 'x', 13000);
  ck('and never passes 100', getBackupState().pct === 100);
  finishBackup(true);
  ck('finished: done at 100%', getBackupState().phase === 'done' && getBackupState().pct === 100);
  dismissBackup();
  ck('dismissed: idle again', getBackupState().phase === 'idle');
  startBackup('x'); finishBackup(false, 'No network');
  ck('a failure stays, with its reason', getBackupState().phase === 'failed' && getBackupState().error === 'No network');
  dismissBackup();
  pushBackup(0.5, 'ignored');
  ck('progress with no backup running does nothing', getBackupState().phase === 'idle');
  ck('subscribers were told of each change', seen.includes('running') && seen.includes('done') && seen.includes('failed') && seen.includes('idle'));
  off();
  ck('no time guess before 5% or at the end', etaFor(0.02, 5000) === '' && etaFor(1, 5000) === '' && etaFor(0.5, 0) === '');

  section('Backup popup: one row for each place');
  startBackup('Backing up to this phone and Google Drive', true, ['phone', 'drive'], 0);
  ck('both places start waiting', getBackupState().places.map((p) => p.state).join() === 'waiting,waiting');
  pushPlace(0, 0.5, 'Locking your data');
  ck('the phone row runs at its own percent, the Drive row waits', getBackupState().places[0].state === 'running' && getBackupState().places[0].pct === 50 && getBackupState().places[1].state === 'waiting');
  placeDone(0, true); pushPlace(1, 0.25, 'Uploading');
  ck('a saved place shows done at 100%, the next one runs', getBackupState().places[0].state === 'done' && getBackupState().places[0].pct === 100 && getBackupState().places[1].pct === 25);
  placeDone(1, false, 'No network');
  ck('a failed place keeps its own reason', getBackupState().places[1].state === 'failed' && getBackupState().places[1].error === 'No network');
  dismissBackup();
  ck('closing clears the rows', getBackupState().places.length === 0);
  startBackup('Backing up to Google Drive', true, ['drive'], 0); pushBackup(0.3, 'Uploading', 1000);
  ck('with one place its row follows the overall bar', getBackupState().places[0].pct === 30 && getBackupState().places[0].state === 'running');
  dismissBackup();

  section('Backup popup: wired in');
  const ab = read('src/autoBackup.js'); const app = read('App.js'); const ui = read('src/BackupProgress.js');
  ck('every run reports to the popup, and no run is a cloud upload', /startBackup\(where, !!manualAsk, places\)/.test(ab) && /finishBackup\(anyOk,/.test(ab) && !/startBackup\('Backing up to the cloud'/.test(ab) && /finishBackup\(false, error\)/.test(ab));
  ck('a button tap opens the sheet by itself; a run by itself only shows the ring', /manualAsk: force/.test(ab) && /setOpen\(!!s\.manual\)/.test(ui));
  ck('a failure stays open with its reason, and the popup is mounted once in App.js', /s\.phase === 'failed'\) setOpen\(true\)/.test(ui) && /<BackupProgress \/>/.test(app));
}
