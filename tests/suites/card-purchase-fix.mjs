import fs from 'node:fs';
import { looksLikeCardPayer, repairWrongCardPayments } from '../../src/smsPairing.js';
import { RELEASES } from '../../src/releaseNotes.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Card purchases are not card payments');
  ck('a purchase on a credit card is not a card payer, even when the message says credit card',
    !looksLikeCardPayer({ type: 'spend', party: 'BLINKIT', raw: 'Rs.963.00 spent on your SBI Credit Card XX1880 at BLINKIT on 07-11-26' }) && !looksLikeCardPayer({ type: 'spend', party: 'PAY*BLINKIT', raw: 'Spent Rs.1262.20 On PAY*BLINKIT With Axis Bank Credit Card XX9356' }));
  ck('CRED, a card bill or a credit card payment still are',
    looksLikeCardPayer({ type: 'spend', party: 'CRED Club', raw: 'Rs 2027 debited UPI to CRED Club' }) && looksLikeCardPayer({ type: 'spend', party: 'HDFC', raw: 'Rs 5000 debited for Credit Card bill payment XX8691' }));
  const bad = { id: 'a', type: 'spend', source: 'sms', party: 'Blinkit', amount: 963, isExpense: false, tags: ['card payment'], at: '2026-11-07T01:15:00Z' };
  const good = { id: 'b', type: 'spend', source: 'sms', party: 'CRED Club', amount: 2027, isExpense: false, tags: ['card payment'], at: '2026-11-01T01:15:00Z' };
  const typed = { id: 'c', type: 'spend', source: 'manual', party: 'Rent', amount: 100, isExpense: false, tags: ['card payment'] };
  const fixed = repairWrongCardPayments([bad, good, typed]);
  ck('the repair counts the wrongly set-aside purchase again and drops its tag, leaves a real CRED payment and a typed entry alone',
    fixed[0].isExpense === true && !fixed[0].tags.includes('card payment') && fixed[1] === good && fixed[2] === typed && repairWrongCardPayments([good, typed]).length === 2);
  const same = [good, typed];
  ck('nothing to fix returns the same array', repairWrongCardPayments(same) === same);
  ck('the chores run the repair, and the iOS row has aligned columns (fixed 136 amount column, centred icon)', /repairWrongCardPayments/.test(src('src/expenseChores.js')) && /width: 136/.test(src('src/screens/Expenses.js')));
  const { translate } = await import('../../src/i18n.js');
  const note = RELEASES.find((r) => r.id === '2027-04-15-rows-aligned');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
