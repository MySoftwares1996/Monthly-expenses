import fs from 'node:fs';
import { createRequire } from 'node:module';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __reg } from 'expo-task-manager';
import { cancelRemovedToolAlerts } from '../../src/notify.js';
import { parseFinancialSms, isAlreadyImported, deleteExpenseTxns, restoreExpenseTxns } from '../../src/sms.js';
import { capturedRows, applyCaptured, smsCaptureAllowed, smsSettingsOf, accountOfLast4, captureNow, readMessages, hasSmsPermission } from '../../src/smsCapture.js';
import { storeLine } from '../../src/whatsNewCore.js';
import { __setInbox, __setSmsQueue, __setSmsPermission } from '../stubs/native-tools.mjs';
import { DEFAULT_DB, withoutRemoved } from '../../src/storeCore.js';
import { applyBackup } from '../../src/backup.js';
import { PRIVACY } from '../../src/privacyCore.js';
import * as disclosure from '../../src/disclosureCore.js';
import * as playCore from '../../src/playCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import NativeTools from '../../modules/native-tools/index.js';

const require = createRequire(import.meta.url);
const at = (p) => new URL(`../../${p}`, import.meta.url);
const src = (p) => fs.readFileSync(at(p), 'utf8');
const walk = (d, re) => fs.readdirSync(at(d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`, re) : re.test(e.name) ? [`${d}/${e.name}`] : []));
const KT = 'modules/native-tools/android/src/main/java/expo/modules/nativetools';

/** Bank-SMS capture is back in the downloaded app (APK) only; the Google Play build has no SMS permission. */
export async function run({ ck, section }) {
  section('Bank SMS capture: permissions per build');
  const app = JSON.parse(src('app.json')).expo;
  const cfg = require('../../app.config.js');
  const before = process.env.APP_STORE;
  delete process.env.APP_STORE;
  const apk = cfg({ config: app });
  process.env.APP_STORE = 'play';
  const play = cfg({ config: app });
  if (before === undefined) delete process.env.APP_STORE; else process.env.APP_STORE = before;
  ck('the downloaded app asks for READ_SMS, never for RECEIVE_SMS (which stays blocked)', apk.android.permissions.includes('android.permission.READ_SMS') && !apk.android.permissions.includes('android.permission.RECEIVE_SMS') && apk.android.blockedPermissions.includes('android.permission.RECEIVE_SMS') && !apk.android.blockedPermissions.includes('android.permission.READ_SMS'));
  ck('the Google Play build has no SMS permission: READ_SMS left out and blocked, RECEIVE_SMS blocked', !play.android.permissions.includes('android.permission.READ_SMS') && ['READ_SMS', 'RECEIVE_SMS'].every((p) => play.android.blockedPermissions.includes(`android.permission.${p}`)) && cfg.PLAY_LEAVES_OUT.includes('android.permission.READ_SMS'));
  const manifest = src('modules/native-tools/android/src/main/AndroidManifest.xml');
  const { askedFor, leftOut } = require('../../scripts/check-play-manifest.js');
  process.env.APP_STORE = 'play';
  const out = leftOut();
  if (before === undefined) delete process.env.APP_STORE; else process.env.APP_STORE = before;
  ck('the module manifest asks for READ_SMS; the Play manifest check flags it unless it is removed (tools:node="remove"), so a Play bundle with it fails the build', /<uses-permission android:name="android.permission.READ_SMS" \/>/.test(manifest) && askedFor(manifest, out).includes('android.permission.READ_SMS') && askedFor('<uses-permission android:name="android.permission.READ_SMS" tools:node="remove" />', out).length === 0);
  ck('a Play bundle made from the Play config has no SMS permission left to ask for (merged manifest rule)', !askedFor('<uses-permission android:name="android.permission.CAMERA" />', out).length && out.includes('android.permission.READ_SMS'));

  section('Bank SMS capture: the native reader');
  const files = [...walk('modules/native-tools', /\.kt$/)];
  const nm = src(`${KT}/NativeToolsModule.kt`), ts = src(`${KT}/TrackerService.kt`), sf = src(`${KT}/SmsFilter.kt`);
  ck('the module offers hasSmsPermission, getRecentSms and drainSmsQueue; the reader checks the permission first', ['hasSmsPermission', 'getRecentSms', 'drainSmsQueue'].every((f) => nm.includes(`AsyncFunction("${f}")`)) && /if \(!has\(Manifest\.permission\.READ_SMS\)\)/.test(nm) && /Telephony;?/.test(nm));
  ck('the service watches the inbox with an observer only while READ_SMS is granted, and never polls it on a timer', /ensureSmsObserver\(\)/.test(ts) && /if \(!SmsFilter\.canRead\(this\)\) \{ dropSmsObserver\(\); return \}/.test(ts) && !/pollRunnable = object[\s\S]{0,400}collectSms/.test(ts) && /registerContentObserver\(Telephony\.Sms\.CONTENT_URI/.test(ts));
  ck('every Kotlin file that reads the SMS provider imports Telephony and checks the permission (SmsFilter.canRead / has(READ_SMS))', files.filter((f) => /Telephony\.Sms\.Inbox/.test(src(f))).every((f) => /import android\.provider\.Telephony/.test(src(f)) && /SmsFilter\.canRead|has\(Manifest\.permission\.READ_SMS\)/.test(src(f))) && /fun canRead/.test(sf) && /OTP_MESSAGE/.test(sf));
  ck('the JS bridge and the test stub expose the SMS functions', ['hasSmsPermission', 'getRecentSms', 'drainSmsQueue'].every((k) => typeof NativeTools[k] === 'function' && src('modules/native-tools/index.js').includes(`${k}:`)));

  section('Bank SMS capture: messages become entries');
  const at = Date.UTC;
  const msgs = [
    { id: '1', sender: 'VM-HDFCBK', body: 'Rs.450.00 debited from a/c XX1234 on 03-10-26 to SWIGGY via UPI', receivedAt: at(2026, 9, 3, 7) },
    { id: '2', sender: 'VM-HDFCBK', body: 'Sent Rs.250.00 from HDFC Bank A/c *1234 to ZOMATO on 04-11-26 UPI Ref 1234567890', receivedAt: at(2026, 10, 4, 7) },
    { id: '3', sender: 'VM-HDFCBK', body: 'Txn Rs. 1,262.20 On HDFC Bank Card 8691 At BLINKIT by UPI 4567 On 03-11-26', receivedAt: at(2026, 10, 3, 7) },
    { id: '4', sender: 'VM-HDFCBK', body: 'Rs 52,000.00 credited to a/c XX1234 on 01-11-26 by NEFT salary from ACME LTD', receivedAt: at(2026, 10, 1, 7) },
    { id: '5', sender: 'VM-HDFCBK', body: '123456 is your OTP for transaction of Rs 500. Do not share.', receivedAt: at(2026, 10, 1, 7) },
    { id: '6', sender: 'VM-PROMO', body: 'Pre-approved personal loan offer: Rs 5,00,000. Apply now', receivedAt: at(2026, 10, 1, 7) },
  ];
  const accounts = [{ id: 'a1', name: 'HDFC Bank AC', last4: '1234' }];
  const rows = capturedRows(msgs, [], { accounts });
  ck('a debit, a UPI send, a credit card spend and a salary credit become 4 entries; the one-time code and the loan offer are ignored', rows.length === 4 && rows.map((r) => r.party.toLowerCase()).join(',') === 'swiggy,zomato,blinkit,salary');
  ck('amounts, directions and modes are right: 450, 250, 1,262.20 spends (UPI, UPI, Credit Card) and 52,000 income', [450, 250, 1262.2, 52000].every((a, i) => rows[i].amount === a) && rows.map((r) => r.type).join() === 'spend,spend,spend,income' && rows[2].mode === 'Credit Card' && rows.every((r) => r.source === 'sms'));
  ck('the account is matched by its last digits when exactly one account fits (1234), and left empty for a card it does not know (8691)', rows[0].account === 'a1' && rows[3].account === 'a1' && !rows[2].account && accountOfLast4(accounts, '1234') === 'a1' && accountOfLast4([...accounts, { id: 'a2', name: 'Other', last4: '1234' }], '1234') === null && accountOfLast4(accounts, '') === null);
  ck('captured messages always become entries waiting for a check (needsReview): there is no way to save them without looking', rows.every((r) => r.needsReview === true) && capturedRows(msgs, [], { accounts, autoSave: true }).every((r) => r.needsReview === true) && !/autoSave|smsAutoSave/.test(src('src/smsCapture.js').replace(/\/\*[\s\S]*?\*\//g, '')));
  ck('the same messages read again add nothing (by id inside one read, and by fingerprint against the saved entries, even after the payee was edited)', capturedRows([...msgs, ...msgs], [], { accounts }).length === 4 && capturedRows(msgs, rows, { accounts }).length === 0 && capturedRows(msgs, rows.map((r) => ({ ...r, party: 'Edited', needsReview: false })), { accounts }).length === 0);
  const del = deleteExpenseTxns({ expenses: { txns: rows } }, [rows[0].id]);
  ck('an entry from SMS that was deleted is remembered and never comes back; undo forgets it again', capturedRows(msgs, del.expenses.txns, { accounts, deleted: del.expenses.deletedSms }).length === 0 && capturedRows(msgs, del.expenses.txns, { accounts }).length === 1);
  ck('...and the deleted list only grows for entries that came from SMS', !('deletedSms' in deleteExpenseTxns({ expenses: { txns: [{ id: 'x', amount: 1, at: '2026-11-01T10:00:00Z', party: 'p', type: 'spend', source: 'manual' }] } }, ['x']).expenses) && restoreExpenseTxns(del, [rows[0]]).expenses.deletedSms.length === 0);
  const db = { settings: { smsCapture: true, smsFrom: '2020-01-01' }, expenses: { txns: [], accounts, deletedSms: [] } };
  const next = applyCaptured(db, msgs);
  ck('applyCaptured adds the rows to a db, and returns the same db when there is nothing new', next.expenses.txns.length === 4 && applyCaptured(next, msgs) === next);

  section('Bank SMS capture: reading the phone');
  __setSmsPermission(true); __setInbox(msgs.slice(0, 2)); __setSmsQueue([msgs[2]]);
  const read = await readMessages(3600);
  ck('the reader returns what the service kept and a look back at the inbox; with no permission, nothing', read.length === 3 && (await hasSmsPermission()) === true && (__setSmsPermission(false), (await readMessages(3600)).length === 0 && (await hasSmsPermission()) === false));
  __setSmsPermission(true); __setInbox(msgs.slice(0, 2)); __setSmsQueue([msgs[2]]);
  let saved = db;
  const n = await captureNow((fn) => { saved = fn(saved); }, 3600);
  ck('captureNow reads, parses and adds in one step (3 entries here) and a second call adds nothing', n === 3 && saved.expenses.txns.length === 3 && (__setSmsQueue([]), await captureNow((fn) => { saved = fn(saved); }, 3600)) === 0 && saved.expenses.txns.length === 3);

  section('Bank SMS capture: settings and screens');
  ck('ONE switch, off by default: capture is off until the person switches it on, and there is no second switch (smsAutoSave is gone)', !smsSettingsOf({}).capture && smsSettingsOf({ smsCapture: true }).capture && !('autoSave' in smsSettingsOf({})) && !('smsCapture' in DEFAULT_DB.settings) && !('smsAutoSave' in DEFAULT_DB.settings));
  ck('a Google Play copy may never read SMS (and an APK needs the native reader)', !smsCaptureAllowed({ play: true, native: true }) && !smsCaptureAllowed({ play: false, native: false }) && smsCaptureAllowed({ play: false, native: true }));
  const ex = src('src/screens/Expenses.js');
  ck('the Expenses settings show the ONE switch (Add expenses from bank SMS) only when the copy can read SMS (canReadSms), no second switch, always keep "Paste a message", and ask with an explanation before Android\'s dialog', (ex.match(/canReadSms && /g) || []).length >= 2 && !/Add without asking|smsAutoSave/.test(ex) && /label="Paste a message"|title="Paste a message"/.test(ex) && /setSmsDisclose\(true\)/.test(ex) && /Allow restricted settings/.test(ex) && /requestSmsPermission\(\)/.test(ex));
  ck('Transactions rows carry a "from SMS" tag for entries that came from a message, and the review sheet has Save all', /x\.source === 'sms' && <TxnPill tone="sms"/.test(ex) && /tr\('Save all'\)/.test(ex));
  const app2 = src('App.js');
  ck('App.js reads new messages when the app opens and comes back, only with capture switched on, and keeps the service running for the observer', /smsCaptureOn/.test(app2) && /captureNow\(update/.test(app2) && /smsReaderAvailableNow/.test(app2) && /data\.settings\?\.smsCapture === true/.test(app2));
  ck('src/sms.js stays free of the native module, permission and storage (the reader is src/smsCapture.js)', !/NativeTools|PermissionsAndroid|TaskManager|BackgroundFetch|AsyncStorage/.test(src('src/sms.js')) && /NativeTools/.test(src('src/smsCapture.js')));

  section('Bank SMS capture: backups, old installs and the Play copy');
  const smsTxn = { id: 's1', type: 'spend', amount: 120, at: '2026-10-01T10:00:00.000Z', party: 'DMart', source: 'sms', raw: 'Rs 120 debited', smsKey: 'k' };
  const oldBackup = { data: { settings: { ...DEFAULT_DB.settings, smsAuto: { enabled: true, pollSeconds: 15, pollMinutes: 15 }, vaultGraceMin: 7 }, expenses: { ...DEFAULT_DB.expenses, txns: [smsTxn], deletedSms: ['a|b'] }, notes: DEFAULT_DB.notes } };
  const restored = applyBackup(DEFAULT_DB, oldBackup, 'replace');
  ck('a backup still restores: the old timer setting (smsAuto) is dropped, the deleted-message list and the entries from SMS are kept', !('smsAuto' in restored.settings) && restored.expenses.deletedSms.includes('a|b') && restored.expenses.txns.some((x) => x.id === 's1' && x.source === 'sms') && !('smsAuto' in withoutRemoved({ settings: { smsAuto: {}, a: 1 } }).settings));
  AsyncStorage.__reset();
  await AsyncStorage.setItem('MPT_PENDING_SMS', '[{"id":"x"}]');
  __reg.set('MPT_BACKGROUND_SMS_POLL', {});
  await cancelRemovedToolAlerts([]);
  ck('the old background poll task and its queue are still cleaned up on start', !__reg.has('MPT_BACKGROUND_SMS_POLL') && (await AsyncStorage.getItem('MPT_PENDING_SMS')) === null);
  const inApp = PRIVACY.points.flat().join(' ');
  const md = src('docs/PRIVACY_POLICY.md'), playDoc = src('docs/PLAY_STORE.md'), gs = src('apps-script/UserSheet.gs');
  ck('the privacy texts say the downloaded app can read bank SMS on the phone when switched on, and the Google Play version never does', /Google Play version never reads your SMS/.test(inApp) && /Google Play version never reads SMS/.test(md) && /Google Play version never reads SMS/.test(gs) && /Play build leaves READ_SMS out/.test(playDoc));
  const note = RELEASES.find((r) => r.id === '2027-04-09-sms-capture');
  ck('What\'s new says so (needs the next APK build), translated, and a Play copy does not see the line', !!note && /APK build/.test(note.items[0]) && storeLine(note.items[0], true) === null && (await import('../../src/i18n.js')).translate(note.title, 'te') !== note.title && (await import('../../src/i18n.js')).translate(note.items[0], 'hi') !== note.items[0]);
  const row = parseFinancialSms('Rs.450.00 debited from a/c XX1234 on 03-10-26 to SWIGGY via UPI', '', new Date(2026, 9, 3, 13, 0));
  ck('"Paste a message" still works: a pasted message becomes an entry and is recognised when pasted again', row && row.amount === 450 && isAlreadyImported([{ ...row, party: 'Dinner', needsReview: false }], { ...row }));

  section('Bank messages straight away');
  const appJs = src('App.js'); const capJs = src('src/smsCapture.js');
  ck('while the app is open the messages the service saw are picked up every few seconds, only when the app is in front, with no inbox scan', /setInterval\(quick, SMS_POLL_MS\)/.test(appJs) && /AppState\.currentState === 'active'/.test(appJs) && /captureNow\(update, 0\)/.test(appJs) && /SMS_POLL_MS = 4000/.test(capJs) && /clearInterval\(poll\)/.test(appJs));
  __setSmsPermission(true); __setSmsQueue([{ id: 'q1', sender: 'VM-HDFCBK', receivedAt: Date.now(), body: 'Rs.250.00 spent on HDFC Bank Card x8691 at SWIGGY on 18-Nov-26. Avl limit Rs.5200' }]); __setInbox([{ id: 'inbox1', sender: 'VM-HDFCBK', receivedAt: Date.now() - 1000, body: 'Rs.99.00 spent on HDFC Bank Card x8691 at ZOMATO on 18-Nov-26.' }]);
  const only = await readMessages(0);
  ck('a quick read (0 seconds) gives only what the service kept, not the inbox', only.length === 1 && only[0].id === 'q1');
  __setSmsQueue([]); __setInbox([]); __setSmsPermission(false);
}
