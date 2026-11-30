import fs from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes as nodeRandom } from 'node:crypto';
import {
  cleanDay, ordinal, daysBetween, nextStatementDate, dueAfter, statementFor, dueDateFor, daysFree, nextDueDate, hasDates, rankCards, bestCard, bestStartAfter, cardDates, topCards, bankNames, walletOrder,
} from '../../src/cardPlanCore.js';
import { cleanCard, checkCard } from '../../src/cardsCore.js';
import { sealCards, openCards, sealBackup, openBackup } from '../../src/vaultCrypto.js';
import { backupSecret } from '../../src/securityCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const aes = {
  async seal(key, plain, aad) { const iv = nodeRandom(12); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
  async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
};
const deps = { aes, randomBytes: (n) => new Uint8Array(nodeRandom(n)), iterations: 10000, now: () => new Date('2026-11-09T10:00:00Z') };

const D = (y, m, d) => new Date(y, m - 1, d);
const same = (a, b) => a instanceof Date && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const card = (o) => ({ id: o.id, bank: o.bank, type: 'credit', network: 'Visa', number: o.number || '4111111111111111', statementDay: o.s, dueDay: o.d, ...(o.extra || {}) });

export async function run({ ck, section }) {
  section('Card plan: the day numbers');
  ck('a day is a whole number 1 to 31, anything else is 0', [1, '15', 31, '', 0, 32, -1, 2.5, 'x', null].map(cleanDay).join() === '1,15,31,0,0,0,0,0,0,0');
  ck('ordinals: 1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 31st', [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal).join() === '1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,23rd,31st');
  ck('days between two dates ignores the time of day', daysBetween(new Date(2026, 10, 9, 23, 59), new Date(2026, 10, 10, 0, 1)) === 1);

  section('Card plan: the statement and the due date');
  ck('the next statement is the 15th of this month before it, today on the day, next month after it', same(nextStatementDate(15, D(2026, 11, 9)), D(2026, 11, 15)) && same(nextStatementDate(15, D(2026, 11, 15)), D(2026, 11, 15)) && same(nextStatementDate(15, D(2026, 11, 16)), D(2026, 12, 15)));
  ck('December rolls over into January of the next year', same(nextStatementDate(15, D(2026, 12, 20)), D(2027, 1, 15)));
  ck('day 31 is the last day of a short month: February, a leap February, April', same(nextStatementDate(31, D(2027, 2, 10)), D(2027, 2, 28)) && same(nextStatementDate(31, D(2028, 2, 10)), D(2028, 2, 29)) && same(nextStatementDate(31, D(2026, 4, 10)), D(2026, 4, 30)));
  ck('a due day before the statement day falls in the next month, one after it in the same month', same(dueAfter(D(2026, 11, 15), 5), D(2026, 12, 5)) && same(dueAfter(D(2026, 11, 15), 28), D(2026, 11, 28)));
  ck('a due day equal to the statement day is a month later (strictly after)', same(dueAfter(D(2026, 11, 15), 15), D(2026, 12, 15)));
  ck('a December statement is due in January of the next year', same(dueAfter(D(2026, 12, 15), 5), D(2027, 1, 5)));
  ck('a due day a short month lacks is that month\'s last day', same(dueAfter(D(2027, 1, 31), 30), D(2027, 2, 28)));
  ck('a purchase on or before the statement day is billed that month, after it the next', same(statementFor(D(2026, 11, 15), 15), D(2026, 11, 15)) && same(statementFor(D(2026, 11, 16), 15), D(2026, 12, 15)));
  ck('HDFC (statement 15, due 5): a purchase on 9 Nov is due 5 Dec, 26 days; on 16 Nov due 5 Jan, 50 days', same(dueDateFor(D(2026, 11, 9), 15, 5), D(2026, 12, 5)) && daysFree(D(2026, 11, 9), 15, 5) === 26 && same(dueDateFor(D(2026, 11, 16), 15, 5), D(2027, 1, 5)) && daysFree(D(2026, 11, 16), 15, 5) === 50);
  ck('the next due date: the old statement\'s bill while it is still to be paid, else the coming one', same(nextDueDate(15, 5, D(2026, 11, 9)), D(2026, 12, 5)) && same(nextDueDate(8, 28, D(2026, 11, 9)), D(2026, 11, 28)));
  ck('a bill due today is the next due date', same(nextDueDate(15, 5, D(2026, 12, 5)), D(2026, 12, 5)));

  section('Card plan: which card to use');
  const today = D(2026, 11, 9);
  const hdfc = card({ id: 'h', bank: 'HDFC Bank UPI', s: 15, d: 5, number: '5241810366727771' });
  const sbi = card({ id: 's', bank: 'SBI Card', s: 8, d: 28, number: '4521000000004521' });
  const yes = card({ id: 'y', bank: 'Yes Bank', s: 25, d: 15, number: '4111111111116909' });
  const debit = { id: 'd', bank: 'ICICI', type: 'debit', number: '4111111111113307', statementDay: 0, dueDay: 0 };
  const noDates = card({ id: 'n', bank: 'Axis', s: 0, d: 0 });
  const all = [hdfc, sbi, yes, debit, noDates];
  const r = rankCards(all, today);
  ck('today: SBI 49 days, Yes Bank 36, HDFC 26, best first', r.ranked.map((x) => `${x.card.id}:${x.days}`).join() === 's:49,y:36,h:26');
  ck('a debit card is left out, a credit card without both days is listed as missing', r.ranked.every((x) => x.card.type === 'credit') && r.missing.map((c) => c.id).join() === 'n');
  ck('each ranked card carries its statement and due date', same(r.ranked[0].statement, D(2026, 12, 8)) && same(r.ranked[0].due, D(2026, 12, 28)));
  ck('only the days decide the order: a tie keeps the saved order, and BOTH tied cards are the best', (() => { const r = rankCards([card({ id: 'b', bank: 'Zeta', s: 10, d: 5 }), card({ id: 'a', bank: 'Alpha', s: 10, d: 5 })], today).ranked; return r.map((x) => x.card.id).join() === 'b,a' && topCards(r).length === 2; })());
  ck('the best card today is SBI', bestCard(all, today).card.id === 's');
  const later = bestStartAfter(all, today);
  ck('from 16 Nov HDFC gives the most days (50)', !!later && same(later.date, D(2026, 11, 16)) && later.item.card.id === 'h' && later.item.days === 50);
  ck('one card to compare gives no "from" date, and neither does an unchanged best card', bestStartAfter([hdfc], today) === null && bestStartAfter([hdfc, card({ id: 'z', bank: 'Z', s: 15, d: 5 })], today, 3) === null);
  ck('plan a purchase on 20 Nov: HDFC is billed 15 Dec, due 5 Jan, 46 days', (() => { const p = bestCard(all, D(2026, 11, 20)); return p.card.id === 'h' && same(p.statement, D(2026, 12, 15)) && same(p.due, D(2027, 1, 5)) && p.days === 46; })());
  ck('an empty or debit-only list gives nothing', rankCards([], today).ranked.length === 0 && bestCard([debit], today) === null);
  const cd = cardDates(hdfc, today);
  ck('the card page: next statement 15 Nov in 6 days, next due 5 Dec in 26 days, spend now 26 days free, after the statement 50', same(cd.statement, D(2026, 11, 15)) && cd.daysToStatement === 6 && same(cd.due, D(2026, 12, 5)) && cd.daysToDue === 26 && cd.until.days === 26 && cd.after.days === 50 && same(cd.after.due, D(2027, 1, 5)));
  const pair = (sd, dd, on) => { const x = cardDates({ type: 'credit', statementDay: sd, dueDay: dd }, on); return [x.statement, x.dueNext]; };
  ck('the tiles pair the next statement with ITS due date: 30 / 20 on 15 Nov gives 30 Nov and 20 Dec; 5 / 25 gives 5 Dec and 25 Dec; 12 / 2 gives 12 Dec and 2 Jan', ((a, b, c) => same(a[0], D(2026, 11, 30)) && same(a[1], D(2026, 12, 20)) && same(b[0], D(2026, 12, 5)) && same(b[1], D(2026, 12, 25)) && same(c[0], D(2026, 12, 12)) && same(c[1], D(2027, 1, 2)))(pair(30, 20, D(2026, 11, 15)), pair(5, 25, D(2026, 11, 14)), pair(12, 2, D(2026, 11, 14))));
  ck('the due date always comes after its statement, and on the statement day itself the next statement is the one shown', ((a) => same(a[0], D(2026, 11, 30)) && same(a[1], D(2026, 12, 20)))(pair(30, 20, D(2026, 11, 30))));
  ck('a card without both days, or a debit card, has no dates', cardDates(noDates, today) === null && cardDates(debit, today) === null && !hasDates(debit) && hasDates(hdfc));

  section('Card plan: what a card keeps');
  const c = cleanCard({ bank: 'HDFC', type: 'credit', number: '4111 1111 1111 1111', expiry: '09/39', statementDay: '15', dueDay: 5 });
  ck('a credit card keeps its statement day and due day', c.statementDay === 15 && c.dueDay === 5);
  ck('a debit card has none, and garbage becomes 0', cleanCard({ bank: 'X', type: 'debit', number: '4111111111111111', statementDay: 15, dueDay: 5 }).statementDay === 0 && cleanCard({ bank: 'X', type: 'credit', number: '4111111111111111', statementDay: 40, dueDay: 'abc' }).dueDay === 0);
  ck('a bill day outside 1 to 31 stops a save, an empty or zero one does not', checkCard({ bank: 'HDFC', type: 'credit', number: '4111111111111111', expiry: '09/39', statementDay: 32 }, new Date(2026, 10, 9)) === 'A bill day is a number from 1 to 31' && checkCard({ bank: 'HDFC', type: 'credit', number: '4111111111111111', expiry: '09/39', statementDay: 0, dueDay: '' }, new Date(2026, 10, 9)) === '');
  ck('only the two day numbers are kept: no amount, limit or reminder field', Object.keys(c).sort().join() === 'bank,cvv,dueDay,expiry,helpline,link,name,network,notes,number,statementDay,type');
  const file = await sealCards([c], 'correct horse', deps);
  const opened = await openCards(file, 'correct horse', deps);
  ck('the encrypted card file carries the two days and shows no number', opened[0].statementDay === 15 && opened[0].dueDay === 5 && !/4111/.test(file));
  const old = await openCards(await sealCards([{ ...c, statementDay: undefined, dueDay: undefined }], 'correct horse', deps), 'correct horse', deps);
  ck('a file made before these days existed still opens, with the days not set', old.length === 1 && old[0].statementDay === 0 && old[0].dueDay === 0);
  const sec = backupSecret('a long backup passphrase 42', 'ABCDEFGHJKLMNPQRSTUVWXYZ');
  const sealed = await sealBackup('cards', [c], sec, deps);
  const back = await openBackup('cards', sealed, sec, deps);
  ck('the encrypted backup carries the two days too, and shows nothing readable', back[0].statementDay === 15 && back[0].dueDay === 5 && !/4111|HDFC|statement/i.test(sealed));

  section('Card plan: the screens and the notes');
  const screen = read('src/screens/Cards.js'); const which = read('src/CardWhich.js'); const dates = read('src/CardBillDates.js'); const pick = read('src/CardDayPick.js'); const all2 = [screen, which, dates, pick, read('src/cardPlanCore.js')].join('\n');
  ck('the form has the two bill-day rows for credit cards only, with the footer that says nothing is linked', /form\.type === 'credit'/.test(screen) && /Bill dates \(credit cards, optional\)/.test(screen) && /No reminders, no link to Daily Expenses/.test(screen));
  ck('the card page shows the dates, a day change is saved on the card, and the list has a Which card to use row', /<BillDates/.test(screen) && /saveCard\(\{ \.\.\.card, \[pick\.key\]: n \}\)/.test(screen) && /title="Which card to use"/.test(screen) && /<Which /.test(screen));
  ck('the planner ranks with bars and days, tips for today and from a date, plans a purchase and lists cards that need dates', /rankCards/.test(which) && /bestStartAfter/.test(which) && /Plan a purchase/.test(which) && /Add its dates/.test(which) && /Today, use \{card\}/.test(which) && /From \{date\}, \{card\} gives you the most days/.test(which));
  ck('isolated: no reminders, no notifications, no expenses, no net worth, no search, no public copy', !/scheduleAt|Notifications|data\.expenses|expenses|loadPublicCards|MPT_CARDS_PUBLIC|netWorth|searchAll/i.test(all2.replace(/Daily Expenses/g, '')));
  ck('no hardcoded colours in the new screens', ![which, dates, pick].some((s) => /#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(s)));
  const note = RELEASES.find((x) => x.id === '2027-05-08-card-dates');
  ck('the release note says what was added and that it is not linked to anything else', !!note && /statement day/.test(note.items.join(' ')) && /not linked to anything else/.test(note.items.join(' ')));
  const rows = new Map(NEW_ROWS.map((x) => [x[0], x]));
  const need = [note?.title, ...(note?.items || []), 'Bill dates (credit cards, optional)', 'Statement day each month', 'Due day each month', 'Next statement', 'Next due date', 'If you spend…', 'Which card to use', 'Plan a purchase', 'Add its dates', 'Day {n}', '1st', '22nd', '31st'];
  ck('the new words have Telugu and Hindi', need.every((k) => rows.get(k) && rows.get(k)[1] && rows.get(k)[2]));

  section('Cards: tied cards are all highlighted; the stack is sorted by days only');
  (() => {
    const a = card({ id: 'a', bank: 'Axis', s: 10, d: 5 }); const y = card({ id: 'y', bank: 'Yes', s: 10, d: 5 });
    const low = card({ id: 'l', bank: 'Low', s: 12, d: 20 }); const dc = { id: 'd', bank: 'Debit', type: 'debit', number: '1111' };
    const nd = { id: 'n', bank: 'NoDates', type: 'credit', number: '2222' };
    const r = rankCards([low, a, dc, nd, y], today).ranked;
    ck('both cards with the same most days are "top", a card with fewer is not', topCards(r).map((x) => x.card.id).join() === 'a,y' && topCards([rankCards([a], today).ranked[0]]).length === 0);
    ck('bank names read "A or B"', bankNames(topCards(r)) === 'Axis or Yes' && bankNames(r.slice(0, 1)) === 'Axis');
    ck('the wallet order: most days first, then the other cards as saved', walletOrder([low, a, dc, nd, y], r).map((c) => c.id).join() === 'a,y,l,d,n');
    const cs = fs.readFileSync(new URL('../../src/screens/Cards.js', import.meta.url), 'utf8');
    ck('the Cards screen stacks by days, marks every top card and names them in the tip', /walletFilter\(walletOrder\(list, plan\.ranked\), kind\)/.test(cs) && /topCards\(plan\.ranked\)/.test(cs) && /bankNames\(tops\)/.test(cs));
  })();
}
