import { readFileSync, existsSync } from 'fs';
import {
  luhnOk, detectNetwork, last4Of, groupNumber, maskNumber, cardLabel, parseExpiry, normalExpiry, expiryEnd, expiryDaysLeft, expiryState,
  cleanCard, checkCard, cardWarnings, mergeCards, findSameNumber, filterCards,
} from '../../src/cardsCore.js';
import { sealCards, openCards, readCardsHeader, sealLogins, readHeader } from '../../src/vaultCrypto.js';
import { loadCards, saveCard, deleteCard, unlockCards } from '../../src/cards.js';
import { __reset as resetSecureStore, __dump } from '../stubs/expo-secure-store.mjs';
import { __set as setBiometric, __setLevel as setLevel } from '../stubs/expo-local-authentication.mjs';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { SECTIONS } from '../../src/dashboardLayout.js';
import { EXTRA_SCREENS } from '../../src/extraScreens.js';
import { translate } from '../../src/i18n.js';

const NOW = new Date(2026, 9, 25, 10, 0, 0);          // 25 Oct 2026
const VISA = '4111111111111111';
const MC = '5555555555554444';
const AMEX = '378282246310005';
const RUPAY = '6521000000000000';
const base = (o = {}) => ({ bank: 'HDFC', type: 'debit', number: '4111 1111 1111 4821', expiry: '12/29', ...o });

const nodeAes = {
  async seal(key, plain, aad) { const iv = Buffer.alloc(12, 7); const c = createCipheriv('aes-256-gcm', Buffer.from(key), iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(Buffer.from(plain)), c.final()]); return new Uint8Array(Buffer.concat([iv, ct, c.getAuthTag()])); },
  async open(key, combined, aad) { const b = Buffer.from(combined); const d = createDecipheriv('aes-256-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(b.length - 16)); return new Uint8Array(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); },
};
const deps = { aes: nodeAes, randomBytes: (n) => new Uint8Array(n).fill(3), iterations: 10000, now: () => NOW };


export async function run({ ck, section }) {
  section('Cards: the number');
  ck('a real Visa test number passes the Luhn check', luhnOk(VISA) && luhnOk(MC) && luhnOk(AMEX));
  ck('a one-digit typo fails it', !luhnOk('4111111111111112') && !luhnOk('4111 1111 1111 4821'));
  ck('too short a number fails it', !luhnOk('4111') && !luhnOk(''));
  ck('spaces and dashes are ignored', luhnOk('4111-1111-1111-1111') && luhnOk('4111 1111 1111 1111'));
  ck('networks are recognised from the first digits', detectNetwork(VISA) === 'Visa' && detectNetwork(MC) === 'Mastercard' && detectNetwork(AMEX) === 'Amex' && detectNetwork(RUPAY) === 'RuPay' && detectNetwork('2221000000000009') === 'Mastercard');
  ck('an unknown start gives no network', detectNetwork('9999999999999999') === '' && detectNetwork('') === '');
  ck('the last four digits', last4Of('4111 1111 1111 4821') === '4821' && last4Of('12') === '12' && last4Of(null) === '');
  ck('digits are grouped 4-4-4-4, and 4-6-5 for an Amex', groupNumber(VISA) === '4111 1111 1111 1111' && groupNumber(AMEX) === '3782 822463 10005' && groupNumber('41111') === '4111 1');
  ck('the masked number shows only the last four', maskNumber(VISA) === '•••• •••• •••• 1111' && maskNumber(AMEX) === '•••• •••••• •0005' && maskNumber('') === '');
  ck('the masked number never contains the other digits', !/[0-9]{5}/.test(maskNumber(VISA)) && maskNumber('4111111111114821').replace(/\D/g, '') === '4821');
  ck('the label is bank and last four only', cardLabel({ bank: 'HDFC', number: '4111111111114821' }) === 'HDFC ••4821' && cardLabel({ bank: 'SBI', last4: '0042' }) === 'SBI ••0042' && cardLabel({}) === 'Card');

  section('Cards: expiry');
  ck('MM/YY, MMYY, M/YY and MM/YYYY are all read', ['12/29', '1229', '12 29', '12-29', '12/2029'].every((x) => normalExpiry(x) === '12/29') && normalExpiry('3/27') === '03/27');
  ck('a month 13 or 00 is not an expiry', parseExpiry('13/29') === null && parseExpiry('00/29') === null && parseExpiry('ab') === null && parseExpiry('') === null);
  ck('a card is good through the last day of its month', expiryEnd('10/26').getDate() === 31 && expiryEnd('02/28').getDate() === 29 && expiryEnd('02/27').getDate() === 28);
  ck('this month is not in the past; last month is', expiryDaysLeft('10/26', NOW) === 6 && expiryDaysLeft('09/26', NOW) < 0);
  ck('expiry state: expired, soon, ok', expiryState('09/26', NOW) === 'expired' && expiryState('11/26', NOW) === 'ok' && expiryState('10/26', NOW) === 'soon' && expiryState('', NOW) === 'none');

  section('Cards: tidying and checking what was typed');
  const c = cleanCard(base({ number: '4111 1111 1111 4821', name: '  ravi   kumar ', cvv: '12 3', helpline: '1800 202 6161', link: 'hdfcbank.com', pin: '1234' }));
  ck('the number keeps digits only; the name is squeezed', c.number === '4111111111114821' && c.name === 'ravi kumar');
  ck('the CVV keeps digits only; the helpline keeps digits and +', c.cvv === '123' && c.helpline === '18002026161' && cleanCard({ helpline: '+91 80 1234 5678' }).helpline === '+918012345678');
  ck('the portal link is made openable (as in the Password Manager)', c.link === 'https://hdfcbank.com');
  ck('there is no PIN field in a card, whatever is passed', !('pin' in c) && !Object.keys(c).some((k) => /pin/i.test(k)));
  ck('the network is read from the number when not chosen', cleanCard(base({ number: VISA })).network === 'Visa' && cleanCard(base({ number: '9999999999999999' })).network === 'Other' && cleanCard(base({ network: 'RuPay' })).network === 'RuPay');
  ck('a complete debit card passes', checkCard(base(), NOW) === '');
  ck('no bank is refused', checkCard(base({ bank: ' ' }), NOW) === 'Enter the bank name');
  ck('a short or very long number is refused', checkCard(base({ number: '1234' }), NOW) !== '' && checkCard(base({ number: '1'.repeat(20) }), NOW) !== '');
  ck('no expiry or a bad expiry is refused', checkCard(base({ expiry: '' }), NOW) === 'Enter the expiry as MM/YY' && checkCard(base({ expiry: '13/29' }), NOW) === 'Enter the expiry as MM/YY');
  ck('an expiry in the past is refused', checkCard(base({ expiry: '09/26' }), NOW) === 'This card has already expired');
  ck('this month still counts', checkCard(base({ expiry: '10/26' }), NOW) === '');
  ck('an old card can still be edited when its expiry is unchanged', checkCard(base({ expiry: '09/26' }), NOW, { expiry: '09/26' }) === '' && checkCard(base({ expiry: '08/26' }), NOW, { expiry: '09/26' }) !== '');
  ck('the CVV is optional but must be 3 or 4 digits', checkCard(base({ cvv: '' }), NOW) === '' && checkCard(base({ cvv: '123' }), NOW) === '' && checkCard(base({ cvv: '1234' }), NOW) === '' && checkCard(base({ cvv: '12' }), NOW) !== '' && checkCard(base({ cvv: '12345' }), NOW) !== '' && checkCard(base({ cvv: 'abc' }), NOW) !== '');
  ck('a helpline that is not a number is refused', checkCard(base({ helpline: 'call us' }), NOW) !== '' && checkCard(base({ helpline: '12' }), NOW) !== '' && checkCard(base({ helpline: '1800-123-456' }), NOW) === '');
  ck('a bad portal link is refused', checkCard(base({ link: 'hello' }), NOW) === 'That portal link does not look right' && checkCard(base({ link: '' }), NOW) === '');
  ck('a bad number is only a gentle warning, not a refusal', checkCard(base({ number: '4111111111114821' }), NOW) === '' && cardWarnings(base({ number: '4111111111114821' })).length === 1);
  ck('a good number has no warning; a wrong network choice is a warning', cardWarnings(base({ number: VISA })).length === 0 && cardWarnings(base({ number: VISA, network: 'Amex' })).length === 1 && cardWarnings(base({ number: VISA, network: 'Other' })).length === 0);

  ck('old fields (limit, balance, payments, reminders, add-on, extras) are dropped from a card; only the two bill days of a credit card are kept', (() => { const d = cleanCard(base({ limit: 5000, statementDay: 3, dueDay: 9, balance: { outstanding: 5 }, payments: [{ at: NOW, amount: 5 }], remindDays: 3, addOnOf: 'x', extras: { a: 1 } })); return Object.keys(d).sort().join() === 'bank,cvv,dueDay,expiry,helpline,link,name,network,notes,number,statementDay,type'; })());

  section('Cards: saved only in the encrypted store');
  resetSecureStore();
  ck('nothing saved yet', (await loadCards()).length === 0);
  const s1 = await saveCard(base({ cvv: '123', number: VISA }), NOW);
  const s2 = await saveCard(base({ type: 'credit', number: MC, bank: 'SBI' }), NOW);
  ck('a saved card gets an id and times', !!s1.id && !!s1.createdAt && s1.updatedAt === NOW.toISOString());
  ck('both are read back with the full details', (await loadCards()).length === 2 && (await loadCards()).find((x) => x.id === s1.id).cvv === '123');
    ck('the store holds each card in its own MPT_CARDS_ item, plus an index, and no shared public part', Object.keys(__dump()).filter((k) => k.startsWith('MPT_CARDS_')).length === 3 && !!__dump().MPT_CARDS_INDEX && !('MPT_CARDS_PUBLIC' in __dump()));
  ck('nothing is written under another key', Object.keys(__dump()).every((k) => k.startsWith('MPT_CARDS_')));
  ck('an invalid card is not saved', await saveCard(base({ bank: '' }), NOW).then(() => false, (e) => /bank/i.test(e.message)) && (await loadCards()).length === 2);
  const edited = await saveCard({ ...s1, notes: 'changed' }, new Date(2026, 9, 26));
  ck('editing keeps the id and the first-saved time', edited.id === s1.id && edited.createdAt === s1.createdAt && (await loadCards()).length === 2 && (await loadCards()).find((x) => x.id === s1.id).notes === 'changed');
  ck('a duplicate number is found', findSameNumber(await loadCards(), '4111 1111 1111 1111')?.id === s1.id && findSameNumber(await loadCards(), VISA, s1.id) === undefined);
  await deleteCard(s1.id);
  ck('a deleted card is gone from the store', (await loadCards()).length === 1 && !JSON.stringify(__dump()).includes(VISA));
  ck('a quick pair of saves keeps both', await (async () => { await Promise.all([saveCard(base({ number: AMEX, bank: 'AMEX' }), NOW), saveCard(base({ number: RUPAY, bank: 'PNB' }), NOW)]); return (await loadCards()).length === 3; })());
  setLevel(2); setBiometric(true, true, true);
  ck('unlocking asks the phone with its own message', (await unlockCards()).ok === true);
  setBiometric(true, true, false);
  ck('cancelling the phone lock keeps the cards closed', (await unlockCards()).ok === false);
  setLevel(0);
  ck('a phone with no lock says it is unprotected', (await unlockCards()).unprotected === true);

  section('Cards: encrypted export and import');
  const list = await loadCards();
  const text = await sealCards(list, 'correct horse', deps);
  ck('the file says it is a cards file and shows no card detail', readCardsHeader(text).file.kind === 'cards' && !text.includes('HDFC') && !/\d{12}/.test(text) && !text.includes('AMEX'));
  const back = await openCards(text, 'correct horse', deps);
  ck('opened with the passphrase: every card with full details', back.length === list.length && back.some((x) => x.number === MC && x.type === 'credit'));
  ck('a wrong passphrase fails', await openCards(text, 'wrong passphrase', deps).then(() => false, (e) => /Wrong passphrase/.test(e.message)));
  ck('a short passphrase is refused', await sealCards(list, 'short', deps).then(() => false, (e) => /at least 8/.test(e.message)));
  ck('a password file is not a cards file, and the other way round', await openCards(await sealLogins([{ portal: 'a', username: 'b', password: 'c' }], 'correct horse', deps), 'correct horse', deps).then(() => false, (e) => /not a Monthly Expenses cards file/.test(e.message)) && (() => { try { readHeader(text); return false; } catch (e) { return /not a Monthly Expenses password file/.test(e.message); } })());
  ck('a file changed after it was made does not open', await (async () => { const f = JSON.parse(text); f.data = f.data.slice(0, -8) + 'AAAAAAAA'; return openCards(JSON.stringify(f), 'correct horse', deps).then(() => false, () => true); })());
  ck('text that is not a file is refused plainly', (() => { try { readCardsHeader('hello'); return false; } catch (e) { return /not a Monthly Expenses cards file/.test(e.message); } })());
  ck('an expired card is still restored from a file', (await openCards(await sealCards([cleanCard(base({ expiry: '09/26' }))], 'correct horse', deps), 'correct horse', deps)).length === 1);
  const m = mergeCards(list, [...back, base({ number: '5105105105105100' })]);
  ck('importing adds only cards whose number is not saved', m.add.length === 1 && m.skipped === back.length);
  ck('the same new card twice in a file is added once', mergeCards([], [base({ number: VISA }), base({ number: VISA })]).add.length === 1);

  section('Cards: list search');
  const all = [base({ id: 'a', bank: 'HDFC', type: 'credit', network: 'Visa' }), base({ id: 'b', bank: 'SBI', number: MC }), base({ id: 'c', bank: 'axis', number: VISA, name: 'Ravi Kumar' })];
  ck('cards are sorted by bank A-Z, ignoring case', filterCards(all, '').map((x) => x.id).join() === 'c,a,b');
  ck('search by bank, last four, type, network or the name on the card', filterCards(all, 'hdfc').length === 1 && filterCards(all, '4444').map((x) => x.id).join() === 'b' && filterCards(all, 'credit').map((x) => x.id).join() === 'a' && filterCards(all, 'visa').length >= 1 && filterCards(all, 'ravi').map((x) => x.id).join() === 'c');
  ck('every word must match', filterCards(all, 'sbi 4444').length === 1 && filterCards(all, 'sbi 1111').length === 0);


  section('Cards: registered like the other tools');
  const tools = SECTIONS.find((s) => s.title === 'Money').items;
  const at = tools.findIndex((i) => i.key === 'Cards');
  ck('Cards is in the Money tab right after Daily Expenses', at > 0 && tools[at - 1].key === 'Expenses' && tools[at].icon === '💳' && tools[at].label === 'Cards' && tools[at].hint === 'Card numbers, kept locked');
  const scr = EXTRA_SCREENS.find((x) => x.name === 'Cards');
  ck('the route has its own header and the title Cards', scr && scr.own === true && scr.title === 'Cards' && typeof scr.load === 'function');
  const icons = readFileSync('src/toolIcons.js', 'utf8');
  const lineIcon = /\bCards: '(\w+)'/.exec(icons.slice(icons.indexOf('export const TOOL_ICON')));
  ck('it has a line icon and a tile colour', !!lineIcon && new RegExp(`\\b${lineIcon[1]}: '`).test(icons.slice(0, icons.indexOf('/** Which line icon'))) && /export const TOOL_TILE[\s\S]*\bCards: '\w+'/.test(icons));
  ck('and a glass-icon alias for the widgets', /GLASS_ALIASES[\s\S]{0,900}\bCards: 'Passwords'/.test(readFileSync('src/glassIconsCore.js', 'utf8')));


  section('Cards: nothing else in the app reads them');
  const read = (f) => readFileSync(f, 'utf8');
  ck('the cards module keeps no shared public part and no payments or reminders', !/MPT_CARDS_PUBLIC['"]\s*;?\s*$/m.test(read('src/cards.js').replace(/OLD_PUBLIC_KEY[^\n]*/g, '')) && !/loadPublicCards|patchCard|writePublic|publicOf/.test(read('src/cards.js') + read('src/cardsCore.js')));
  ck('the card list of old versions is tidied when it is read (extra fields dropped, saved again)', await (async () => {
    resetSecureStore();
    const s = await saveCard(base({ number: VISA }), NOW);
    const raw = JSON.parse(__dump()[`MPT_CARDS_${s.id}`]);
    const store = await import('../stubs/expo-secure-store.mjs');
    await store.setItemAsync(`MPT_CARDS_${s.id}`, JSON.stringify({ ...raw, limit: 100000, statementDay: 5, dueDay: 20, balance: { outstanding: 5 }, payments: [{ id: 'p', at: NOW.toISOString(), amount: 5 }], remindDays: 3, extras: { fee: 1 }, addOnOf: 'zz' }));
    const [back] = await loadCards();
    const saved = JSON.parse(__dump()[`MPT_CARDS_${s.id}`]);
    return !('limit' in back) && !('payments' in back) && !('extras' in back) && !('addOnOf' in saved) && !('balance' in saved) && back.number === VISA;
  })());
  const screen = read('src/screens/Cards.js');
  ck('the screen has the lock, the list, show / copy, add / edit / delete and export / import, and nothing about bills', /unlockCards/.test(screen) && /copyCleared/.test(screen) && /exportCards/.test(screen) && /importCards/.test(screen) && !/outstanding|reminder|Autopay|Utilisation|\bEMIs?\b/i.test(screen.replace(/No reminders, no link to Daily Expenses/g, '')));
  ck('it has the tool\'s own header', /<PageHeader kicker="Tools" title="Cards"/.test(screen));
  ck('every line of the screen has Telugu and Hindi', (() => {
    const lits = new Set();
    for (const m of screen.matchAll(/\b(?:tr|trf|alertTr)\(\s*'((?:[^'\\]|\\.)*)'/g)) lits.add(m[1].replace(/\\'/g, "'"));
    for (const m of screen.matchAll(/\b(?:title|label)="([^"{]+)"/g)) lits.add(m[1]);
    const NAMES = new Set(['MM/YY', 'CVV', 'Visa', 'Mastercard', 'RuPay', 'Amex', 'Tools', 'Today']);
    const missing = [...lits].filter((w) => /[A-Za-z]/.test(w) && !NAMES.has(w) && (translate(w, 'te') === w || translate(w, 'hi') === w));
    if (missing.length) console.log('   missing words:', missing.join(' | '));
    return lits.size > 20 && missing.length === 0;
  })());
  ck('the privacy policy says cards stay encrypted on the phone, never uploaded', /card/i.test(read('docs/PRIVACY_POLICY.md')) && /never uploaded/i.test(read('docs/PRIVACY_POLICY.md')));
  ck('the screen file exists', existsSync('src/screens/Cards.js'));
}
