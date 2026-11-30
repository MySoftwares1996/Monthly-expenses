import fs from 'node:fs';
import { helpFor, smsUrl, telUrl, balanceFromReply, typedAmount, targetFor, withBalance, withHelp, updatedWords } from '../../src/balanceCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Update balances: SMS banking, missed call, the reply');
  const hdfc = helpFor({ name: 'HDFC Bank AC' });
  ck('HDFC comes with its SMS banking number, text, missed call number and register line', hdfc.smsNumber === '7308080808' && hdfc.smsText === 'Balance' && hdfc.callNumber === '18002703333' && /Register/.test(hdfc.register));
  ck('a bank not known has no numbers, saved ones win', helpFor({ name: 'Local Co-op' }).smsNumber === '' && helpFor({ name: 'HDFC Bank AC', balanceHelp: { smsNumber: '123' } }).smsNumber === '123' && helpFor({ name: 'State Bank of India' }).callNumber === '09223766666');
  ck('the links are sms: with the text and tel: with digits only', smsUrl('7308080808', 'I want to know my Balance') === 'sms:7308080808?body=I%20want%20to%20know%20my%20Balance' && telUrl('1800 270 3333') === 'tel:18002703333');
  const r = balanceFromReply('Avl Bal in A/c XX4410 is INR 18,642.55 as on 01-Nov-26. -Axis Bank', new Date('2026-11-01'));
  ck('a bank reply gives the balance', r && r.amount === 18642.55 && r.kind === 'debit');
  ck('an OTP or other text gives nothing', balanceFromReply('Your OTP is 123456') === null && balanceFromReply('hello') === null);
  ck('typed figures: commas and the rupee sign are fine, words are not', typedAmount('₹ 18,642.55') === 18642.55 && typedAmount('abc') === null && typedAmount('12.345') === null);
  ck('a credit card account holds what is owed as a minus number', targetFor({ kind: 'credit card' }, 2000) === -2000 && targetFor({ kind: 'bank' }, 2000) === 2000);
  const db = { expenses: { accounts: [{ id: 'a', name: 'Axis', kind: 'bank', opening: 100 }], txns: [] } };
  const moved = withBalance(db, 'a', 123.68, 18642.55, 'message', new Date('2026-11-01T10:00:00Z'));
  ck('the balance is set by moving the opening figure, with when and how', moved.expenses.accounts[0].opening === 18618.87 && moved.expenses.accounts[0].balanceFrom === 'message' && !!moved.expenses.accounts[0].balanceAt);
  ck('saved numbers are kept per account; empty ones are left out', JSON.stringify(withHelp(db, 'a', { smsNumber: ' 55 ', smsText: '', callNumber: '1' }).expenses.accounts[0].balanceHelp) === '{"smsNumber":"55","callNumber":"1"}');
  ck('how long ago: never, today, stale after 14 days', updatedWords({}).never && updatedWords({ balanceAt: new Date().toISOString() }).days === 0 && updatedWords({ balanceAt: '2026-01-01T00:00:00Z' }, new Date('2026-02-01')).stale);
  const sheet = src('src/BalanceSheet.js'), man = src('src/ExpenseManage.js');
  ck('the sheet opens Messages and the dialler only, and never reads the inbox', /Linking\.openURL/.test(sheet) && !/READ_SMS|SmsAndroid|react-native-get-sms/.test(sheet));
  ck('a bank or credit card row opens it; the account sheet stays one tap away', /setBalFor\(a\)/.test(man) && /onEdit=/.test(man) && /<BalanceSheet/.test(man));
  const rows = new Map(NEW_ROWS.map((x) => [x[0], x]));
  const rel = RELEASES.find((x) => x.id === '2027-03-11-bank-balance-update');
  ck('a release note with Telugu and Hindi', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
}
