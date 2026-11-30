import fs from 'node:fs';
import { countState, whereOf } from '../../src/txnWhereCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Transactions: counted or not, and where from');
  const now = new Date(2026, 10, 4, 12).getTime();
  const at = (d) => new Date(2026, 10, d, 10).toISOString();
  ck('a normal spend is Counted, one marked not-an-expense is Not counted (you marked it), a later one is Planned',
    countState({ type: 'spend', at: at(3) }, now).state === 'counted' && countState({ type: 'spend', at: at(3), isExpense: false }, now).reason === 'you marked it' && countState({ type: 'spend', at: at(6) }, now).state === 'planned');
  ck('a transfer is Not counted (transfer), or (card payment) when tagged; income has no badge',
    countState({ type: 'transfer', at: at(3) }, now).reason === 'transfer' && countState({ type: 'transfer', at: at(3), tags: ['Card payment'] }, now).reason === 'card payment' && countState({ type: 'income', at: at(3) }, now).state === null);
  const accts = [{ id: 'a1', name: 'HDFC Bank AC' }, { id: 'a2', name: 'Cash' }, { id: 'a3', name: 'Axis Bank NEO ••9356' }];
  ck('where: the account (bank, cash); a transfer shows both sides; nothing when unknown',
    whereOf({ type: 'spend', account: 'a1', cardLabel: 'Axis NEO ••9356' }, accts).kind === 'bank' && whereOf({ type: 'spend', account: 'a1' }, accts).text === 'HDFC Bank AC'
    && whereOf({ type: 'spend', account: 'a2' }, accts).kind === 'cash' && whereOf({ type: 'transfer', account: 'a1', toAccount: 'a3' }, accts).text === 'HDFC Bank AC → Axis Bank NEO ••9356' && whereOf({ type: 'spend', account: 'zz' }, accts) === null);
  const e = src('src/screens/Expenses.js');
  ck('the row shows the pills (TxnPill) from txnWhereCore and the old NOT COUNTED badge beside the title is gone', /TxnPill/.test(e) && /countState\(x\)/.test(e) && /whereOf\(x, ROW_ACCOUNTS\.list\)/.test(e) && !/<CountBadge x=\{x\} \/>/.test(e));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-08-txn-badges');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
