import fs from 'node:fs';
import { buildFullBackup, applyBackup, BACKUP_SECTIONS } from '../../src/backup.js';
import { DEFAULT_DB } from '../../src/storeCore.js';
import { mergeBookmarks, mergeOpens, packLocal, widgetLookToRestore, pendingSnoozes, snoozeWords, mergeRingLog, withRingLog, ringLogList, settingsAfterReplace } from '../../src/backupMoreCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { translate } from '../../src/i18n.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Backup: To-Do settings');
  const state = { items: [{ id: 'a', title: 'A' }], completions: ['2026-11-12'], lists: [], hiddenLists: [], ringtone: 'calm', defaultPre: 15, digest: true, digestHour: 7, slotGapMin: 10, quiet: { enabled: true, from: '21:00', to: '06:30' }, layout_work: 'board', workSheetUrl: 'x', notificationIds: ['n'] };
  const fresh = { items: [], completions: [], lists: [], ringtone: 'default', defaultPre: 10, digest: false, digestHour: 8, quiet: { enabled: false, from: '22:00', to: '07:00' } };
  const mine = { ...fresh, ringtone: 'chime', digest: true, digestHour: 9 };
  

  section('Backup: Alarm Clock timers');
  ck('the timer section is in every backup', BACKUP_SECTIONS.includes('timer'));
  const db = { ...DEFAULT_DB, timer: { quick: [{ id: 'q1', label: 'Tea', secs: 180 }], prefs: { sound: 'calm' }, history: [{ id: 'h1', at: 1, secs: 60 }] } };
  const payload = await buildFullBackup(db, async () => null, BACKUP_SECTIONS, { local: async () => packLocal({ bookmarks: { 'file:///a.pdf': [3, 1] }, opens: { Todo: 12 }, widgetLook: 'aurora' }) });
  ck('the backup holds the saved timers, their choices and the finished ones', payload.data.timer.quick[0].label === 'Tea' && payload.data.timer.prefs.sound === 'calm' && payload.data.timer.history.length === 1);
  const phone = applyBackup({ ...DEFAULT_DB }, payload, 'merge');
  ck('a restore (merge) brings the timers back; replace too', phone.timer.quick.length === 1 && phone.timer.quick[0].id === 'q1' && applyBackup({ ...DEFAULT_DB }, payload, 'replace').timer.quick.length === 1);
  const again = applyBackup(phone, payload, 'merge');
  ck('restoring twice does not double them', again.timer.quick.length === 1 && again.timer.history.length === 1);

  section('Backup: PDF bookmarks, Most used and widget looks');
  ck('they ride in the backup as `local`, sorted and cleaned', payload.local.pdfBookmarks['file:///a.pdf'].join() === '1,3' && payload.local.toolOpens.Todo === 12 && payload.local.widgetLook === 'aurora');
  ck('nothing to keep: no `local` part', packLocal({ bookmarks: {}, opens: {}, widgetLook: '' }) === null);
  const bm = mergeBookmarks({ 'a.pdf': [2, 5], 'b.pdf': [1] }, { 'a.pdf': [1, 5], 'c.pdf': [9] });
  ck('bookmarks: the pages of both are kept, per file', bm['a.pdf'].join() === '1,2,5' && bm['b.pdf'].join() === '1' && bm['c.pdf'].join() === '9');
  const many = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`f${i}.pdf`, [1]]));
  ck('bookmarks: at most 60 files', Object.keys(mergeBookmarks({}, many)).length === 60);
  ck('Most used: the larger count of each tool', JSON.stringify(mergeOpens({ Todo: 3, Notes: 9 }, { Todo: 12, Alarms: 2 })) === JSON.stringify({ Todo: 12, Notes: 9, Alarms: 2 }));
  const known = ['glass', 'platinum', 'aurora'];
  ck('widget look: the backup\'s is used only on a phone still at the default, and only a known one', widgetLookToRestore('glass', 'glass', 'aurora', known) === 'aurora' && widgetLookToRestore('platinum', 'glass', 'aurora', known) === null && widgetLookToRestore('glass', 'glass', 'unknown', known) === null && widgetLookToRestore('glass', 'glass', 'glass', known) === null);

  section('Backup: wired into every backup (daily, Google Drive, folder) and the restore');
  
  
  ck('the phone side reads the three keys and merges rather than overwrites', /MPT_PDF_BOOKMARKS_V1/.test(read('src/backupLocal.js')) && /MPT_TOOL_OPENS/.test(read('src/backupLocal.js')) && /mergeBookmarks\(have, local\.pdfBookmarks\)/.test(read('src/backupLocal.js')) && /mergeToolOpens/.test(read('src/mostUsedStore.js')));
  ck('the page of Open keeps clear of the clock: a top inset taken from the status bar where the pop-up reports none', /Platform\.OS === 'android' \? Math\.ceil\(StatusBar\.currentHeight/.test(read('src/PasswordOpen.js')) && /paddingTop: top/.test(read('src/PasswordOpen.js')));
  section('Backup: snoozes that are still waiting');
  const NOW = Date.UTC(2026, 10, 14, 6, 0);
  const at1 = NOW + 3600000; const at2 = NOW + 7200000;
  
  
  const ids = [`alarm:a1:snooze-${at1}~p2~s10`, `alarm:med-m1@2026-11-14-0800:snooze-${at2}~p2~s10`, `alarm:med-timer-x-1:snooze-${at1}`, `alarm:test-1:snooze-${at1}`, `todo:t1:snooze-${at1}`, `alarm:a2:snooze-${NOW - 1000}`, `walk:w1:snooze-${at2}`, 'alarm:a1:202611140700'];
  const ps = pendingSnoozes(ids, NOW);
  ck('the phone\'s waiting snoozes: alarm clock, medicine and walking; not timers, tests, to-dos (kept with the to-do) or past ones', ps.length === 3 && ps[0].id.startsWith('alarm:a1:snooze-') && ps.some((x) => x.id.startsWith('alarm:med-m1')) && ps.some((x) => x.id.startsWith('walk:w1')));
  const dbw = { alarms: { items: [{ id: 'a1', label: 'Wake up' }] }, medicines: { items: [{ id: 'm1', name: 'Metformin' }] }, notes: { items: [{ id: 'n1', title: 'Call bank' }] } };
  ck('a re-booked snooze rings with its own name', snoozeWords(dbw, ps[0].id).title === '⏰ Wake up' && snoozeWords(dbw, `alarm:med-m1@2026-11-14-0800:snooze-${at2}`).title === '💊 Metformin' && snoozeWords(dbw, `note:n1:snooze-${at1}`).title === 'Call bank' && snoozeWords({}, `alarm:zz:snooze-${at1}`).title === '⏰ Alarm');
  ck('they ride in `local` as snoozes', packLocal({ snoozes: ps }).snoozes.length === 3);

  section('Backup: the alarm history');
  const hist = [{ at: 1000, alarmId: 'a1', label: 'Wake up', outcome: 'rang' }, { at: 2000, alarmId: 'a1', label: 'Wake up', outcome: 'snoozed' }, { at: 3000, alarmId: 'a1', label: 'Wake up', outcome: 'done' }, { nope: 1 }];
  const wl = withRingLog({ items: [{ id: 'a1' }] }, hist);
  ck('the backup\'s alarms carry the phone\'s history (what rang, was snoozed, done or missed)', Object.keys(wl.log).length === 3 && wl.items.length === 1 && withRingLog({ items: [] }, []).log === undefined);
  const dbh = applyBackup({ ...DEFAULT_DB }, { data: { alarms: wl } }, 'merge');
  ck('a restore brings the history back, twice does not double it', Object.keys(dbh.alarms.log).length === 3 && Object.keys(applyBackup(dbh, { data: { alarms: wl } }, 'merge').alarms.log).length === 3 && Object.keys(applyBackup({ ...DEFAULT_DB }, { data: { alarms: wl } }, 'replace').alarms.log).length === 3);
  ck('the screen shows the restored history and the phone\'s new one together, each once, oldest first', ringLogList(wl.log, [...hist, { at: 4000, alarmId: 'a1', label: 'Wake up', outcome: 'missed' }]).map((x) => x.outcome).join() === 'rang,snoozed,done,missed');
  const big = Array.from({ length: 700 }, (_, i) => ({ at: i + 1, alarmId: 'a', outcome: 'rang' }));
  ck('at most 600 entries are kept (the newest)', Object.keys(mergeRingLog({}, big)).length === 600 && Math.min(...Object.values(mergeRingLog({}, big)).map((x) => x.at)) === 101);

  section('Backup: a restore on a new phone');
  const flags = settingsAfterReplace({ language: 'te', setupGuideDismissed: true, stepsAsked: true, fontLevel: 3 });
  ck('"already asked / hidden" flags of the old phone are cleared so the new one asks for step counting and shows Finish setting up; nothing else changes', flags.setupGuideDismissed === false && flags.stepsAsked === false && flags.language === 'te' && flags.fontLevel === 3);
  const st = read('src/screens/Settings.js');
  ck('the restore applies that on a replace, and says what the phone still needs allowed', /mode === 'replace' \? \{ \.\.\.r, settings: settingsAfterReplace\(r\.settings\) \}/.test(st) && /restoreLocalToPhone\(unpacked\.local, next\)/.test(st) && /missingAlertPermissions\(\)/.test(st));
  ck('every backup assembles the history with the to-dos; the Alarms screen reads it', /withRingLog\(db\.alarms/.test(read('src/autoBackup.js')) && /withRingLog\(db\.alarms/.test(read('src/googleBackup.js')) && /ringLogList\(log, h\)/.test(read('src/screens/Alarms.js')) && /ringLogList\(state\?\.log, h\)/.test(read('src/screens/Alarms.js')));
  
  ck('the phone side re-books waiting snoozes (not those already booked) and asks what is not yet allowed', /scheduleFullScreenAlarm\(x\.id, new Date\(Number\(x\.at\)\), w\.title, w\.body\)/.test(read('src/backupLocal.js')) && /booked\.has\(x\.id\)/.test(read('src/backupLocal.js')) && /export async function missingAlertPermissions/.test(read('src/backupLocal.js')));

  const rel = RELEASES.find((x) => x.id === '2027-05-28-backup-more');
  const rel2 = RELEASES.find((x) => x.id === '2027-05-30-backup-new-phone');
  ck('a translated release note for the new-phone restore', !!rel2 && [rel2.title, ...rel2.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
  ck('a translated release note', !!rel && [rel.title, ...rel.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k) && ['PDF bookmarks, Most used and widget looks restored'].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
  ck('every backup gets the local part through the app\'s extras; the restore puts it back', /local: \(\) => require\('\.\/backupLocal'\)\.packLocalFromPhone\(\)/.test(read('src/appExtras.js')) && /extras\?\.local/.test(read('src/backup.js')) && /restoreLocalToPhone\(unpacked\.local, next\)/.test(read('src/screens/Settings.js')));
}
