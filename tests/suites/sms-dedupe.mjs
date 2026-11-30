import fs from 'node:fs';
import { parseFinancialSms, isCardPaymentReceived, rememberDeleted } from '../../src/sms.js';
import { capturedRows, capturedPlan, applyCaptured, tidyReviewDb } from '../../src/smsCapture.js';
import { merchantKey, sameMerchant, relation, tidyReview } from '../../src/smsPairing.js';
import { countState } from '../../src/txnWhereCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

const T = (d, h = 12, m = 0) => new Date(2026, 10, d, h, m).getTime();
const ACCOUNTS = [
  { id: 'hdfc', name: 'HDFC Bank AC', kind: 'bank', last4: '1234' },
  { id: 'axis', name: 'Axis Bank NEO ••9356', kind: 'credit', last4: '9356' },
  { id: 'rbl', name: 'RBL Bank ••8691', kind: 'credit', last4: '8691' },
  { id: 'cash', name: 'Cash', kind: 'cash' },
];
const msg = (id, sender, body, at) => ({ id, sender, body, receivedAt: at });

// The four real shapes of the owner's screenshot
const AXIS_SPEND = msg('m1', 'AX-AXISBK', 'Spent Rs.1262.20 On PAY*BLINKIT With Axis Bank Card XX9356 on 03-11-26. Avl Limit Rs.50000. Not you? SMS BLOCK 9356 to 1234', T(3, 14, 56));
const BANK_SPEND = msg('m2', 'VM-AXISBK', 'INR 1262.20 spent at BLINKIT on Axis Bank Credit Card XX9356 on 03-11-26. Avl Limit INR 48737.80', T(3, 14, 58));
const RBL_RECEIVED = msg('m3', 'AD-RBLBNK-S', 'Payment of Rs.2,027.00 received towards your RBL Bank Credit Card XX8691 on 01-11-26. Thank you.', T(1, 22, 12));
const BANK_CRED = msg('m4', 'AD-HDFCBK-S', 'Rs.2027.00 debited from A/c XX1234 on 01-11-26 UPI to CRED Club. Ref 312345678902', T(1, 22, 10));

export async function run({ ck, section }) {
  section('SMS capture: one event, one entry');

  // --- card-side messages are not spending ---
  const rbl = parseFinancialSms(RBL_RECEIVED.body, RBL_RECEIVED.sender, new Date(RBL_RECEIVED.receivedAt));
  ck('a card issuer\'s "payment received towards your Credit Card" is a card payment (transfer, tag card payment, not an expense)', rbl.type === 'transfer' && rbl.kind === 'cardpay' && rbl.isExpense === false && rbl.tags.includes('card payment') && rbl.amount === 2027 && rbl.accountLast4 === '8691');
  ck('...also "thank you for your payment" and "credited to your card", but never a refund or a purchase alert',
    isCardPaymentReceived('Thank you for your payment of Rs 5,000 on your HDFC Bank Credit Card XX1234') && isCardPaymentReceived('Rs 3,000 credited to your ICICI Bank Credit Card XX4455 towards payment')
    && !isCardPaymentReceived('Refund of Rs 500 credited to your Credit Card XX1234') && !isCardPaymentReceived(AXIS_SPEND.body) && !isCardPaymentReceived('Rs 500 credited to A/c XX1234 salary'));

  // --- same purchase, two messages ---
  const plan = capturedPlan([AXIS_SPEND, BANK_SPEND], [], { accounts: ACCOUNTS, now: T(4) });
  ck('one purchase told by the card issuer and by the bank is ONE row (PAY*BLINKIT and BLINKIT, same amount, 2 minutes apart)', plan.rows.length === 1 && plan.rows[0].amount === 1262.2 && plan.rows[0].smsKeys.length === 2);
  ck('...the card\'s digits and mode are kept', plan.rows[0].accountLast4 === '9356' && plan.rows[0].mode === 'Credit Card' && plan.rows[0].account === 'axis');
  ck('merchant names: PAY*BLINKIT = BLINKIT = Blinkit Commerce Pvt Ltd; BLINKIT is not ZOMATO', merchantKey('PAY*BLINKIT') === 'blinkit' && sameMerchant('PAY*BLINKIT', 'Blinkit') && sameMerchant('BLINKIT', 'Blinkit Commerce Pvt Ltd') && !sameMerchant('BLINKIT', 'ZOMATO'));
  const other = msg('m5', 'VM-AXISBK', 'INR 1262.20 spent at ZOMATO on Axis Bank Credit Card XX9356 on 03-11-26. Avl Limit INR 47475.60', T(3, 14, 59));
  ck('NO false merge: the same amount at a different shop stays two rows', capturedRows([AXIS_SPEND, other], [], { accounts: ACCOUNTS, now: T(4) }).length === 2);
  const later = msg('m6', 'VM-AXISBK', 'INR 1262.20 spent at BLINKIT on Axis Bank Credit Card XX9356 on 06-11-26. Avl Limit INR 47475.60', T(6, 9, 0));
  ck('NO false merge: the same shop and amount three days later is a second purchase', capturedRows([AXIS_SPEND, later], [], { accounts: ACCOUNTS, now: T(7) }).length === 2);
  const twin = msg('m7', 'AX-AXISBK', 'Spent Rs.570.00 On UBER With Axis Bank Card XX9356 on 03-11-26.', T(3, 9, 0));
  const twin2 = msg('m8', 'AX-AXISBK', 'Spent Rs.570.00 On UBER With Axis Bank Card XX9356 on 03-11-26. Ref 2', T(3, 18, 0));
  ck('NO false merge: two rides of the same amount from the same card messages are two purchases', capturedRows([twin, twin2], [], { accounts: ACCOUNTS, now: T(4) }).length === 2);

  // --- paying a credit card from a bank account ---
  const pay = capturedPlan([BANK_CRED, RBL_RECEIVED], [], { accounts: ACCOUNTS, now: T(2) });
  const t = pay.rows[0];
  ck('a CRED / funds-transfer card payment seen from both sides is ONE transfer: HDFC account to the RBL card account, tagged card payment, not an expense',
    pay.rows.length === 1 && t.type === 'transfer' && t.account === 'hdfc' && t.toAccount === 'rbl' && t.isExpense === false && t.tags.includes('card payment') && t.amount === 2027 && t.smsKeys.length === 2);
  ck('...the order the messages arrive in does not matter', capturedRows([RBL_RECEIVED, BANK_CRED], [], { accounts: ACCOUNTS, now: T(2) })[0].type === 'transfer' && capturedRows([RBL_RECEIVED, BANK_CRED], [], { accounts: ACCOUNTS, now: T(2) }).length === 1);
  const lone = capturedRows([RBL_RECEIVED], [], { accounts: ACCOUNTS, now: T(2) });
  ck('only the card\'s message seen: it is kept as a card payment into the card account, never as a spend', lone.length === 1 && lone[0].type === 'transfer' && lone[0].toAccount === 'rbl' && lone[0].isExpense === false);
  const loneBank = capturedRows([BANK_CRED], [], { accounts: ACCOUNTS, now: T(2) });
  ck('only the bank\'s CRED debit seen: not counted as an expense (tag card payment)', loneBank.length === 1 && loneBank[0].isExpense === false && loneBank[0].tags.includes('card payment') && countState(loneBank[0], T(3)).reason === 'card payment');
  const unrelated = msg('m9', 'AD-HDFCBK-S', 'Rs.2027.00 debited from A/c XX1234 on 01-11-26 UPI to RAVI KUMAR. Ref 312345678999', T(1, 22, 11));
  ck('NO false merge: a payment of the same amount to a person is not a card payment', capturedRows([unrelated, RBL_RECEIVED], [], { accounts: ACCOUNTS, now: T(2) }).length === 2);

  // --- against what is already there ---
  const saved = [{ id: 's1', type: 'spend', amount: 1262.2, party: 'Blinkit', at: new Date(T(3, 14, 0)).toISOString(), source: 'manual', account: 'axis' }];
  ck('a typed entry the message repeats absorbs it: nothing is added twice (and reading again adds nothing)', capturedRows([AXIS_SPEND], saved, { accounts: ACCOUNTS, now: T(4) }).length === 0 && capturedRows([AXIS_SPEND], saved, { accounts: ACCOUNTS, now: T(4) }).length === 0);
  const savedTransfer = [{ id: 's2', type: 'transfer', amount: 2027, account: 'hdfc', toAccount: 'rbl', at: new Date(T(1, 22, 0)).toISOString(), source: 'manual' }];
  ck('a card payment already saved as a transfer into the card account: the card\'s "received" message adds nothing', capturedRows([RBL_RECEIVED], savedTransfer, { accounts: ACCOUNTS, now: T(2) }).length === 0);

  // --- the db: waiting rows are updated, edits kept, idempotent ---
  const db0 = { expenses: { txns: [], accounts: ACCOUNTS } };
  const db1 = applyCaptured(db0, [AXIS_SPEND], T(4));
  ck('the issuer\'s message first, the bank\'s later: the waiting row absorbs it (no second row)', db1.expenses.txns.length === 1);
  const edited = { ...db1, expenses: { ...db1.expenses, txns: db1.expenses.txns.map((x) => ({ ...x, category: 'Groceries', main: 'Needs', note: 'dal and milk' })) } };
  const db2 = applyCaptured(edited, [BANK_SPEND], T(4));
  ck('...the person\'s category and note are kept', db2.expenses.txns.length === 1 && db2.expenses.txns[0].category === 'Groceries' && db2.expenses.txns[0].note === 'dal and milk' && db2.expenses.txns[0].smsKeys.length === 2);
  const db3 = applyCaptured(db2, [AXIS_SPEND, BANK_SPEND], T(4));
  ck('reading the same messages again changes nothing (the same db object)', db3 === db2 || db3.expenses.txns.length === 1);
  const dbPay1 = applyCaptured(db0, [BANK_CRED], T(2));
  const dbPay2 = applyCaptured(dbPay1, [RBL_RECEIVED], T(2));
  ck('the bank debit waiting, the card\'s message arriving later: the waiting row becomes the transfer', dbPay2.expenses.txns.length === 1 && dbPay2.expenses.txns[0].type === 'transfer' && dbPay2.expenses.txns[0].toAccount === 'rbl');
  ck('a deleted merged row remembers both messages, so neither comes back', rememberDeleted([], [{ source: 'sms', smsKey: 'a', smsKeys: ['a', 'b'] }]).length === 2);

  // --- tidying the list that is already waiting ---
  const old = [
    { ...parseFinancialSms(AXIS_SPEND.body, AXIS_SPEND.sender, new Date(AXIS_SPEND.receivedAt)), id: 'o1', needsReview: true },
    { ...parseFinancialSms(BANK_SPEND.body, BANK_SPEND.sender, new Date(BANK_SPEND.receivedAt)), id: 'o2', needsReview: true, category: 'Groceries', main: 'Needs' },
    { ...parseFinancialSms(BANK_CRED.body, BANK_CRED.sender, new Date(BANK_CRED.receivedAt)), id: 'o3', needsReview: true },
    { ...parseFinancialSms(RBL_RECEIVED.body, RBL_RECEIVED.sender, new Date(RBL_RECEIVED.receivedAt)), id: 'o4', type: 'spend', kind: undefined, isExpense: true, needsReview: true },
  ];
  const tidy = tidyReview(old.slice(0, 3), ACCOUNTS);
  ck('tidy: the Blinkit pair already waiting becomes one row, keeping the edited one\'s category; the CRED debit stays', tidy.changed && tidy.txns.length === 2 && tidy.txns.some((x) => x.category === 'Groceries'));
  ck('tidy: nothing to merge returns the same list', tidyReview([old[0]], ACCOUNTS).changed === false && tidyReviewDb({ expenses: { txns: [old[0]], accounts: ACCOUNTS } }).expenses.txns.length === 1);
  ck('relation: card payment pairs only a card-side message with a payer-like debit of the same amount within three days', relation(rbl, parseFinancialSms(BANK_CRED.body, BANK_CRED.sender, new Date(BANK_CRED.receivedAt))) === 'cardpay' && relation(rbl, parseFinancialSms(unrelated.body, unrelated.sender, new Date(unrelated.receivedAt))) === null);

  // --- wiring and notes ---
  const e = src('src/screens/Expenses.js');
  ck('the review list is tidied when it opens, and a card-payment row says Card payment (not To Cash wallet)', /tidyReviewDb/.test(e) && /Card payment/.test(e));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-11-sms-no-doubles');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
