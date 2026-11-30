import fs from 'node:fs';
import { isSenderId, bankFromSender, friendlyPayee, modeSuffix, senderCode } from '../../src/senderNameCore.js';
import { rowPill, accountLabel, rowTitle, rowSpeech } from '../../src/txnRowCore.js';
import { todayTotal, wholeRupees } from '../../src/expensesHomeCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('A cleaner Daily Expenses: sender names, one pill, today total, one header row');
  ck('sender ids are recognised, shop names and ordinary words are not',
    isSenderId('AX-YESBNK-S') && isSenderId('AD-RBLBNK-S') && isSenderId('JD-HDFCBK-S') && isSenderId('VM-ICICIB') && !isSenderId('Blinkit') && !isSenderId('PAY*BLINKIT') && !isSenderId('Kings Restaurant') && !isSenderId('') && !isSenderId('ax-yesbnk-s') && senderCode('AX-YESBNK-S') === 'YESBNK');
  const names = { 'AX-YESBNK-S': 'Yes Bank', 'AD-RBLBNK-S': 'RBL Bank', 'JD-HDFCBK-S': 'HDFC Bank', 'VM-ICICIB': 'ICICI Bank', 'AD-AXISBK-S': 'Axis Bank', 'VK-SBIINB': 'SBI', 'JM-KOTAKB': 'Kotak', 'AX-IDFCFB-S': 'IDFC First', 'BP-PNBSMS': 'PNB', 'AD-CANBNK-S': 'Canara Bank', 'VD-INDUSB': 'IndusInd', 'AX-ZZZBNK-S': 'Zzz Bank' };
  ck('the bank is read from the id (12 examples, an unknown XXXBNK id becomes "Xxx Bank")', Object.entries(names).every(([id, n]) => bankFromSender(id) === n) && bankFromSender('AB-QWERTY') === '' && bankFromSender('Blinkit') === '');
  ck('the mode adds UPI / Card / ATM and nothing else', modeSuffix('UPI') === ' · UPI' && modeSuffix('Credit Card') === ' · Card' && modeSuffix('ATM') === ' · ATM' && modeSuffix('Bank') === '' && modeSuffix(undefined) === '');
  ck('friendlyPayee: a sender id becomes "Yes Bank · UPI"; a real payee is left exactly as it is; an unknown id stays', friendlyPayee({ party: 'AX-YESBNK-S', mode: 'UPI' }) === 'Yes Bank · UPI' && friendlyPayee({ party: 'AD-RBLBNK-S', mode: 'Credit Card' }) === 'RBL Bank · Card' && friendlyPayee({ party: 'JD-HDFCBK-S' }) === 'HDFC Bank' && friendlyPayee({ party: 'PATLOLLA JAGADEESHWAR', mode: 'UPI' }) === 'PATLOLLA JAGADEESHWAR' && friendlyPayee({ party: 'AB-QWERTY' }) === 'AB-QWERTY' && rowTitle({}) === 'Unknown');
  const now = new Date(2026, 10, 6, 12).getTime();
  const at = (d) => new Date(2026, 10, d, 10).toISOString();
  ck('one pill only: nothing for a counted spend or income; Not counted (reason) for a transfer or a marked entry; Planned for a later date',
    rowPill({ type: 'spend', at: at(6) }, now) === null && rowPill({ type: 'income', at: at(6) }, now) === null && rowPill({ type: 'transfer', at: at(6) }, now).reason === 'transfer' && rowPill({ type: 'spend', at: at(6), isExpense: false }, now).reason === 'you marked it' && rowPill({ type: 'spend', at: at(9) }, now).tone === 'plan');
  const accts = [{ id: 'a1', name: 'Yes Bank ••6909' }, { id: 'a2', name: 'Cash' }];
  const lab = accountLabel({ type: 'spend', account: 'a1' }, accts);
  ck('the account label sits under the amount: bank name, 💵 for cash, 💳 for a card, nothing on a transfer', lab.text === 'Yes Bank ••6909' && lab.icon === '' && accountLabel({ type: 'spend', account: 'a2' }, accts).icon === '💵' && accountLabel({ type: 'transfer', account: 'a1', toAccount: 'a2' }, accts) === null);
  const tr = (k) => k;
  const say = rowSpeech({ party: 'AX-YESBNK-S', mode: 'UPI', type: 'spend', at: at(6), account: 'a1' }, accts, { tr, amount: '−₹2,750', now });
  ck('the spoken row has the name, the amount, the account and whether it counts', say === 'Yes Bank · UPI. −₹2,750. Yes Bank ••6909. Counted');
  ck('today total: counted spends only (a not-counted one, income and an entry waiting for review are left out), refunds take off',
    todayTotal([{ type: 'spend', amount: 2750 }, { type: 'spend', amount: 260 }, { type: 'spend', amount: 500, isExpense: false }, { type: 'income', amount: 52000 }, { type: 'spend', amount: 100, needsReview: true }, { type: 'spend', amount: -50 }]) === 2960 && wholeRupees(9360.2) === 9360);
  const e = src('src/screens/Expenses.js'); const h = src('src/ExpensesHome.js');
  ck('Expenses draws its own top row on iOS (ownHeader, a ‹ and Expenses, the short month chip, the gear) and the big greeting is gone',
    /useScreenActions\(t\.ios \? \{ ownHeader: true \} : undefined\)/.test(e) && /ExpensesBack/.test(e) && /shortPeriod\(mk\)/.test(e) && !/Hi \{name\}/.test(h) && !/firstName/.test(h));
  ck('Home: the slim month card with Set a budget, the Review link, and TODAY with the day total', /Set a budget/.test(h) && /Review ›/.test(h) && /todayTotal\(rows\)/.test(h) && /Spent in \{month\}/.test(h));
  ck('the iOS row uses the friendly title, the account under the amount and the one pill; the old pills stay for the other looks', /rowTitle\(x\)/.test(e) && /flagPill\(x\)/.test(e) && /whereOf\(x, ROW_ACCOUNTS\.list\)/.test(e) && /rowSpeech\(/.test(e) && /if \(t\.ios\) \{/.test(e));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-13-expenses-clean');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
