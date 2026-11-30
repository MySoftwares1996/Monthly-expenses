import fs from 'node:fs';
import { creditSetup, cardAccountInfo, cardDueReminders, countsAfter, dueChoice, nextUnpaidDue } from '../../src/cardAccountCore.js';
import { accountSummaries, ALL_MONTHS } from '../../src/expenseFilter.js';
import { SOURCES } from '../../src/optionSources.js';
import { creditCardDues, netWorth } from '../../src/netWorthCore.js';
import { cardDueSignature, cardBalances } from '../../src/cardDueNotify.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { translate } from '../../src/i18n.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  const at = (m, d, h = 10) => new Date(2026, m - 1, d, h).toISOString();
  const card = { id: 'yes', name: 'Yes Bank ••6909', kind: 'credit card', opening: 0, creditLimit: 100000, availableCredit: 77272.77, availableAsOf: '2026-11-15', statementDay: 15, dueDay: 4 };
  const txns = [
    { id: 'old', type: 'spend', isExpense: true, amount: 9000, account: 'yes', at: at(11, 10) },     // before the date: already inside the available credit
    { id: 'same', type: 'spend', isExpense: true, amount: 700, account: 'yes', at: at(11, 15) },    // on the date: also inside it
    { id: 'spend', type: 'spend', isExpense: true, amount: 1200, account: 'yes', at: at(11, 17) },
    { id: 'pay', type: 'transfer', amount: 5000, account: 'hdfc', toAccount: 'yes', at: at(11, 18) },
  ];

  section('Credit card accounts: limit, available credit and the amount to pay');
  ck('a card with a limit, an available credit and a date is set up; anything missing or odd is an ordinary account', creditSetup(card)?.limit === 100000 && creditSetup({ ...card, creditLimit: 0 }) === null && creditSetup({ ...card, availableAsOf: '' }) === null && creditSetup({ ...card, kind: 'bank' }) === null && creditSetup({ ...card, availableCredit: -5 }) === null);
  ck('only entries AFTER the date count', countsAfter(creditSetup(card), at(11, 16)) && !countsAfter(creditSetup(card), at(11, 15)) && !countsAfter(creditSetup(card), at(11, 14)) && countsAfter(null, at(1, 1)));
  const sum = accountSummaries([card, { id: 'hdfc', name: 'HDFC', kind: 'bank', opening: 50000 }], txns, ALL_MONTHS);
  ck('to pay = limit - available (22,727.23) + spends after the date (1,200) - payments into the card (5,000) = 18,927.23', Math.round(-sum[0].balance * 100) / 100 === 18927.23);
  ck('the bank account that paid it is moved by the payment as before', sum[1].balance === 45000);
  const plain = accountSummaries([{ ...card, creditLimit: undefined, opening: -1000 }], txns, ALL_MONTHS)[0];
  ck('a card without a limit keeps working from its opening balance and every entry', plain.balance === -1000 - 9000 - 700 - 1200 + 5000);
  ck('for a month, entries after the date in that month count and earlier months carry in', Math.round(-accountSummaries([card], txns, '2026-11')[0].balance * 100) / 100 === 18927.23 && Math.round(-accountSummaries([card], txns, '2026-10')[0].balance * 100) / 100 === 22727.23);

  section('Credit card accounts: dates and reminders');
  const NOW = new Date(2026, 11, 31, 8, 0);   // 31 Dec: statement 15 Jan, due 4 Jan -> the 4 Jan bill of the 15 Dec statement
  const info = cardAccountInfo(card, -22727.23, NOW);
  ck('the next statement and due dates come from the two days, with the days to go', info.due.getDate() === 4 && info.due.getMonth() === 0 && info.daysToDue === 4 && info.statement.getDate() === 15 && info.owed === 22727.23 && info.available === 77272.77);
  const rem = cardDueReminders([card], { yes: -22727.23 }, NOW);
  ck('9 am reminders 3, 2 and 1 days before the due day and on it, naming the card and what is owed (3 days before = 1 Jan)', rem.length === 4 && rem.map((r) => `${r.at.getMonth() + 1}/${r.at.getDate()} ${r.at.getHours()}:00`).join() === '1/1 9:00,1/2 9:00,1/3 9:00,1/4 9:00' && /Yes Bank/.test(rem[0].title) && /22,727\.23/.test(rem[0].body));
  ck('reminders already past are not booked; none when nothing is to pay or there is no due day', cardDueReminders([card], { yes: -22727.23 }, new Date(2027, 0, 2, 12)).length === 2 && cardDueReminders([card], { yes: 0 }, NOW).length === 0 && cardDueReminders([{ ...card, dueDay: undefined }], { yes: -5 }, NOW).length === 0);
  const ex = { accounts: [card], txns };
  ck('the signature changes only when a card day or what is owed changes', cardDueSignature(ex) === cardDueSignature({ ...ex }) && cardDueSignature(ex) !== cardDueSignature({ accounts: [card], txns: [...txns, { id: 'n', type: 'spend', isExpense: true, amount: 10, account: 'yes', at: at(11, 20) }] }) && Math.round(-cardBalances(ex).yes) === 18927);

  section('Credit card accounts: saving the fields');
  const db = { expenses: { accounts: [{ id: 'a1', name: 'Axis NEO', kind: 'credit card', opening: 0 }], txns: [] } };
  const up = SOURCES.account.update(db, 'a1', { creditLimit: '60,000', availableCredit: '56739', availableAsOf: '2026-11-16', statementDay: '5', dueDay: '25' });
  const a1 = up.db.expenses.accounts[0];
  ck('limit, available credit, its date and the two days are saved as numbers', !up.error && a1.creditLimit === 60000 && a1.availableCredit === 56739 && a1.availableAsOf === '2026-11-16' && a1.statementDay === 5 && a1.dueDay === 25);
  ck('bad values are refused with a reason: a day over 31, available above the limit, text for money', !!SOURCES.account.update(db, 'a1', { dueDay: '40' }).error && !!SOURCES.account.update(db, 'a1', { creditLimit: '1000', availableCredit: '2000' }).error && !!SOURCES.account.update(db, 'a1', { creditLimit: 'abc' }).error);
  ck('with a limit and an available credit but no date, today is used; empty values remove the fields; a non-card keeps none', /^\d{4}-\d{2}-\d{2}$/.test(SOURCES.account.update(db, 'a1', { creditLimit: '1000', availableCredit: '400' }).db.expenses.accounts[0].availableAsOf) && SOURCES.account.update(up.db, 'a1', { creditLimit: '', dueDay: '' }).db.expenses.accounts[0].creditLimit === undefined && SOURCES.account.update(up.db, 'a1', { kind: 'bank' }).db.expenses.accounts[0].dueDay === undefined);

  section('Credit card accounts: Loans, Net worth and the screens');
  const cdb = { expenses: { accounts: [card, { id: 'hdfc', name: 'HDFC', kind: 'bank', opening: 50000 }], txns }, loans: { items: [] } };
  const dues = creditCardDues(cdb, NOW);
  ck('Loans and Net worth get the same amount to pay, and the due date', dues.length === 1 && dues[0].amount === 18927.23 && dues[0].daysToDue === 4 && netWorth(cdb, NOW).sources.find((s) => s.key === 'cards').amount === 18927.23);
  const ex2 = read('src/screens/Expenses.js'); const lo = read('src/screens/Loans.js'); const at2 = read('src/ExpensesAccountsTab.js'); const app = read('App.js');
  ck('the account sheet has the limit, available credit, date, statement day and due day for a credit card', /Total credit limit \(₹\)/.test(ex2) && /Available credit as on/.test(ex2) && /Statement day \(1-31\)/.test(ex2) && /Due day \(1-31\)/.test(ex2) && /editAcct\.kind === 'credit card'/.test(ex2) && /setEditAcct\(acctDraft\(a\)\)/.test(ex2));
  ck('the account list shows To pay, the limit, what is available and the statement and due dates', /tr\('To pay'\)/.test(at2) && /Statement/.test(at2) && /card\.daysToDue/.test(at2) && /card=\{card\}/.test(read('src/ExpenseManage.js')));
  ck('Loans shows the due date on each card; the reminders are booked with the other tools', /c\.daysToDue/.test(lo) && /syncCardDueReminders\(cardLive\.current\.expenses, ring\)/.test(app) && /cardSig\]/.test(app));
  ck('the Cards tool is not touched by this', !/cardAccountCore|creditLimit/.test(read('src/screens/Cards.js')) && !/cardAccountCore|creditLimit/.test(read('src/CardsWallet.js')));
  const rel = RELEASES.find((r) => r.id === '2027-06-29-card-limit');
  ck('a release note, translated', !!rel && [rel.title, ...rel.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));

  section('Credit card accounts: the first-entry question about the last bill, and the Receivables / Payables tabs');
  const hdfc = { id: 'h', name: 'HDFC Bank Card ••8691', kind: 'credit card', statementDay: 31, dueDay: 21 };
  const T = new Date(2026, 10, 18, 9);   // 18 Nov: the 31 Oct statement is due 21 Nov; the coming one (30 Nov) is due 21 Dec
  const ch = dueChoice(hdfc, T);
  ck('statement 31, due 21 on 18 Nov: the last statement\'s bill (21 Nov) is still ahead, so the app asks; the one after it is 21 Dec', !!ch && ch.due.getMonth() === 10 && ch.due.getDate() === 21 && ch.next.getMonth() === 11 && ch.next.getDate() === 21 && ch.paid === false);
  ck('with nothing marked, the next due date is 21 Nov; marked already paid, it is 21 Dec', cardAccountInfo(hdfc, -5000, T).due.getMonth() === 10 && cardAccountInfo({ ...hdfc, paidDue: '2026-11-21' }, -5000, T).due.getMonth() === 11 && cardAccountInfo({ ...hdfc, paidDue: '2026-11-21' }, -5000, T).due.getDate() === 21 && dueChoice({ ...hdfc, paidDue: '2026-11-21' }, T).paid === true);
  ck('the reminders follow it: 3 days before 21 Nov while unpaid, 3 days before 21 Dec once marked paid', cardDueReminders([hdfc], { h: -5000 }, T)[0].at.getMonth() === 10 && cardDueReminders([{ ...hdfc, paidDue: '2026-11-21' }], { h: -5000 }, T)[0].at.getMonth() === 11);
  ck('no question when the next due date is the coming statement\'s (statement 5, due 25 on 18 Nov: the 5 Nov statement was due 25 Nov? it is still ahead -> asks; statement 25, due 10: 18 Nov is before the 25 Nov statement and the last (25 Oct) was due 10 Nov, past -> no question)', dueChoice({ statementDay: 25, dueDay: 10 }, T) === null && dueChoice({ statementDay: 5, dueDay: 25 }, T) !== null);
  ck('a due date marked paid is dropped once it is behind: after 21 Nov the next one is by the days again', nextUnpaidDue({ paidDue: '2026-11-21' }, 31, 21, new Date(2026, 11, 22)).getMonth() === 0);
  const xs = SOURCES.account.update({ expenses: { accounts: [{ id: 'a', name: 'X', kind: 'credit card', opening: 0 }], txns: [] } }, 'a', { statementDay: '31', dueDay: '21', paidDue: '2026-11-21' }).db.expenses.accounts[0];
  ck('paidDue is saved with the account and removed when empty or when it is not a card', xs.paidDue === '2026-11-21' && SOURCES.account.update({ expenses: { accounts: [xs], txns: [] } }, 'a', { paidDue: '' }).db.expenses.accounts[0].paidDue === undefined);
  const exp = read('src/screens/Expenses.js'); const lo2 = read('src/screens/Loans.js');
  ck('the account sheet shows the next statement and due dates and asks Still to pay / Already paid', /Next statement \{statement\} · next due date \{due\}/.test(exp) && /The bill due on \{date\} is/.test(exp) && /label="Already paid"/.test(exp) && /dueChoice\(probe/.test(exp));
  ck('Loans has the Receivables and Payables tabs, each with its total, in the bottom bar after Overview; the old combined Loans tab is gone', /key: 'rec', label: 'Receivables'/.test(lo2) && /key: 'pay', label: 'Payables'/.test(lo2) && /SIDE_FILTER = \{ rec: 'gave', pay: 'took' \}/.test(lo2) && !/key: 'loans', label: 'Loans'/.test(lo2) && /tab === 'rec' \|\| tab === 'pay'/.test(lo2));
  const rel2 = RELEASES.find((r) => r.id === '2027-07-01-receivables-payables');
  ck('a release note, translated', !!rel2 && [rel2.title, ...rel2.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
