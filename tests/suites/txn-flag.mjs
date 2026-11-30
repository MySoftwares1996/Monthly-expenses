import fs from 'node:fs';
import { flagPill, setExpenseFlag, setEntryAccount, withMerchantFlag, countsAsExpense } from '../../src/txnFlagCore.js';
import { makeRule, applyRules } from '../../src/expensePlus.js';
import { RELEASES } from '../../src/releaseNotes.js';

const src = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Transactions rows: bank, Expense / Not expense pill and its sheet');
  const now = Date.now();
  const sp = { id: 'a', type: 'spend', amount: 320, party: 'Blinkit', category: 'Groceries', main: 'Needs', account: 'hdfc', at: new Date(now - 3600e3).toISOString() };
  ck('a counted spend carries the green Expense pill', flagPill(sp, now)?.tone === 'ok');
  ck('a spend marked not an expense carries the grey pill', flagPill({ ...sp, isExpense: false }, now)?.tone === 'off');
  ck('a spend dated ahead is Planned', flagPill({ ...sp, at: new Date(now + 864e5).toISOString() }, now)?.tone === 'plan');
  ck('income and transfers carry no pill', flagPill({ ...sp, type: 'income' }, now) === null && flagPill({ ...sp, type: 'transfer' }, now) === null);
  const txns = [sp, { ...sp, id: 'b' }];
  const off = setExpenseFlag(txns, 'a', false);
  ck('flipping one entry changes only that entry', off[0].isExpense === false && off[1] === txns[1] && !countsAsExpense(off[0]) && countsAsExpense(off[1]));
  ck('switching it back counts it again', countsAsExpense(setExpenseFlag(off, 'a', true)[0]));
  const moved = setEntryAccount(txns, 'a', 'icici');
  ck('changing the bank moves only that entry and drops a stale card label', moved[0].account === 'icici' && moved[1] === txns[1] && !moved[0].cardLabel);
  ck('a transfer keeps its two sides', setEntryAccount([{ id: 't', type: 'transfer', account: 'x', toAccount: 'y' }], 't', 'z')[0].account === 'x');
  const r1 = withMerchantFlag([], { ...sp, party: 'Blinkit' }, { isExpense: false, account: 'hdfc' }, makeRule);
  ck('"do the same next time" files a merchant rule with the flag and bank', r1.length === 1 && r1[0].isExpense === false && r1[0].account === 'hdfc' && r1[0].category === 'Groceries');
  const r2 = withMerchantFlag(r1, { ...sp, category: 'Other' }, { isExpense: true }, makeRule);
  ck('an existing rule for the name is updated and keeps its category', r2.length === 1 && r2[0].isExpense === true && r2[0].category === 'Groceries' && r2[0].id === r1[0].id);
  ck('an entry without a category files nothing', withMerchantFlag([], { ...sp, category: null }, { isExpense: false }, makeRule).length === 0);
  const applied = applyRules([{ type: 'spend', party: 'Blinkit', amount: 5, category: 'Groceries' }], r1)[0];
  ck('a later entry with that name is not an expense and takes the bank', applied.isExpense === false && applied.account === 'hdfc');
  ck('a row that already has its own bank / flag keeps it', applyRules([{ type: 'spend', party: 'Blinkit', amount: 5, category: 'Groceries', account: 'sbi', isExpense: true }], r1)[0].account === 'sbi');
  const e = src('src/screens/Expenses.js');
  ck('the row shows the bank in blue under the date and a tappable pill', /\{!!bank && <Text/.test(e) && /ROW_ACTIONS\.openFlag/.test(e) && /tr\('Not expense'\)/.test(e) && /bank\.text/.test(e));
  ck('the sheet is mounted and writes through update', /<TxnFlagSheet/.test(e) && /setExpenseFlag\(txns, flagId/.test(e));
  const sh = src('src/TxnFlagSheet.js');
  ck('the sheet has the switch, the bank picker, the remember row and Done', /Count as an expense/.test(sh) && /SOURCES\.account/.test(sh) && /Do the same for/.test(sh) && /title="Done"/.test(sh));
  const note = RELEASES.find((x) => x.id === '2027-04-26-row-bank-expense');
  ck('the release note exists', !!note && note.items.length === 2);
}
