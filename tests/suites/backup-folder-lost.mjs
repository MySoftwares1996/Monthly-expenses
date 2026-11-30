import fs from 'node:fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FOLDER_LOST, folderLost } from '../../src/autoBackupCore.js';
import { dropRemovedSources, readErrorLog, REMOVED_SOURCES } from '../../src/errorLog.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** The old folder library still knows a lost folder (old settings are read, never written); old lines from removed tools leave the problem log. */
export async function run({ ck, section }) {
  section('Automatic backup: a backup folder that can no longer be opened');
  const cfg = (last) => ({ phone: { on: true, folderUri: 'content://x' }, last: { phone: last } });
  ck('a lost folder on the last run is noticed', folderLost(cfg({ ok: false, error: FOLDER_LOST })) === true);
  ck('...but not another failure, a good run, no run, or saving on this phone switched off', !folderLost(cfg({ ok: false, error: 'disk full' })) && !folderLost(cfg({ ok: true })) && !folderLost(cfg(null)) && !folderLost({ phone: { on: false, folderUri: 'x' }, last: { phone: { ok: false, error: FOLDER_LOST } } }));
  const ab = src('src/autoBackup.js');
  ck('the folder failure is written to the problem log once, not as two lines', !/catch \(e\) \{ quiet\('autoBackup'\)\(e\); throw new Error/.test(ab) && /throw new Error\(FOLDER_LOST\)/.test(ab));
  ck('...and not again on every run while it stays the same', /errText\(e\) !== cfg\.last\?\.\[toPhone \? 'phone' : 'drive'\]\?\.error/.test(ab));
  ck('the home screen no longer talks about a backup folder (Google Drive is the only backup)', !/folderLost/.test(src('src/HomeBackupWarning.js')) && !fs.existsSync(new URL('../../src/AutoBackupSettings.js', import.meta.url)));

  section('Problem log: lines from removed tools are dropped');
  await AsyncStorage.setItem('MPT_ERRORLOG_V1', JSON.stringify([
    { at: '2026-10-21T01:00:00Z', source: 'autoBackup', message: FOLDER_LOST },
    { at: '2026-10-21T00:00:00Z', source: 'landmarks', message: 'JSON Parse error' },
    { at: '2026-10-20T00:00:00Z', source: 'messages-api', message: 'x' },
  ]));
  await dropRemovedSources();
  const left = await readErrorLog();
  ck('Famous places and Messages lines go; others stay', left.length === 1 && left[0].source === 'autoBackup');
  ck('the removed sources are not used by any code left', REMOVED_SOURCES.every((s) => !new RegExp(`(quiet|logError)\\('${s}'`).test(fs.readdirSync(new URL('../../src', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => src(`src/${f}`)).join('\n'))));
  ck('it runs at start with the removed tools\' clean-up', /await dropRemovedSources\(\)/.test(src('src/notify.js')));
}
