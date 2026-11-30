import fs from 'node:fs';
import { findPayeeUpi, rememberPayeeUpi, planTxnUpi, payeeKey, PAID_BY_UPI, cleanMobile, phoneToUpi, parseUpiQr, PHONE_HANDLES } from '../../src/txnUpiCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Add transaction: Pay with UPI');
  ck('a payee name is a key: lower case, single spaces', payeeKey('  Ravi   Stores ') === 'ravi stores');
  let db = { settings: {}, shop: { parties: [{ id: 'p1', name: 'Asha Dairy', upi: 'asha@okhdfc' }, { id: 'p2', name: 'Old', upi: 'old@upi', archived: true }] } };
  ck('a Shopkeeper person with the same name gives the UPI id; an archived one does not', findPayeeUpi(db, 'asha dairy') === 'asha@okhdfc' && findPayeeUpi(db, 'Old') === '');
  db = rememberPayeeUpi(db, 'Ravi Stores', ' ravi@okhdfc ');
  ck('a typed UPI id is remembered for the name', findPayeeUpi(db, 'ravi  stores') === 'ravi@okhdfc');
  ck('a wrong id is not remembered', findPayeeUpi(rememberPayeeUpi({ settings: {} }, 'X', 'not an id'), 'X') === '');
  const p = planTxnUpi({ type: 'spend', amount: 1200, name: 'Ravi Stores', upi: 'ravi@okhdfc', note: 'Groceries' });
  ck('the link is upi://pay with the id, name, amount and note', /^upi:\/\/pay\?pa=ravi%40okhdfc&pn=Ravi%20Stores&am=1200\.00&cu=INR&tn=Groceries/.test(p.link) && p.amount === 1200);
  ck('only a spend with an amount, a name and a good id is paid', planTxnUpi({ type: 'income', amount: 5, name: 'A', upi: 'a@b' }).code === 'type' && planTxnUpi({ type: 'spend', amount: 0, name: 'A', upi: 'a@bank' }).code === 'amount'
    && planTxnUpi({ type: 'spend', amount: 5, name: '', upi: 'a@bank' }).code === 'name' && planTxnUpi({ type: 'spend', amount: 5, name: 'A', upi: '' }).code === 'no-upi' && planTxnUpi({ type: 'spend', amount: 5, name: 'A', upi: 'bad id' }).code === 'no-upi');
  const s = src('src/screens/AddTransaction.js');
  ck('the Pay button is above Save for a new spend; the entry is saved only after "Did the payment go through?" says yes', /startUpiPay\(\)/.test(s) && /Did the payment go through\?/.test(s) && /handleSaveRef\.current\(false, false, null, true, true\)/.test(s));
  ck('a UPI-paid entry has mode UPI and the note "Paid by UPI"', /mode: upiPaid \? 'UPI' : mode/.test(s) && /upiPaid \? \[note, PAID_BY_UPI\]/.test(s) && PAID_BY_UPI === 'Paid by UPI');
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r])); const rel = RELEASES.find((r) => r.id === '2027-03-19-txn-upi');
  ck('a release note with Telugu and Hindi', !!rel && [rel.title, ...rel.items].every((k) => rows.get(k)?.[1] && rows.get(k)?.[2]));
  section('Pay with UPI: phone number, contacts and QR');
  ck('a mobile number is 10 digits: +91 and 0 in front are dropped, a wrong one gives nothing', cleanMobile('+91 98765 43210') === '9876543210' && cleanMobile('098765 43210') === '9876543210' && cleanMobile('12345') === '' && cleanMobile('5876543210') === '');
  ck('a number and a handle make the id; a bad handle gives nothing', phoneToUpi('98765 43210', 'ybl') === '9876543210@ybl' && phoneToUpi('9876543210', '@paytm') === '9876543210@paytm' && phoneToUpi('9876543210', '') === '' && phoneToUpi('1', 'ybl') === '' && PHONE_HANDLES.length >= 4);
  const qr = parseUpiQr('upi://pay?pa=ravi%40okhdfc&pn=Ravi%20Stores&am=250.50&cu=INR&tn=Milk');
  ck('a payment QR gives the id, name, amount and note', qr && qr.upi === 'ravi@okhdfc' && qr.name === 'Ravi Stores' && qr.amount === 250.5 && qr.note === 'Milk');
  ck('a plain id is taken; a web link, empty text or a QR with a bad id is not', parseUpiQr('ravi@okhdfc').upi === 'ravi@okhdfc' && parseUpiQr('https://example.com/pay') === null && parseUpiQr('') === null && parseUpiQr('upi://pay?pa=bad&pn=X') === null);
  const sheet = src('src/PayUpiSheet.js');
  ck('the sheet has the four tabs; the camera and contacts are optional modules (an older app still opens it)', /\['id', 'UPI id'\], \['phone', 'Phone'\], \['contacts', 'Contacts'\], \['scan', 'Scan QR'\]/.test(sheet) && /try \{ CameraMod = require\('expo-camera'\)/.test(sheet) && /try \{ ContactsMod = require\('expo-contacts'\)/.test(sheet) && /presentContactPickerAsync/.test(sheet) && !/getContactsAsync|requestPermissionsAsync/.test(sheet) && /needs the newer version of the app/.test(sheet));
  ck('Add transaction uses the sheet, with a scanned name filling an empty "Paid to"', /<PayUpiSheet/.test(s) && /setParty\(who\)/.test(s));
  ck('the packages are added', /"expo-camera"/.test(src('package.json')) && /"expo-contacts"/.test(src('package.json')));
}
