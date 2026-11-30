import fs from 'node:fs';
import { createRequire } from 'node:module';
import { isPlayCopy, PLAY_LISTING } from '../../src/storeFlavor.js';
import { shareMessage } from '../../src/apkCore.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const gsFn = (gs, name) => { const start = gs.indexOf(`function ${name}(`); return gs.slice(start, gs.indexOf('\n}\n', start) + 3); };
const require = createRequire(import.meta.url);

export async function run({ ck, section }) {
  section('Google Play: the Play build');
  const makeConfig = require('../../app.config.js');
  const app = JSON.parse(src('app.json')).expo;
  const before = process.env.APP_STORE;
  delete process.env.APP_STORE;
  ck('every other build and every OTA update uses app.json as it is, plus only the flag extra.smsInBuild (true: the downloaded app can read bank SMS)', (() => { const out = makeConfig({ config: app }); const { smsInBuild, ...extra } = out.extra || {}; return smsInBuild === true && JSON.stringify({ ...out, extra }) === JSON.stringify({ ...app, extra: { ...(app.extra || {}) } }); })());
  process.env.APP_STORE = 'play';
  const play = makeConfig({ config: app });
  if (before === undefined) delete process.env.APP_STORE; else process.env.APP_STORE = before;
  ck('the Play build leaves out installing its own updates, exact alarms and the all-apps list, and blocks them', makeConfig.PLAY_LEAVES_OUT.every((p) => !play.android.permissions.includes(p) && play.android.blockedPermissions.includes(p)));
  ck('...and keeps every other permission', play.android.permissions.length === app.android.permissions.length - makeConfig.PLAY_LEAVES_OUT.filter((p) => app.android.permissions.includes(p)).length && play.android.permissions.includes('android.permission.SCHEDULE_EXACT_ALARM'));
  ck('screen time still sees the apps on the home screen without the all-apps permission', /<queries>[\s\S]*android\.intent\.category\.LAUNCHER[\s\S]*<\/queries>/.test(src('modules/native-tools/android/src/main/AndroidManifest.xml')));
  ck('a copy from Play is told apart: installed by Play, or a build that cannot install updates', isPlayCopy({ installer: 'com.android.vending', selfUpdate: true }) && isPlayCopy({ installer: '', selfUpdate: false }) && !isPlayCopy({ installer: 'com.google.android.packageinstaller', selfUpdate: true }) && !isPlayCopy(null));
  const upd = src('src/apkUpdate.js');
  ck('a Play copy never offers or downloads its own APK', /if \(await playCopyNow\(\)\) return \{ status: 'none' \}/.test(upd) && /playCopy\(\) \|\| !isOwnDownload/.test(upd) && /!playCopy\(\) && isOwnDownload/.test(upd));
  ck('a Play copy shares the Play page, with no "allow installs"', shareMessage('2.16.0', PLAY_LISTING).includes(PLAY_LISTING) && !/apk|allow installs/i.test(shareMessage('2.16.0', PLAY_LISTING)) && /\.apk file/.test(shareMessage('2.16.0')));
  const wf = src('.github/workflows/play-bundle.yml');
  ck('the Play workflow builds a signed .aab with the Play settings and a higher build number', /bundleRelease/.test(wf) && /APP_STORE: play/.test(wf) && /ci-version-code\.js "\$\{\{ github\.run_number \}\}" --play/.test(wf) && /CN=Android Debug/.test(wf) && /permissions:\s+contents: read/.test(wf));
  ck('Play build numbers are above every downloaded APK', /const base = process\.argv\.includes\('--play'\) \? 500000 : 1000;/.test(src('scripts/ci-version-code.js')));

  section('Google Play: Delete my account');
  const gs = src('apps-script/UserSheet.gs');
  const rows = (list) => ({ list, deleteRow: (r) => list.splice(r - 2, 1) });
  const users = rows(['a@x.com', 'b@x.com']), keys = rows(['a@x.com', 'b@x.com']), access = rows(['*', 'a@x.com']);
  let trashed = false;
  const env = {
    authed_: (req) => (req.secret === 'good' ? 'a@x.com' : null), userFolder_: () => ({ setTrashed: (v) => { trashed = v; } }),
    sheet_: () => users, keysSheet_: () => keys, accessSheet_: () => access, problemsDelete_: () => {},
    findRow_: (sh, e) => { const i = sh.list.indexOf(e); return i < 0 ? -1 : i + 2; },
  };
  env.keysRow_ = env.findRow_; env.accessRow_ = env.findRow_;
  const del = new Function(...Object.keys(env), `${gsFn(gs, 'deleteAccount_')}\nreturn deleteAccount_;`)(...Object.values(env));
  ck('only the signed-in person can delete', del({ email: 'a@x.com', secret: 'bad' }).error === 'Unauthorised' && users.list.length === 2);
  ck('their details, keys, tool settings and backups go; nobody else\'s, nor the default row', del({ email: 'a@x.com', secret: 'good' }).ok === true && users.list.join() === 'b@x.com' && keys.list.join() === 'b@x.com' && access.list.join() === '*' && trashed);
  ck('the script answers deleteAccount under the lock, and serves the privacy and delete pages', /req\.action === 'deleteAccount'/.test(gs) && gs.indexOf("req.action === 'deleteAccount'") > gs.indexOf('lock.waitLock(20000);', gs.indexOf('function doPost')) && /if \(p === 'privacy'\) return privacyPage_\(\)/.test(gs) && /if \(p === 'delete'\) return deletePage_\(\)/.test(gs) && /return json_\(\{ ok: true \}\);\s*\}/.test(gsFn(gs, 'doGet')));
  let page = '';
  const html = { createHtmlOutput: (h) => { page = h; const o = { setTitle: () => o, addMetaTag: () => o }; return o; } };
  new Function('HtmlService', 'CONTACT_EMAIL', 'ScriptApp', `${gsFn(gs, 'page_')}\n${gsFn(gs, 'deletePage_')}\nreturn deletePage_;`)(html, 'c@x.com', { getService: () => ({ getUrl: () => 'u' }) })();
  ck('the delete page says how, by app and by email, and what is kept', /Delete my account/.test(page) && /mailto:c@x\.com/.test(page) && /What is kept/.test(page));
  const cb = src('src/cloudBackup.js');
  ck('the app deletes the account first, then only the account keys (the old Messages key too)', cb.indexOf("action: 'deleteAccount'") < cb.indexOf('for (const k of [SECRET_KEY, MSG_KEY, OLD_MSG_KEY])') && /for \(const k of \[SECRET_KEY, MSG_KEY, OLD_MSG_KEY\]\)/.test(cb) && !/\[SECRET_KEY, MSG_KEY, PASS_KEY\]/.test(cb) && !/messenger|deleteMessagesAccount/.test(cb));
  ck('Firestore (used only by the removed Messages tool) denies everything', /allow read, write: if false;/.test(src('firestore.rules')) && !/allow (read|write|create|update|delete)[^;]*if (?!false)/.test(src('firestore.rules')));
  const st = src('src/screens/Settings.js');
  ck('Settings has Delete my account, behind a warning', /label=\{delBusy \? 'Deleting…' : 'Delete my account'\}/.test(st) && /const askDelete = \(\) => alertTr\('Delete your account\?'/.test(st));

  section('The account key (backups) stays the same when the account secret is renewed');
  const sheet = [['Email', 'Secret', 'Created', 'Folder ID', 'Messages key'], ['old@x.com', 'plainsecret', '', '', '']];
  const sh = { getRange: (r, c, nr, nc) => (nr ? { getValues: () => sheet.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)) } : { getValue: () => (sheet[r - 1] || [])[c - 1] ?? '', setValue: (v) => { sheet[r - 1][c - 1] = v; } }), appendRow: (r) => sheet.push(r) };
  let n = 0;
  const kenv = { keysSheet_: () => sh, keysRow_: (s, e) => { const i = sheet.findIndex((r) => r[0] === e); return i < 1 ? -1 : i + 1; }, Utilities: { getUuid: () => `u-${++n}`, computeDigest: (a, str) => [...Buffer.from(str)].slice(0, 32), DigestAlgorithm: {} } };
  const ns0 = new Function(...Object.keys(kenv), `${['hash_', 'cell_', 'keysRead_', 'keysWrite_', 'secretHash_', 'newSecret_'].map((x) => gsFn(gs, x)).join('\n')}\nreturn newSecret_;`)(...Object.values(kenv));
  const ns = (e) => ns0(e, true);
  const a1 = ns('old@x.com'), a2 = ns('old@x.com'), fresh = ns('new@x.com'), fresh2 = ns('new@x.com');
  ck('an account from before keeps the key it already had', a1.msgKey === 'plainsecret' && a2.msgKey === 'plainsecret' && a1.secret !== a2.secret);
  ck('a new account gets its own key, the same at every email check', fresh.msgKey && fresh.msgKey === fresh2.msgKey && fresh.secret !== fresh2.secret);
  ck('the phone keeps the key and locks its backups with it', /saveMsgKey\(r\.msgKey\)/.test(src('src/VerifyGate.js')) && /getPassphrase = async \(\) => \(await get\(MSG_KEY\)\)/.test(cb));
}
