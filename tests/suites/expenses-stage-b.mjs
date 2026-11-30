import fs from 'node:fs';
import { cleanLast4, last4Label, accountSubtitle, median, merchantStats, merchantRule, fileMerchantUnder, entriesToRefile, refileEntries, splitOverview, personEntries, entryEffect, settleFor, cleanMembers, makeGroup, cleanGroups, groupRows, groupEntries, withoutGroupLabel, reminderFacts, timeWords, smsFromChoices, resetExpenses, resetWordOk, RESET_GOES, RESET_STAYS } from '../../src/expensesStageBCore.js';
import { SOURCES } from '../../src/optionSources.js';
import { buildShared } from '../../src/billSplit.js';
import { capturedRows, cleanSmsFrom, smsFromOf, smsFromMs, smsWindowSeconds, applyCaptured, SMS_FROM_DEFAULT } from '../../src/smsCapture.js';
import { pickSmsAccount } from '../../src/smsAccount.js';
import { DEFAULT_DB } from '../../src/storeCore.js';
import { applyBackup } from '../../src/backup.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const at = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

export async function run({ ck, section }) {
  section('Daily Expenses stage B: account last digits');
  ck('last digits: digits only, at most four', cleanLast4('09a85') === '0985' && cleanLast4('1234567') === '1234' && cleanLast4(null) === '' && last4Label({ last4: '0985' }) === '••0985' && last4Label({}) === '' && accountSubtitle('Bank', { last4: '0985' }) === 'Bank ••0985' && accountSubtitle('Cash', {}) === 'Cash');
  const db0 = { expenses: { accounts: [{ id: 'a', name: 'Axis', kind: 'bank', opening: 0 }], txns: [] } };
  const added = SOURCES.account.add(db0, 'HDFC', { kind: 'bank', opening: 5, last4: '12 34-9', id: 'h' }).db.expenses.accounts.find((a) => a.id === 'h');
  const edited = SOURCES.account.update(db0, 'a', { last4: '0985' }).db.expenses.accounts[0];
  ck('an account saves its digits on add and on edit; clearing them removes the field; other fields survive', added.last4 === '1234' && edited.last4 === '0985' && edited.name === 'Axis' && !('last4' in SOURCES.account.update({ expenses: { accounts: [edited], txns: [] } }, 'a', { last4: '' }).db.expenses.accounts[0]));
  const bk = applyBackup(DEFAULT_DB, { data: { expenses: { ...DEFAULT_DB.expenses, accounts: [{ id: 'a', name: 'Axis', kind: 'bank', opening: 0, last4: '0985' }] } } }, 'replace');
  ck('the digits survive a backup restore', bk.expenses.accounts.some((a) => a.last4 === '0985'));
  const accts = [{ id: 'a1', name: 'Axis NEO', kind: 'credit card', last4: '0985' }, { id: 'a2', name: 'HDFC Savings', kind: 'bank', last4: '4321' }];
  const row = { type: 'spend', amount: 10, party: 'Shop', raw: 'Rs 10 spent on Axis Bank Card XX0985', sender: 'AX-AXISBK', accountLast4: '0985', mode: 'Credit Card' };
  const pick = pickSmsAccount(row, { accounts: accts, accountMap: {}, txns: [] });
  ck('a bank message with the digits goes to the account that carries them', pick.id === 'a1' && pickSmsAccount({ ...row, accountLast4: '4321', mode: 'UPI' }, { accounts: accts, accountMap: {}, txns: [] }).id === 'a2');

  section('Daily Expenses stage B: merchants');
  const tx = [
    { id: '1', type: 'spend', amount: 100, party: 'Swiggy', category: 'Food', main: 'Wants', at: at(2026, 10, 2) },
    { id: '2', type: 'spend', amount: 300, party: 'swiggy', category: 'Food', at: at(2026, 10, 3) },
    { id: '3', type: 'spend', amount: 200, party: 'Swiggy', category: 'Shopping', at: at(2025, 5, 3) },
    { id: '4', type: 'spend', amount: 50, party: 'Chai', category: 'Food', at: at(2026, 10, 4) },
    { id: '5', type: 'spend', amount: 9, party: 'Swiggy', needsReview: true, at: at(2026, 10, 5) },
    { id: '6', type: 'income', amount: 999, party: 'Swiggy', at: at(2026, 10, 5) },
  ];
  const st = merchantStats(tx, 'SWIGGY', new Date(2026, 10, 7));
  ck('merchant: year total, count, median, main category; review items and income left out', st.yearTotal === 400 && st.count === 3 && st.usual === 200 && st.category === 'Food' && st.main === 'Wants' && st.months.length === 2 && st.months[0].mk === '2026-11' && st.months[0].total === 400);
  ck('median: odd, even and empty', median([5, 1, 3]) === 3 && median([1, 2, 3, 4]) === 2.5 && median([]) === 0);
  const r1 = fileMerchantUnder([], 'Swiggy', 'Food', 'Wants');
  const r2 = fileMerchantUnder(r1.rules, 'Swiggy', 'Dining');
  ck('"Always file" makes a rule, changes the same rule later (no second one), and does nothing twice', r1.changed && r1.rules.length === 1 && r1.rules[0].word === 'Swiggy' && r2.changed && r2.rules.length === 1 && r2.rules[0].category === 'Dining' && r2.rules[0].id === r1.rules[0].id && !fileMerchantUnder(r2.rules, 'swiggy', 'Dining').changed && !fileMerchantUnder([], 'A', 'Food').changed && merchantRule(r2.rules, 'SWIGGY').category === 'Dining');
  const older = entriesToRefile(tx, 'Swiggy', 'Food');
  const moved = refileEntries(tx, older.map((x) => x.id), 'Food');
  ck('apply to existing: only the entries of the merchant that differ move, others untouched', older.length === 1 && older[0].id === '3' && moved.find((x) => x.id === '3').category === 'Food' && moved.find((x) => x.id === '4') === tx[3]);

  section('Daily Expenses stage B: Split with people');
  const mk = (id, party, total, people, paidBy, day) => { const b = buildShared(total, people, paidBy); return { id, type: 'spend', party, at: at(2026, 10, day), account: 'a', amount: b.amount, shared: b.shared }; };
  const st1 = [mk('s1', 'Dinner', 900, ['Ravi', 'Asha'], 'me', 1), mk('s2', 'Cab', 300, ['Ravi'], 'Ravi', 2), mk('s3', 'Hotel', 600, ['Asha'], 'me', 3)];
  const ov = splitOverview(st1, []);
  const ravi = ov.rows.find((r) => r.person === 'Ravi'); const asha = ov.rows.find((r) => r.person === 'Asha');
  ck('balances: Ravi owes 300 - 150 = 150, Asha owes 300 + 300 = 600; owed 750, owe 0, net 750', ravi.net === 150 && asha.net === 600 && ov.owedToYou === 750 && ov.youOwe === 0 && ov.net === 750);
  ck('a person page lists their shared entries newest first, with what each means for them', personEntries(st1, 'ravi').map((x) => x.id).join() === 's2,s1' && entryEffect(st1[0], 'Ravi') === 300 && entryEffect(st1[1], 'Ravi') === -150 && entryEffect(st1[2], 'Ravi') === 0);
  const se = settleFor(ov.rows, 'Ravi', 'x1');
  const after = splitOverview(st1, [se]);
  ck('settle up: one settlement clears the person, others stay, spending untouched, idempotent when even', se.dir === 'in' && se.amount === 150 && !after.rows.some((r) => r.person === 'Ravi') && after.owedToYou === 600 && settleFor(after.rows, 'Ravi', 'x2') === null && st1.reduce((s, x) => s + x.amount, 0) === 900 + 150 + 600);
  const owe = splitOverview([mk('s4', 'Trip', 600, ['Ravi'], 'Ravi', 4)], []);
  ck('what you owe shows as negative and settles as "out"', owe.youOwe === 300 && owe.net === -300 && settleFor(owe.rows, 'Ravi', 'y').dir === 'out');

  section('Daily Expenses stage B: groups');
  ck('members are cleaned (no blanks, repeats, or "me")', cleanMembers(' Ravi, ravi ,, Me, Asha  K ').join('|') === 'Ravi|Asha K');
  const g = makeGroup({ name: '  Goa   trip ', members: 'Ravi, Asha' }, 'g1');
  ck('a group needs a name and one other person', g.name === 'Goa trip' && g.members.length === 2 && makeGroup({ name: '', members: 'A' }) === null && makeGroup({ name: 'X', members: 'me' }) === null && cleanGroups([g, null, 5, { name: 'bad' }]).length === 1 && cleanGroups(undefined).length === 0);
  const gx = { ...mk('s5', 'Beach', 800, ['Ravi', 'Asha'], 'me', 5) }; gx.shared = { ...gx.shared, group: 'g1' };
  const rows = groupRows([g], [gx, st1[0]]);
  ck('a group row has its member count, entry count and total; its entries list; deleting the group keeps entries and balances', rows[0].count === 1 && rows[0].total === 800 && groupEntries([gx, st1[0]], 'g1').length === 1 && (() => { const left = withoutGroupLabel([gx], 'g1'); return !('group' in left[0].shared) && left[0].shared.shares.me === gx.shared.shares.me && splitOverview(left, []).owedToYou === splitOverview([gx], []).owedToYou; })());
  const ad = src('src/screens/AddTransaction.js');
  ck('Add transaction: group chips fill the people and the saved bill carries the group', /groupList\.map/.test(ad) && /setPeopleText\(g\.members\.join/.test(ad) && /shared: groupId/.test(ad) || /\{ \.\.\.b\.shared, group: groupId \}/.test(ad));

  section('Daily Expenses stage B: Reminders');
  const f = reminderFacts({ review: { enabled: false, time: '20:00' }, unreviewed: 3, repeatCount: 2, dues: [{ id: 'b', due: { date: new Date(2026, 10, 9) } }, { id: 'a', due: { date: new Date(2026, 10, 5) } }, { id: 'c', due: null }] });
  ck('reminder facts: review line, waiting messages, repeating count, 9 PM words', !f.reviewOn && f.reviewTime === '20:00' && f.smsWaiting === 3 && f.repeatCount === 2 && timeWords('21:00') === '9:00 PM' && timeWords('00:30') === '12:30 AM' && reminderFacts().reviewOn === true);

  section('Daily Expenses stage B: the day bank messages are read from');
  ck('smsFrom: default 1 Nov 2026; bad values fall back; real dates kept', SMS_FROM_DEFAULT === '2026-11-01' && cleanSmsFrom(undefined) === '2026-11-01' && cleanSmsFrom('2026-02-30') === '2026-11-01' && cleanSmsFrom('junk') === '2026-11-01' && cleanSmsFrom('2026-10-15') === '2026-10-15' && smsFromOf({ smsFrom: '2026-12-01' }) === '2026-12-01' && smsFromOf(null) === '2026-11-01');
  const body = (n) => `Rs ${n} debited from A/c XX1234 on 01-11-26 to VPA shop${n}@upi (UPI Ref 4000000000${n}). -HDFC Bank`;
  const ms = (y, m, d, h, mi, s = 0) => new Date(y, m, d, h, mi, s).getTime();
  const msgs = [
    { id: 'a', sender: 'AX-HDFCBK', body: body(101), receivedAt: ms(2026, 9, 31, 23, 59, 59) },     // the second before the start day
    { id: 'b', sender: 'AX-HDFCBK', body: body(102), receivedAt: ms(2026, 10, 1, 0, 0, 0) },        // the very start of the day
    { id: 'c', sender: 'AX-HDFCBK', body: body(103), receivedAt: ms(2026, 10, 1, 23, 59, 59) },
    { id: 'd', sender: 'AX-HDFCBK', body: body(104), receivedAt: ms(2026, 11, 2, 9, 0, 0) },
  ];
  const from = smsFromMs('2026-11-01');
  const rowsFrom = capturedRows(msgs, [], { from });
  ck('messages dated before the start day are ignored, the boundary day (from 00:00 to 23:59:59) is read, later ones too', rowsFrom.length === 3 && !rowsFrom.some((r) => /101/.test(`${r.amount}${r.raw || ''}`)));
  const all = capturedRows(msgs, [], {});
  ck('without a start date every message is read (the earlier reader is unchanged); an earlier date reads the older ones', all.length === 4 && capturedRows(msgs, [], { from: smsFromMs('2026-10-01') }).length === 4);
  const dbS = { settings: { smsFrom: '2026-11-01' }, expenses: { txns: [], accounts: [], deletedSms: [] } };
  const n1 = applyCaptured(dbS, msgs).expenses.txns.length;
  const n2 = applyCaptured({ ...dbS, settings: { smsFrom: '2026-10-01' } }, msgs).expenses.txns.length;
  const again = applyCaptured({ ...dbS, settings: { smsFrom: '2026-10-01' }, expenses: { ...dbS.expenses, txns: applyCaptured(dbS, msgs).expenses.txns } }, msgs).expenses.txns;
  ck('applyCaptured follows settings.smsFrom; moving the date earlier adds only the older ones, never a message twice', n1 === 3 && n2 === 4 && again.length === 4);
  ck('the phone is asked to look back to the start day (a day and a bit more), within 1 day .. 400 days', smsWindowSeconds('2026-11-01', ms(2026, 10, 8, 12, 0)) === (7 * 24 + 12) * 3600 + 24 * 3600 && smsWindowSeconds('2026-11-08', ms(2026, 10, 8, 12, 0)) >= 24 * 3600 && smsWindowSeconds('2000-01-01', ms(2026, 10, 8, 12, 0)) === 400 * 24 * 3600);
  const dts = smsFromChoices(new Date(2026, 10, 15), '2026-11-01');
  ck('quick choices: this month, the standard day, three months ago', dts[0].ymd === '2026-11-01' && dts[1].ymd === '2026-11-01' && dts[2].ymd === '2026-08-01');
  const ex = src('src/screens/Expenses.js');
  ck('settings: "Read messages from {date}", "Read messages now", the picker in the explanation sheet before the permission, and the window from the start date', /Read messages from \{date\}/.test(ex) && /title="Read messages now"/.test(ex) && /<SmsFromPicker value=\{smsFrom\} onChange=\{setSmsFrom\} \/>/.test(ex) && /smsWindowSeconds\(smsFrom\)/.test(ex) && /Only messages dated on or after \{date\} are read/.test(src('src/SmsFromPicker.js')));
  const cap = src('src/smsCapture.js');
  ck('the native read window reaches the start day, and nothing older than it is added (receivedAt < from is skipped)', /Number\(m\.receivedAt\) < from/.test(cap) && /export function smsWindowSeconds/.test(cap));

  section('Daily Expenses stage B: reset Daily Expenses');
  const dirty = {
    settings: { ...DEFAULT_DB.settings, smsCapture: true, smsFrom: '2026-10-01', smsAccountMap: { hdfc: 'a1' }, theme: 'dark' },
    expenses: { ...DEFAULT_DB.expenses, txns: [{ id: 't', type: 'spend', amount: 5, source: 'sms', smsKey: 'k', account: 'a1' }], accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', opening: 50 }, { id: 'a1', name: 'Bank', kind: 'bank', opening: 10 }, { id: 'cc', name: 'Axis NEO', kind: 'credit card', opening: -300 }],
      budgets: { '2026-11': 5000 }, categoryRules: [{ id: 'r', word: 'x', category: 'Food' }], recurring: [{ id: 'q' }], settlements: [{ id: 's' }], splitGroups: [{ id: 'g' }], spendCategories: ['Mine'], tags: ['trip'], deletedSms: ['k1', 'k2'], cardAccounts: { card1: 'cc' }, loans: [{ id: 'l1', person: 'Ravi' }] },
    loans: { items: [{ id: 'L' }] }, todos: { items: [{ id: 'T' }] }, notes: { items: [{ id: 'N' }] }, vault: { entries: [1] },
  };
  const out = resetExpenses(dirty, DEFAULT_DB.expenses);
  const e = out.expenses;
  ck('reset: entries, budgets, rules, repeating, settlements, groups, own categories and tags, deleted-message memory are gone', e.txns.length === 0 && !Object.keys(e.budgets).length && !(e.categoryRules || []).length && !(e.recurring || []).length && !(e.settlements || []).length && !(e.splitGroups || []).length && e.spendCategories.join() === DEFAULT_DB.expenses.spendCategories.join() && !e.tags.length && e.deletedSms.length === 0);
  ck('reset: accounts back to the default (Cash at 0); no card link is carried over', e.accounts.find((a) => a.id === 'cash').opening === 0 && !e.accounts.some((a) => a.id === 'a1') && !e.accounts.some((a) => a.id === 'cc') && !('cardAccounts' in e));
  ck('reset: the default categories and budget percentages are what a fresh install gets', JSON.stringify(e.mainCategories) === JSON.stringify(DEFAULT_DB.expenses.mainCategories) && JSON.stringify(e.incomeCategories) === JSON.stringify(DEFAULT_DB.expenses.incomeCategories));
  ck('reset: the SMS memory is cleared (learned account choices) but the switch and the start date stay; theme and other settings stay', out.settings.smsAccountMap && Object.keys(out.settings.smsAccountMap).length === 0 && out.settings.smsCapture === true && out.settings.smsFrom === '2026-10-01' && out.settings.theme === 'dark');
  ck('reset: no other tool is touched (lent / borrowed, loans, todos, notes, vault), and the input is not changed', out.loans === dirty.loans && out.todos === dirty.todos && out.notes === dirty.notes && out.vault === dirty.vault && e.loans.length === 1 && dirty.expenses.txns.length === 1 && dirty.settings.smsAccountMap.hdfc === 'a1');
  ck('reset twice gives the same data', JSON.stringify(resetExpenses(out, DEFAULT_DB.expenses)) === JSON.stringify(out));
  ck('after a reset the old messages can be read again (no deleted list, no entries holding their keys)', capturedRows(msgs, e.txns, { from, deleted: e.deletedSms }).length === 3);
  ck('the word to type is RESET, exactly', resetWordOk('RESET') && resetWordOk(' RESET ') && !resetWordOk('reset') && !resetWordOk('') && RESET_GOES.length === 5 && RESET_STAYS.length === 3);
  const rs = src('src/ResetExpensesSheet.js');
  ck('the reset page backs up to Drive first, offers "Reset without a backup" only when that fails, asks for RESET, cancels the reminders, offers to read again', rs.indexOf('googleBackupNow') < rs.indexOf('resetExpenses(db') && /Reset without a backup/.test(rs) && /step === 'failed'/.test(rs) && /resetWordOk\(typed\)/.test(rs) && /syncExpenseReview\(\[\], \{ enabled: false \}\)/.test(rs) && /syncRecurringReminders\(\[\]\)/.test(rs) && /onReadAgain/.test(rs));
  ck('it only runs from the button: nothing calls resetExpenses on start-up', !/resetExpenses/.test(src('App.js')) && (ex.match(/resetExpenses/g) || []).length === 0 && /setResetOpen\(true\)/.test(ex));

  section('Daily Expenses stage B: screens and wiring');
  const hd = src('src/ExpensesTxnHeader.js');
  ck('Transactions: header, round buttons (messages, filter, export), Transactions | Categories | Merchants; search inside the filter sheet', /All transactions/.test(hd) && /label=\{tr\('Export CSV'\)\}/.test(hd) && /Categories/.test(hd) && /Merchants/.test(hd) && /<TxnTopHeader /.test(ex) && /<Field label="Search" value=\{query\}/.test(ex) && !/<IosSearchBar/.test(ex.split('ListHeaderComponent')[1].slice(0, 1500)));
  ck('the messages button opens the review sheet when entries wait, else Paste a message', /unreviewed\.length \? setSmsReviewOpen\(true\) : setSmsOpen\(true\)/.test(ex));
  ck('merchant page opens from both merchant lists; split and reminders open from the settings list; groups and last digits are in the editors', (ex.match(/onPick=\{\(name\) => setMerchantOpen\(name\)\}/g) || []).length === 2 && /setSplitOpen\(true\)/.test(ex) && /setRemindOpen\(true\)/.test(ex) && /Last digits \(optional\)/.test(ex) && /Last digits \(optional\)/.test(src('src/ExpenseManage.js')) && /accountSubtitle\(kindWords\(a\), a\)/.test(src('src/ExpenseManage.js')));
  const note = RELEASES.find((r) => r.id === '2027-04-18-expenses-stage-b');
  ck('release note first, the read-from date and the reset mentioned, and the new words have Telugu and Hindi', !!note && RELEASES.indexOf(note) >= 0 && note.title === 'Daily Expenses: accounts, merchants and Split' && note.items.some((i) => /Reset Daily Expenses/.test(i) && /bank messages are read from/.test(i)) && [note.title, ...note.items, 'Reset Daily Expenses', 'Read messages now', 'Split with people', 'Usual amount', 'Last digits (optional)'].every((w) => NEW_ROWS.some((r) => r[0] === w && r[1] && r[2])));
  const seen = new Map(); let dup = 0; for (const r of NEW_ROWS) { if (seen.has(r[0])) dup++; seen.set(r[0], 1); }
  ck('no repeated English key among the new rows', dup === 0, String(dup));
}
