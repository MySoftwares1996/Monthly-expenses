import fs from 'node:fs';
import { tabFor, barTabOf, NEW_TABS, monthCard, todayEntries, keypad, amountOf, shown, chipCategories, defaultAccount, problemOf, buildEntry, ringSegments, arcPath, KEYS } from '../../src/expensesHomeCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('The new Daily Expenses: tabs, Home figures, keypad, categories, the saved entry');
  ck('tabs: Home, History, Insights, Accounts; the old names map onto them (dashboard is Home), the month overview lights Home', NEW_TABS.map((x) => x[0]).join() === 'home,all,manage,insights' && tabFor('dashboard') === 'home' && tabFor('all') === 'all' && tabFor('manage') === 'manage' && tabFor('insights') === 'insights' && tabFor(undefined) === 'home' && tabFor('zzz') === 'home' && barTabOf('dashboard') === 'home' && barTabOf('all') === 'all');
  const m = monthCard({ spent: 15646, budget: 40423, daysLeft: 25, perDay: 991 });
  ck('month card: 15,646 of 40,423 leaves 24,777, 39% of the bar, 991 a day for 25 days', m.left === 24777 && Math.round(m.pct * 100) === 39 && m.line.kind === 'left' && m.line.perDay === 991 && m.line.days === 25);
  ck('month card: over the budget says how much over; no budget says none', monthCard({ spent: 500, budget: 400, daysLeft: 3 }).line.kind === 'over' && monthCard({ spent: 500, budget: 400, daysLeft: 3 }).line.over === 100 && monthCard({ spent: 10, budget: 0 }).line.kind === 'none' && monthCard({ spent: 10, budget: 0 }).pct === 0);
  const now = new Date(2026, 10, 6, 15, 0);
  const at = (d, h) => new Date(2026, 10, d, h).toISOString();
  const txns = [
    { id: 'a', type: 'spend', amount: 150, category: 'Food', main: 'Wants', account: 'bank', at: at(6, 3) },
    { id: 'b', type: 'spend', amount: 1262, category: 'Groceries', main: 'Needs', sub: 'Veg', account: 'card', at: at(6, 14) },
    { id: 'c', type: 'spend', amount: 40, category: 'Groceries', main: 'Needs', account: 'card', at: at(5, 10) },
    { id: 'd', type: 'spend', amount: 9, category: 'Food', needsReview: true, account: 'bank', at: at(6, 9) },
    { id: 'e', type: 'income', amount: 52000, category: 'Salary', account: 'bank', at: at(1, 9) },
    { id: 'f', type: 'spend', amount: 70, category: 'Travel', account: 'bank', at: at(4, 9) },
  ];
  ck("today's entries: only today's, not those waiting for review, newest first", todayEntries(txns, now).map((x) => x.id).join() === 'b,a');
  ck('keypad: digits, one point, two decimals, no leading zeros, nine digits, delete', keypad('', '5') === '5' && keypad('5', '0') === '50' && keypad('0', '0') === '0' && keypad('0', '7') === '7' && keypad('', '.') === '0.' && keypad('1.5', '.') === '1.5' && keypad('1.25', '9') === '1.25' && keypad('12', '⌫') === '1' && keypad('', '⌫') === '' && keypad('123456789', '1') === '123456789' && keypad('3', 'x') === '3' && KEYS.length === 12);
  ck('the typed amount: 0 when nothing, the number otherwise; shown with ₹ and commas', amountOf('') === 0 && amountOf('0.') === 0 && amountOf('340') === 340 && amountOf('12.5') === 12.5 && shown('') === '₹0' && shown('1234567') === '₹1,234,567' && shown('12.') === '₹12.' && shown('7.5') === '₹7.5');
  const chips = chipCategories(txns, 'spend', ['Food', 'Travel', 'Bills', 'Unknown'], { now: now.getTime() });
  ck('category chips: the most used first (Groceries twice) with the main and sub it was last filed under, then the saved list; Unknown is never offered; income has its own', chips[0].category === 'Groceries' && chips[0].main === 'Needs' && chips[0].sub === 'Veg' && chips.some((c) => c.category === 'Bills') && !chips.some((c) => c.category === 'Unknown') && chipCategories(txns, 'income', ['Salary', 'Refund'], { now: now.getTime() })[0].category === 'Salary');
  const accounts = [{ id: 'cash' }, { id: 'bank' }, { id: 'card' }];
  ck('the account: last used for the category, else the most used, else Cash, else the first', defaultAccount({ categoryAccounts: { Food: { account: 'card' } }, category: 'Food', txns, accounts, cashId: 'cash', now: now.getTime() }) === 'card'
    && defaultAccount({ category: 'Nothing', txns, accounts, cashId: 'cash', now: now.getTime() }) === 'bank'
    && defaultAccount({ txns: [], accounts, cashId: 'cash' }) === 'cash' && defaultAccount({ txns: [], accounts: [{ id: 'x' }] }) === 'x' && defaultAccount({ txns: [], accounts: [] }) === null);
  ck('what is missing is said in words: no amount, no account', problemOf({ typed: '', account: 'bank' }) === 'Type an amount first.' && problemOf({ typed: '5', account: null }) === 'Choose an account.' && problemOf({ typed: '5', account: 'bank' }) === '' && problemOf({ typed: '5', type: 'transfer', account: null }) === '');
  const row = buildEntry({ id: 'x1', type: 'spend', typed: '340', party: ' Swiggy ', category: 'Food', main: 'Wants', account: 'bank', at: at(6, 15) });
  ck('the saved spend has the shape AddTransaction saves (same keys, manual, not waiting for review)', row.id === 'x1' && row.amount === 340 && row.party === 'Swiggy' && row.type === 'spend' && row.isExpense === true && row.main === 'Wants' && row.category === 'Food' && row.account === 'bank' && row.mode === null && !('cardId' in row) && row.source === 'manual' && row.needsReview === false && Array.isArray(row.tags) && row.repeats === false && row.note === '' && Array.isArray(row.attachments));
  const inc = buildEntry({ id: 'x2', type: 'income', typed: '52000', category: 'Salary', account: 'bank' });
  ck('the saved income has no main category, is not an expense, carries no card, and an empty payee is Unknown', inc.type === 'income' && inc.isExpense === false && inc.main === null && !('cardId' in inc) && inc.party === 'Unknown');
  const segs = ringSegments([{ label: 'Groceries', value: 5900 }, { label: 'Food', value: 3750 }, { label: 'Travel', value: 2810 }, { label: 'Bills', value: 1850 }, { label: 'A', value: 900 }, { label: 'B', value: 436 }]);
  ck('the ring: the biggest four and the rest as Other, positions add up to the whole', segs.length === 5 && segs[4].label === 'Other' && Math.abs(segs[4].end - 1) < 1e-9 && segs[0].label === 'Groceries' && segs.every((s, i) => i === 0 || Math.abs(s.start - segs[i - 1].end) < 1e-9) && ringSegments([]).length === 0 && ringSegments([{ label: 'x', value: 0 }]).length === 0);
  ck('an arc is a path, nothing for an empty span, a full circle as two halves', arcPath(50, 50, 40, 0, 0.25).startsWith('M ') && arcPath(50, 50, 40, 0.3, 0.3) === '' && (arcPath(50, 50, 40, 0, 1).match(/A /g) || []).length === 2);
  const e = src('src/screens/Expenses.js');
  ck('Expenses (iOS look): Home | History | + | Insights | Accounts in the bar, the + opens the sheet, Home draws ExpensesHome, Insights the ring; the old FAB stays only for the other looks', /key: '__add', label: 'Add', center: true/.test(e) && /key === '__add' \? navigation\.navigate\('AddTransaction', \{\}\)/.test(e) && /<ExpensesHome/.test(e) && /<ExpensesRing/.test(e) && /\{!t\.ios && <Pressable\s+onPress=\{\(\) => navigation\.navigate\('AddTransaction', \{\}\)\}/.test(e) && /t\.ios \? tabFor\(route\?\.params\?\.tab\)/.test(e));
  const q = src('src/QuickAddSheet.js'); const add = src('src/screens/AddTransaction.js');
  ck('the + sheet: Expense | Income | Transfer, a keypad, category chips, Paid from, payee, date, Save and More options; it saves with buildEntry and the same checks; AddTransaction still starts voice or scan with the auto param', /buildEntry\(/.test(q) && /KEYS\.map/.test(q) && /rememberAccount\(/.test(q) && /checkDailyLimit\(/.test(q) && /findDuplicate\(/.test(q) && /More options/.test(q) && /AddTransaction', \{ prefill/.test(q) && /route\.params\?\.auto/.test(add));
  ck('the bar draws a round centre button for a tab with center: true', /x\.center/.test(src('src/iosChrome.js')));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-12-expenses-new-ui');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((x) => translate(x, 'te') !== x && translate(x, 'hi') !== x));
}
