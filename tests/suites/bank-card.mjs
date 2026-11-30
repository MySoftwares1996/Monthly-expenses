/** The Home card for bank messages waiting for review (src/bankCardCore.js, HomeExtrasCards.BankMessageCard, iosHome, Expenses). */
import fs from 'node:fs';
import { waitingRows, bankCardPlan, saveWaiting, saveNotExpense, restoreRows } from '../../src/bankCardCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Bank message card on Home');
  const row = (id, at, o = {}) => ({ id, type: 'spend', amount: 500, party: 'Shop', at, needsReview: true, isExpense: true, ...o });
  const db = { expenses: { txns: [row('a', '2026-11-20T10:00:00Z'), row('b', '2026-11-21T10:00:00Z', { amount: 740 }), row('c', '2026-11-19T10:00:00Z', { needsReview: false }), row('d', '2026-11-21T11:00:00Z', { type: 'income', amount: 100 })] } };
  ck('waiting rows are the unreviewed ones, newest first', waitingRows(db.expenses.txns).map((x) => x.id).join() === 'd,b,a');
  ck('nothing waiting means no card', bankCardPlan([row('x', '2026-11-20T10:00:00Z', { needsReview: false })]) === null && bankCardPlan([]) === null);
  const p = bankCardPlan(db.expenses.txns);
  ck('the plan counts them, names the newest and signs the total (money in is plus)', p.count === 3 && p.many && p.latest.id === 'd' && p.total === -1140);
  ck('one waiting is not "many"', bankCardPlan([row('a', '2026-11-20T10:00:00Z')]).many === false);
  const one = saveWaiting(db, ['b']);
  ck('Save saves only that row', one.expenses.txns.find((x) => x.id === 'b').needsReview === false && one.expenses.txns.find((x) => x.id === 'a').needsReview === true);
  ck('Save all saves every waiting row', saveWaiting(db).expenses.txns.every((x) => !x.needsReview));
  const ne = saveNotExpense(db, 'a').expenses.txns.find((x) => x.id === 'a');
  ck('Not an expense saves the row but does not count it', ne.needsReview === false && ne.isExpense === false);
  const back = restoreRows(saveWaiting(db), waitingRows(db.expenses.txns));
  ck('Undo puts every row back as it was', back.expenses.txns.filter((x) => x.needsReview).length === 3);

  section('Bank message card: wiring');
  const card = src('src/HomeExtrasCards.js');
  ck('the card uses small chips (Chip) and the Undo bar', /export function BankMessageCard/.test(card) && /<Chip selected/.test(card) && /useUndo\(\)/.test(card));
  ck('Home draws it above the cards, not while editing', /\{!editing && <NeedsYouGroup onReview=\{\(\) => navigation\.navigate\('Expenses', \{ review: true/.test(src('src/iosHome.js')));
  ck('Expenses opens the review sheet from the Home card', /route\?\.params\?\.review && unreviewed\.length\) setSmsReviewOpen\(true\)/.test(src('src/screens/Expenses.js')));
  const rel = RELEASES.find((r) => r.id === '2027-07-26-bank-card'); const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  ck('a release note, translated (bank card)', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
  ck('every word on the card is translated', ['New bank message', '{n} bank messages to review', 'Latest: {line}', 'Save all {n}', 'Save', 'Review', 'Not an expense', 'Saved {n} messages', 'Saved {amount}', 'Saved, not counted'].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
}
