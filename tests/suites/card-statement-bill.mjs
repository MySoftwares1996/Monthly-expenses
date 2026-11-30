import { cardBill, cardAccountInfo, cardDueReminders } from '../../src/cardAccountCore.js';

// Axis Bank NEO as on the owner's phone: statement on the 10th, due on the 30th. ₹5,068.70 was owed when the available credit was set (12 Nov).
const axis = { id: 'axis', name: 'Axis Bank NEO ••9356', kind: 'credit card', opening: 0, creditLimit: 52000, availableCredit: 46931.3, availableAsOf: '2026-11-12', statementDay: 10, dueDay: 30 };
const at = (d, h = 12) => new Date(2026, 10, d, h).toISOString();
const spend = (d, amount) => ({ id: `s${d}`, type: 'expense', account: 'axis', amount, at: at(d) });
const payIn = (d, amount) => ({ id: `p${d}`, type: 'transfer', account: 'icici', toAccount: 'axis', amount, at: at(d) });

export async function run({ ck, section }) {
  section('Card statement bill: a fixed amount, later spends go to the next statement');
  const zomato = spend(18, 533.54);
  const now = new Date(2026, 10, 26, 8, 0);
  const b = cardBill(axis, [zomato], now);
  ck('the bill is what was owed on the statement (₹5,068.70), not everything owed now', b && Math.abs(b.amount - 5068.7) < 0.01 && b.due.getDate() === 30 && b.statement.getDate() === 10);
  const info = cardAccountInfo(axis, -5602.24, now, [zomato]);
  ck('the card shows that bill and its due date', info.bill.amount === b.amount && info.due.getDate() === 30 && info.owed === 5602.24);

  section('Card statement bill: paying it clears the due and the reminders');
  const paid = [zomato, payIn(29, 5068.7)];
  const pb = cardBill(axis, paid, new Date(2026, 10, 29, 8, 0));
  ck('the full payment after the statement makes the bill paid', pb && pb.paid && pb.amount === 0);
  const pi = cardAccountInfo(axis, -533.54, new Date(2026, 10, 29, 8, 0), paid);
  ck('no due date is shown any more, and the card still owes only the new spend', pi.due === null && pi.owed === 533.54);
  ck('no reminder for it, even though the card owes the new ₹533.54', cardDueReminders([axis], { axis: -533.54 }, new Date(2026, 10, 29, 8, 0), paid).length === 0);
  const half = cardBill(axis, [zomato, payIn(25, 1000)], now);
  ck('a part payment takes the bill down and the reminder names what is left', Math.abs(half.amount - 4068.7) < 0.01 && cardDueReminders([axis], { axis: -4602.24 }, now, [zomato, payIn(25, 1000)])[0].body.includes('4,068.7'));

  section('Card statement bill: when the due date is over the bill is over');
  ck('on 1 Dec the 30 Nov bill is closed, paid or not, and its due is gone', cardBill(axis, [zomato], new Date(2026, 11, 1, 8, 0)) === null);
  ck('the day after, no reminder is made for it', cardDueReminders([axis], { axis: -5602.24 }, new Date(2026, 11, 1, 8, 0), [zomato]).length === 0);
  const next = cardBill(axis, [zomato, spend(14, 400)], new Date(2026, 11, 11, 8, 0));
  ck('after the next statement (10 Dec) a new bill starts, due 30 Dec, holding the spends up to that day', next && next.due.getMonth() === 11 && next.due.getDate() === 30 && next.statement.getDate() === 10);

  section('Card statement bill: spends after the statement are not in the bill');
  const more = cardBill(axis, [zomato, spend(20, 900)], now);
  ck('a spend after the statement day does not raise the bill', Math.abs(more.amount - 5068.7) < 0.01);

  section('Card bill payment: the Loans list and the Add transaction choice');
  const { creditCardDues } = await import('../../src/netWorthCore.js');
  const db = { expenses: { accounts: [axis, { id: 'icici', name: 'ICICI Bank AC', kind: 'bank', opening: 100000 }], txns: [zomato, { ...payIn(29, 5068.7), billPay: true }] } };
  const dues = creditCardDues(db, new Date(2026, 10, 29, 9, 21));
  ck('a card whose bill is paid owes only its new spend and shows no due date in Loans', dues.length === 1 && dues[0].amount === 533.54 && dues[0].due === null);
  const fs = await import('node:fs');
  const add = fs.readFileSync(new URL('../../src/screens/AddTransaction.js', import.meta.url), 'utf8');
  ck('Add transaction offers a Bill payment chip that is saved as a marked transfer', /key: 'billpay', label: 'Bill payment'/.test(add) && /billPay: true/.test(add));
  const { isBillPayment } = await import('../../src/cardAccountCore.js');
  const accts = [axis, { id: 'icici', name: 'ICICI Bank AC', kind: 'bank' }, { id: 'cash', name: 'Cash', kind: 'cash' }];
  ck('every payment into a credit card is a bill payment, marked or not, and a card message pair too', isBillPayment(payIn(29, 100), accts) && isBillPayment({ type: 'transfer', toAccount: null, cardPay: true }, accts) && isBillPayment({ type: 'transfer', toAccount: 'cash', billPay: true }, accts));
  ck('a transfer between other accounts and any spend stay as they were', !isBillPayment({ type: 'transfer', account: 'icici', toAccount: 'cash' }, accts) && !isBillPayment(spend(3, 10), accts));
  ck('the chosen type is worked out AFTER the bill payment state exists (before it, Bill payment could never be chosen), and the four choices stay on one line', add.indexOf('const [billPay, setBillPay]') > 0 && add.indexOf('const [billPay, setBillPay]') < add.indexOf('const typeKey') && (add.match(/value=\{typeKey\}[^>]*oneLine/g) || []).length === 2);
}
