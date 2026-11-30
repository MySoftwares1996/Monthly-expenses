import fs from 'node:fs';
import { effectOn, accountTransactions, groupByMonth, monthFlow } from '../../src/accountTxnCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Account transactions');
  const tx = [
    { id: '1', type: 'income', amount: 8000, at: '2026-11-01T10:00:00', account: 'a', party: 'Salary' },
    { id: '2', type: 'spend', amount: 1200, at: '2026-11-02T10:00:00', account: 'a', party: 'Ravi Stores', category: 'Groceries' },
    { id: '3', type: 'transfer', amount: 2027, at: '2026-11-02T12:00:00', account: 'a', toAccount: 'card', party: 'a → card' },
    { id: '4', type: 'spend', amount: 640, at: '2026-11-03T10:00:00', account: 'card', party: 'Swiggy', tags: ['food'] },
    { id: '5', type: 'spend', amount: 99, at: '2026-10-30T10:00:00', account: 'a', party: 'Rent' },
    { id: '6', type: 'spend', amount: 5, at: '2026-11-03T11:00:00', account: 'a', party: 'Pending', needsReview: true },
  ];
  ck('money in is +, out is −, a transfer moves both ends, other accounts are 0', effectOn(tx[0], 'a') === 8000 && effectOn(tx[1], 'a') === -1200 && effectOn(tx[2], 'a') === -2027 && effectOn(tx[2], 'card') === 2027 && effectOn(tx[1], 'card') === 0);
  const a = accountTransactions(tx, 'a');
  ck('an account\'s entries are its own, newest first, without unconfirmed ones', a.map((x) => x.id).join() === '3,2,1,5');
  ck('the card sees its spend and the payment into it', accountTransactions(tx, 'card').map((x) => x.id).join() === '4,3');
  ck('filters: in, out, payments, search, dates', accountTransactions(tx, 'a', { kind: 'in' }).length === 1 && accountTransactions(tx, 'a', { kind: 'out' }).length === 3 && accountTransactions(tx, 'card', { kind: 'payment' }).length === 1
    && accountTransactions(tx, 'a', { query: 'ravi' }).length === 1 && accountTransactions(tx, 'card', { query: 'food' }).length === 1 && accountTransactions(tx, 'a', { from: new Date('2026-11-02'), to: new Date('2026-11-02') }).length === 2);
  ck('grouped by month, newest first', groupByMonth(a).map((g) => g.key).join() === '2026-11,2026-10');
  const fl = monthFlow(tx, 'a', '2026-11');
  ck('this month in and out', fl.inflow === 8000 && fl.outflow === 3227);
  const m = src('src/ExpenseManage.js'); const e = src('src/screens/Expenses.js');
  ck('a row in Manage opens the account\'s entries; Update balance and Edit stay on that page', /setTxFor\(a\)/.test(m) && /<AccountTxnSheet/.test(m) && /onUpdateBalance=/.test(m) && /onEditAccount\(a\)/.test(m) && /onOpenEntry=\{\(x\) => navigation\.navigate\('AddTransaction', \{ edit: x \}\)\}/.test(e));
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r])); const rel = RELEASES.find((r) => r.id === '2027-03-22-account-transactions');
  ck('a release note with Telugu and Hindi', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
}
