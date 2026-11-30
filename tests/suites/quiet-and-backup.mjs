import fs from 'node:fs';
import { quietOf, isQuietNow, quietEnds, QUIET_GROUPS } from '../../src/quietCore.js';
import { backupTest } from '../../src/restoreCheck.js';

const read = (f) => fs.readFileSync(f, 'utf8');

export async function run({ ck, section }) {
  section('Quiet hours');
  const cfg = quietOf({ quietHours: { enabled: true, from: '22:00', to: '07:00' } });
  const at = (h, m = 0, d = 8) => new Date(2026, 9, d, h, m);
  ck('off by default, and a bad setting falls back', quietOf({}).enabled === false && quietOf({ quietHours: { enabled: true, from: 'x', to: '99' } }).from === '22:00');
  ck('only the information groups are held: steps, updates', QUIET_GROUPS.join() === 'steps,updates');
  ck('at 23:30 and 02:00 and 06:59 they are held (the window runs past midnight)', isQuietNow(cfg, 'updates', at(23, 30)) && isQuietNow(cfg, 'steps', at(2)) && isQuietNow(cfg, 'updates', at(6, 59)));
  ck('at 07:00 and in the daytime they are not', !isQuietNow(cfg, 'updates', at(7)) && !isQuietNow(cfg, 'updates', at(14)) && !isQuietNow(cfg, 'updates', at(21, 59)));
  ck('alarms, tasks and attendance (bedtime, medicine) are never held', ['alarms', 'tasks', 'attendance'].every((g) => !isQuietNow(cfg, g, at(23, 30))));
  ck('switched off: nothing is held', !isQuietNow(quietOf({ quietHours: { enabled: false } }), 'updates', at(23, 30)));
  ck('a notice at 23:30 is shown at 07:00 the next morning', quietEnds(cfg, at(23, 30)).getTime() === at(7, 0, 9).getTime());
  ck('a notice at 02:00 is shown at 07:00 the same morning', quietEnds(cfg, at(2)).getTime() === at(7, 0, 8).getTime());
  const notify = read('src/notify.js');
  ck('a notice posted now in quiet hours is booked for the morning; a booked one due in quiet hours is moved', /isQuietNow\(q, group\)\) return DROP_GROUPS\.includes\(group\) \? null : scheduleAt\(quietEnds\(q\)/.test(notify) && /isQuietNow\(q, group, when\)\) \{ if \(DROP_GROUPS\.includes\(group\)\) return null; when = quietEnds\(q, when\); \}/.test(notify));
  ck('the setting is kept where a background task can read it', /AsyncStorage\.setItem\(QUIET_KEY/.test(notify) && /AsyncStorage\.getItem\(QUIET_KEY\)/.test(notify));
  ck('Settings has the switch and both times', /label="Quiet hours"/.test(read('src/screens/Settings.js')) && /sheet === 'quietFrom'/.test(read('src/screens/Settings.js')) && /sheet === 'quietTo'/.test(read('src/screens/Settings.js')));

  section('Test a backup file');
  const backup = { exportedAt: '2026-10-08T10:00:00.000Z', data: { expenses: { txns: [{ attachments: [{ base64: 'x' }] }, {}, {}] }, notes: { items: [{}, {}] }, scans: { big: 1 } } };
  const now = { expenses: { txns: [{}] }, notes: { items: [{}, {}, {}] } };
  const r = backupTest(backup, now);
  ck('it counts the records and files in the backup (the scans are not records)', r.total === 5 && r.files.embedded === 1 && r.readable && /5 records in 2 tools/.test(r.line) && /1 attached file \(1 inside the backup\)/.test(r.line), r.line);
  ck('what a restore would add, and where the phone has more', r.adds.map((x) => x.label).join() === 'Expenses' && r.newer.map((x) => x.label).join() === 'Notes');
  ck('the backup date is passed on', r.madeAt === '2026-10-08T10:00:00.000Z');
  ck('an empty backup is not "readable"', backupTest({ data: {} }, now).readable === false && backupTest(null, now).readable === false);
  const st = read('src/screens/Settings.js');
  ck('restore is kept simple: no separate "Test a backup file" step', !/label="Test a backup file"/.test(st) && !/testOnly/.test(st));

  section('Medicine alarms: the same challenge, if asked');
  const KT = 'modules/native-tools/android/src/main/java/expo/modules/nativetools/';
  ck('off by default, and kept when switched on', !require_opts({}).challengeMedicine && require_opts({ challengeMedicine: true }).challengeMedicine);
  ck('the phone asks for it on a medicine dose only when switched on', /fun challengeMedicine/.test(read(KT + 'AlarmStore.kt')) && /alarm:med-"\) && AlarmStore\.challengeMedicine\(this\)/.test(read(KT + 'AlarmRingService.kt')) && /val medicine = id\?\.startsWith\("alarm:med-"\) == true && AlarmStore\.challengeMedicine\(this\)/.test(read(KT + 'AlarmRingingActivity.kt')));
  ck('a medicine dose is still not in the alarm history', /!taskId\.startsWith\("alarm:med-"\)/.test(read(KT + 'AlarmHistory.kt')));
  section('The APK build: a rejected token is told early and clearly');
  const wf = read('.github/workflows/android-apk.yml');
  ck('the token is tried before the 25-minute build, as a warning (the APK is still worth having)', wf.indexOf('Check the downloads token works') > 0 && wf.indexOf('Check the downloads token works') < wf.indexOf('Build the APK') && /RELEASES_TOKEN was refused \(HTTP/.test(wf));
  ck('the token check looks at what the token may do (push: true), not only that GitHub answers, so a read-only token is named before the build', /"push": \*true/.test(wf) && /HTTP 403/.test(wf));
  ck('the build number is the run number - 10 (a fresh series) in the version code, the file name and the release tag, so it is above the builds already installed', /ci-version-code\.js "\$\(\( \$\{\{ github\.run_number \}\} - 10 \)\)"/.test(wf) && /BUILD=\$\(\( \$\{\{ github\.run_number \}\} - 10 \)\)/.test(wf) && /gh release create "apk-\$BUILD"/.test(wf) && !/"apk-\$RUN_NUMBER"/.test(wf));
  ck('a failed publish says the APK is saved and how to publish it without a rebuild', /was built but NOT published/.test(wf) && /publish_run = \$RUN_NUMBER/.test(wf));
}

import { ringOptionsOf } from '../../src/alarmCore.js';
function require_opts(o) { return ringOptionsOf({ options: o }); }
