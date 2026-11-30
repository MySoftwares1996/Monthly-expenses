import fs from 'node:fs';
import { createRequire } from 'node:module';
import { smsCaptureAllowed, smsSettingsOf } from '../../src/smsCapture.js';
import { smsInBuildFrom, isPlayCopy } from '../../src/storeFlavor.js';
import { DEFAULT_DB } from '../../src/storeCore.js';

const require = createRequire(import.meta.url);
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

/** The Google Play bundle can read bank SMS only as an explicit opt-in (with_sms = yes); the default Play build stays SMS-free. */
export async function run({ ck, section }) {
  section('Play build with SMS: an explicit opt-in');
  const app = JSON.parse(src('app.json')).expo;
  const cfg = require('../../app.config.js');
  const saved = { store: process.env.APP_STORE, sms: process.env.APP_SMS };
  const resolve = (store, sms) => {
    if (store === undefined) delete process.env.APP_STORE; else process.env.APP_STORE = store;
    if (sms === undefined) delete process.env.APP_SMS; else process.env.APP_SMS = sms;
    const a = cfg({ config: app });
    return { perms: a.android.permissions || [], blocked: a.android.blockedPermissions || [], inBuild: a.extra.smsInBuild };
  };
  const READ = 'android.permission.READ_SMS'; const RECV = 'android.permission.RECEIVE_SMS';
  const apk = resolve(undefined, undefined); const play = resolve('play', undefined); const playSms = resolve('play', '1'); const apkSms = resolve(undefined, '1');
  if (saved.store === undefined) delete process.env.APP_STORE; else process.env.APP_STORE = saved.store;
  if (saved.sms === undefined) delete process.env.APP_SMS; else process.env.APP_SMS = saved.sms;
  ck('the downloaded APK: READ_SMS asked for, RECEIVE_SMS blocked, smsInBuild true', apk.perms.includes(READ) && !apk.blocked.includes(READ) && apk.blocked.includes(RECV) && apk.inBuild === true && apkSms.perms.includes(READ));
  ck('the default Play build: no SMS permission, both blocked, smsInBuild false', !play.perms.includes(READ) && !play.perms.includes(RECV) && play.blocked.includes(READ) && play.blocked.includes(RECV) && play.inBuild === false);
  ck('a Play build with APP_SMS=1: READ_SMS asked for (not blocked), RECEIVE_SMS still blocked, smsInBuild true; the other Play leave-outs stay', playSms.perms.includes(READ) && !playSms.blocked.includes(READ) && playSms.blocked.includes(RECV) && playSms.inBuild === true
    && playSms.blocked.includes('android.permission.REQUEST_INSTALL_PACKAGES') && !playSms.perms.includes('android.permission.QUERY_ALL_PACKAGES'));

  const wf = src('.github/workflows/play-bundle.yml');
  ck('the workflow has a with_sms input that defaults to no and says Google must approve first', /with_sms:[\s\S]*?default: 'no'/.test(wf) && /APPROVED SMS permission declaration/.test(wf));
  ck('with_sms = yes sets APP_SMS=1 for the Play config step and for the manifest check; the release is named after the app version', (wf.match(/APP_SMS: \$\{\{ inputs\.with_sms == 'yes' && '1' \|\| '' \}\}/g) || []).length === 2 && /NAME="\$VERSION"/.test(wf));

  const chk = require('../../scripts/check-play-manifest.js');
  const manifest = (...p) => `<manifest>${p.map((x) => `<uses-permission android:name="android.permission.${x}"/>`).join('')}</manifest>`;
  ck('the manifest check: without the opt-in any SMS permission is a problem; with it only READ_SMS is allowed (RECEIVE_SMS never)',
    chk.smsProblems(manifest('READ_SMS'), false).length === 1 && chk.smsProblems(manifest(), false).length === 0
    && chk.smsProblems(manifest('READ_SMS'), true).length === 0 && chk.smsProblems(manifest('READ_SMS', 'RECEIVE_SMS'), true).length === 1 && chk.smsProblems(manifest('RECEIVE_SMS'), true).length === 1);
  ck('...and the script says clearly that Google must have approved the declaration when the opt-in is on', /with_sms = yes: this bundle asks for READ_SMS\. Google Play must have APPROVED/.test(src('scripts/check-play-manifest.js')));

  ck('runtime: a Play copy reads SMS only when its build declares READ_SMS (smsDeclared); an APK always can, even an older build that does not report it',
    smsInBuildFrom({ installer: 'com.android.vending', selfUpdate: false }) === false && smsInBuildFrom({ installer: 'com.android.vending', selfUpdate: false, smsDeclared: false }) === false
    && smsInBuildFrom({ installer: 'com.android.vending', selfUpdate: false, smsDeclared: true }) === true && smsInBuildFrom({ installer: '', selfUpdate: true }) === true
    && smsInBuildFrom({ installer: '', selfUpdate: true, smsDeclared: true }) === true && smsInBuildFrom(null) === true && isPlayCopy({ installer: 'com.android.vending' }));
  ck('...smsCaptureAllowed: Play without the opt-in never, Play with it yes (with the native reader), APK yes, nothing without the native reader',
    !smsCaptureAllowed({ play: true, native: true, declared: false }) && !smsCaptureAllowed({ play: true, native: true }) && smsCaptureAllowed({ play: true, native: true, declared: true })
    && smsCaptureAllowed({ play: false, native: true, declared: true }) && smsCaptureAllowed({ play: false, native: true }) && !smsCaptureAllowed({ play: true, native: false, declared: true }));
  const kt = src('modules/native-tools/android/src/main/java/expo/modules/nativetools/NativeToolsModule.kt');
  ck('the native installInfo reports smsDeclared from the app\'s own requested permissions', /out\.put\("smsDeclared", requested\.contains\("android\.permission\.READ_SMS"\)\)/.test(kt));

  section('Bank SMS: one switch, off by default');
  const ex = src('src/screens/Expenses.js'); const app2 = src('App.js');
  ck('the setting is off by default and there is no second switch anywhere (smsAutoSave and "Add without asking" are gone)', !('smsCapture' in DEFAULT_DB.settings) && !smsSettingsOf({}).capture && !/smsAutoSave|Add without asking/.test(ex + app2 + src('src/smsCapture.js') + src('src/storeCore.js')));
  ck('nothing is read and no permission is asked while it is off: App.js reads only with smsCapture on, and the permission request lives in the switch handler after the explanation',
    /if \(!ready \|\| !smsCaptureOn\) return undefined;/.test(app2) && /data\.settings\?\.smsCapture === true && \(await smsReaderAvailableNow\(\)\)/.test(app2)
    && /if \(!on\) \{ update\(\{ settings: \{ smsCapture: false \} \}\); return; \}/.test(ex) && (ex.match(/requestSmsPermission\(\)/g) || []).length === 1 && ex.indexOf('requestSmsPermission()') > ex.indexOf('setSmsDisclose'));
}
