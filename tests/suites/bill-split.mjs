import { parsePeople, equalShares, shareProblem, buildShared, balances, settleEntry, balanceTotals } from '../../src/billSplit.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
import fs from 'node:fs';

export async function run({ ck, section }) {
  section('Bill split: people and equal shares');
  ck('names are trimmed, deduped (any case), "me" and blanks dropped', parsePeople(' Ravi, asha ,RAVI,,me; Kiran ').join('|') === 'Ravi|asha|Kiran');
  const sh = equalShares(100, ['A', 'B']);
  ck('odd paise go to the first people and the shares add up', sh.me === 33.34 && sh.A === 33.33 && sh.B === 33.33 && Math.round((sh.me + sh.A + sh.B) * 100) === 10000);
  ck('no people: nothing shared', buildShared(500, [], 'me').shared === null && buildShared(500, [], 'me').amount === 500);
  const mine = buildShared(900, ['Ravi', 'Asha'], 'me');
  ck('you paid: amount stays the whole bill', mine.amount === 900 && mine.shared.paidBy === 'me' && mine.shared.shares.Ravi === 300);
  const theirs = buildShared(900, ['Ravi', 'Asha'], 'ravi');
  ck('someone else paid: amount is just your share, payer name kept as typed', theirs.amount === 300 && theirs.shared.paidBy === 'Ravi' && theirs.shared.total === 900);
  ck('unknown payer is refused, blank total is refused', shareProblem(900, ['Ravi'], 'Zed') && shareProblem(0, ['Ravi'], 'me') && shareProblem(900, ['Ravi'], 'Ravi') === null && shareProblem(0, [], 'me') === null);

  section('Bill split: who owes whom');
  const e1 = { id: '1', amount: 900, shared: mine.shared };
  const e2 = { id: '2', amount: 300, shared: buildShared(600, ['Ravi'], 'Ravi').shared };
  const e3 = { id: '3', amount: 50 };                                       // an old entry without the field
  let rows = balances([e1, e2, e3]);
  ck('Ravi owes 300, owes back 300 (net 0 -> hidden); Asha owes 300', rows.length === 1 && rows[0].person === 'Asha' && rows[0].net === 300);
  rows = balances([e1]);
  ck('both owe you, biggest first by amount', rows.length === 2 && rows.every((r) => r.net === 300));
  ck('old data: no balances', balances([e3], undefined).length === 0 && balances().length === 0);
  const owe = balances([{ shared: buildShared(1000, ['Ravi'], 'Ravi').shared }]);
  ck('someone else paid: you owe them your share', owe[0].person === 'Ravi' && owe[0].net === -500);
  const se = settleEntry(rows[0], { id: 's1', at: 'X' });
  ck('settling what they owe is an "in" settlement of that amount', se.dir === 'in' && se.amount === 300 && se.person === rows[0].person);
  ck('settling clears the balance', balances([e1], [se]).length === 1);
  ck('settling what you owe is an "out" settlement and clears it', (() => { const s = settleEntry(owe[0], { id: 's2' }); return s.dir === 'out' && balances([{ shared: buildShared(1000, ['Ravi'], 'Ravi').shared }], [s]).length === 0; })());
  ck('partial settlement leaves the rest', balances([e1], [{ person: 'asha', amount: 100, dir: 'in' }]).find((r) => r.person === 'Asha').net === 200);
  ck('already even: no settlement', settleEntry({ person: 'A', net: 0 }) === null);
  const tot = balanceTotals([{ net: 300 }, { net: -120.5 }, { net: 50 }]);
  ck('totals: owed to you and what you owe', tot.owedToYou === 350 && tot.youOwe === 120.5);

  section('Bill split: wiring and translations');
  const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  ck('Add screen saves the optional shared field', /row\.shared = groupId/.test(src('src/screens/AddTransaction.js')));
  ck('Money insights shows the balance card with settlements', /BalanceCard txns=\{txns\} settlements=/.test(src('src/screens/Expenses.js')));
  const keys = NEW_ROWS.map((r) => r[0]);
  ck('no duplicate English keys in the rows', new Set(keys).size === keys.length);
  for (const k of ['Settle up', 'You are owed', 'Who owes whom', 'Who paid', 'I paid', 'Split with people', 'owes you {amt}', 'you owe {amt}']) {
    const r = NEW_ROWS.find((x) => x[0] === k);
    ck(`Telugu and Hindi for "${k}"`, !!(r && r[1] && r[2]));
  }

  const exSrc = (await import('node:fs')).readFileSync(new URL('../../src/screens/Expenses.js', import.meta.url), 'utf8');
  ck('Expenses calls the bill-split balances under its own name (a local "balances" list once shadowed it and broke the Insights tab)', /import \{ balances as splitBalances \} from '..\/billSplit'/.test(exSrc) && /splitBalances\(txns,/.test(exSrc) && !/[^.\w]balances\(txns/.test(exSrc));
}
