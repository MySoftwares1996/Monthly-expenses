import { toCsv, fromCsv } from '../../src/csv.js';
import { expensesToCsvRows, csvRowsToExpenses, parseCsvDate, expenseRowsFromCsv, EXPENSE_CSV_COLUMNS } from '../../src/expenseCsv.js';

export async function run({ ck, section }) {
  const accounts = [{ id: 'cash', name: 'Cash', kind: 'cash' }, { id: 'hdfc', name: 'HDFC', kind: 'bank' }];
  const txns = [
    { id: 't1', type: 'spend', amount: 250, at: new Date(2026, 8, 20, 13, 5).toISOString(), party: 'Cafe, "Blue"', category: 'Food', main: 'Wants', mode: 'UPI', account: 'hdfc', tags: ['office', 'lunch'], note: 'line one\nline two', isExpense: true },
    { id: 't2', type: 'income', amount: 50000, at: new Date(2026, 8, 1, 9, 0).toISOString(), party: 'Employer', category: 'Salary', account: 'hdfc', tags: [] },
    { id: 't3', type: 'transfer', amount: 2000, at: new Date(2026, 8, 5, 18, 30).toISOString(), account: 'hdfc', toAccount: 'cash', party: 'HDFC → Cash', category: 'Transfer', tags: [] },
    { id: 't4', type: 'spend', amount: 99, at: new Date().toISOString(), party: 'Pending SMS', needsReview: true },
  ];

  section('Expenses CSV: export');
  const rows = expensesToCsvRows(txns, accounts);
  ck('review-queue items are not exported', rows.length === 3);
  ck('rows are oldest first', rows[0].Id === 't2' && rows[2].Id === 't1');
  ck('account names, not ids', rows[2].Account === 'HDFC' && rows[1]['To account'] === 'Cash');
  ck('local date and time', rows[2].Date === '2026-09-20' && rows[2].Time === '13:05');
  ck('tags joined', rows[2].Tags === 'office; lunch');

  section('Expenses CSV: round trip through a file');
  const text = toCsv(rows, EXPENSE_CSV_COLUMNS);
  const back = fromCsv('﻿' + text);
  ck('quoted commas, quotes and line breaks survive', back.length === 3 && back[2].Party === 'Cafe, "Blue"' && back[2].Note === 'line one\nline two');
  ck('BOM does not break the first header', back[0].Date === '2026-09-01');

  const fresh = csvRowsToExpenses(back, { accounts, existing: [] });
  ck('all rows import into an empty phone', fresh.txns.length === 3 && !fresh.skipped.length);
  const s1 = fresh.txns.find((x) => x.id === 't1');
  ck('spend fields restored', s1.amount === 250 && s1.category === 'Food' && s1.main === 'Wants' && s1.account === 'hdfc' && s1.tags.join() === 'office,lunch');
  ck('time restored', new Date(s1.at).getHours() === 13 && new Date(s1.at).getMinutes() === 5);
  const tr = fresh.txns.find((x) => x.type === 'transfer');
  ck('transfer restored with both accounts', tr.account === 'hdfc' && tr.toAccount === 'cash' && tr.category === 'Transfer');

  const again = csvRowsToExpenses(back, { accounts, existing: txns });
  ck('importing the same file twice adds nothing', again.txns.length === 0 && again.duplicates === 3);

  section('Expenses CSV: refunds and split parts survive a round trip');
  const at = new Date(2026, 8, 25, 12, 0).toISOString();
  const own = [
    { id: 'r1', type: 'spend', amount: -400, at, party: 'Refund · Amazon', category: 'Shopping', account: 'hdfc', tags: [], refundOf: 'p1' },
    { id: 'sp1', type: 'spend', amount: 500, at, party: 'DMart', category: 'Groceries', account: 'hdfc', tags: [], splitId: 'S1' },
    { id: 'sp2', type: 'spend', amount: 500, at, party: 'DMart', category: 'Household', account: 'hdfc', tags: [], splitId: 'S1' },
  ];
  const ownBack = csvRowsToExpenses(fromCsv(toCsv(expensesToCsvRows(own, accounts), EXPENSE_CSV_COLUMNS)), { accounts, existing: [] });
  ck('a refund (a negative spend) comes back negative, not as a spend', ownBack.txns.find((x) => x.id === 'r1')?.amount === -400);
  ck('two equal split parts in different categories both come back', ownBack.txns.filter((x) => x.party === 'DMart').length === 2 && ownBack.duplicates === 0);
  const drMinus = csvRowsToExpenses(fromCsv('date,amount,type\n2026-09-10,-45,Dr'), { accounts, existing: [] });
  ck('a bank Dr row with a minus sign is still a positive spend', drMinus.txns[0].type === 'spend' && drMinus.txns[0].amount === 45);
  const spendee = csvRowsToExpenses(fromCsv('Date,Type,Amount,Category,Note\n2026-09-10,Expense,-45,Food,Tea\n2026-09-11,Expense,-300,Transport,Cab'), { accounts, existing: [] });
  ck('another app writing every expense as a minus amount: all are plain spends, not refunds', spendee.txns.length === 2 && spendee.txns.every((x) => x.type === 'spend' && x.amount > 0));
  const mixed = csvRowsToExpenses(fromCsv('Date,Type,Amount,Party\n2026-09-10,Expense,450,Amazon\n2026-09-12,Expense,-450,Amazon refund'), { accounts, existing: [] });
  ck('a minus spend next to plus spends is still a refund', mixed.txns.find((x) => x.party === 'Amazon refund')?.amount === -450);

  section('Expenses CSV: files made elsewhere');
  const bank = fromCsv([
    'Txn Date,Narration,Debit,Credit,Account',
    '21/09/2026,Swiggy,"1,250.50",,ICICI',
    '22/09/2026,Refund,,300,ICICI',
    '31/02/2026,Bad date,10,,',
    '23/09/2026,No amount,,,',
  ].join('\r\n'));
  const b = csvRowsToExpenses(bank, { accounts, existing: [] });
  ck('debit column becomes a spend', b.txns[0].type === 'spend' && b.txns[0].amount === 1250.5 && b.txns[0].party === 'Swiggy');
  ck('credit column becomes income', b.txns[1].type === 'income' && b.txns[1].amount === 300);
  ck('day-first dates read correctly', new Date(b.txns[0].at).getDate() === 21 && new Date(b.txns[0].at).getMonth() === 8);
  ck('unknown account name is created once', b.accounts.filter((a) => a.name === 'ICICI').length === 1 && b.txns[0].account === b.txns[1].account);
  ck('bad rows reported with line numbers', b.skipped.length === 2 && b.skipped[0].line === 4 && b.skipped[1].line === 5);

  const simple = csvRowsToExpenses(fromCsv('date,amount,type,category\n2026-09-10,-45,,Food\n2026-09-11,120,Credit,Refund\n2026-09-12,5,weird,'), { accounts, existing: [] });
  ck('negative amount with no type is a spend', simple.txns[0].type === 'spend' && simple.txns[0].amount === 45);
  ck('"Credit" type is income', simple.txns[1].type === 'income');
  ck('an unknown type is skipped, not guessed', simple.skipped.length === 1 && /unknown type/.test(simple.skipped[0].reason));
  ck('no account given uses the first account', simple.txns[0].account === 'cash');

  section('Expenses CSV: dates');
  ck('ISO date', parseCsvDate('2026-01-05').getDate() === 5);
  ck('12-hour time', parseCsvDate('2026-01-05', '2:30 PM').getHours() === 14);
  ck('two-digit year', parseCsvDate('05-01-26').getFullYear() === 2026);
  ck('impossible date rejected', parseCsvDate('2026-02-30') === null);

  section('Expenses CSV: axio expense report');
  const axio = [
    '"","axio","EXPENSE","REPORT","","","","","","",""',
    '"Name","Test User","","","","","","","","",""',
    '"Phone Number","\'+910000000000","","","","","","","","",""',
    '"FROM","2026-09-01","TO","2026-09-30"',
    '',
    '"DATE","TIME","PLACE","AMOUNT","DR/CR","ACCOUNT","EXPENSE","INCOME","CATEGORY","TAGS","NOTE"',
    '"2026-09-01","07:35 AM","42070661499@YBL","200","DR","Axis  7506","Yes","\'-","\\U0001f425 TINKUCARE","#Regular, #Tinku",""',
    '"2026-09-03","07:09 AM","SELF","10,274.31","CR","HDFC  0985","\'-","No","ACCOUNT TRANSFER","",""',
    '"2026-09-16","09:26 PM","JUTTU SAIKUMAR","40","DR","HDFC  0985","Yes","\'-","FOOD & DRINKS","#Regular, #Irregular","sancks "',
    '"2026-09-16","12:45 PM","AKULA RAJU","1,200","DR","Axis  7506","No","\'-","UNKNOWN","",""',
    '"2026-09-08","09:57 PM","KIRAN","40","DR","HDFC  0985","Yes","\'-","\\U0001f37d\\ufe0f DINNER","",""',
    '',
    '"","","","","","","POWERED","BY","axio","","https://axio.co.in"',
    '',
  ].join('\r\n');
  const ar = expenseRowsFromCsv(axio);
  ck('title lines above the header are skipped', ar[0].PLACE === '42070661499@YBL');
  const ax = csvRowsToExpenses(ar, { accounts, existing: [] });
  ck('every transaction restored, footer ignored', ax.txns.length === 5 && !ax.skipped.length && !ax.duplicates);
  const [a1, a2, a3, a4, a5] = ax.txns;
  ck('PLACE is the party, DR is a spend', a1.party === '42070661499@YBL' && a1.type === 'spend' && a1.amount === 200);
  ck('12-hour time read', new Date(a1.at).getHours() === 7 && new Date(a1.at).getMinutes() === 35 && new Date(a3.at).getHours() === 21);
  ck('emoji escapes decoded', a1.category === '🐥 TINKUCARE' && a5.category === '🍽️ DINNER');
  ck('"#a, #b" tags split on commas', a1.tags.join() === 'Regular,Tinku');
  ck('CR is income with thousands separator', a2.type === 'income' && a2.amount === 10274.31 && a2.category === 'ACCOUNT TRANSFER');
  ck('EXPENSE "No" kept as not an expense', a4.isExpense === false && a1.isExpense === true);
  ck('note restored', a3.note === 'sancks');
  ck('accounts created once with tidy names', ax.accounts.filter((a) => a.name === 'Axis 7506').length === 1 && a1.account === a4.account);
  const ax2 = csvRowsToExpenses(ar, { accounts: ax.accounts, existing: ax.txns });
  ck('restoring the same report twice adds nothing', ax2.txns.length === 0 && ax2.duplicates === 5);
  ck('own export still reads through the header finder', csvRowsToExpenses(expenseRowsFromCsv(text), { accounts, existing: [] }).txns.length === 3);

  // Rows copied with their Id and then edited apart must not share one id.
  const twins = csvRowsToExpenses([
    { Date: '2026-10-01', Type: 'spend', Amount: '120', Party: 'Tea stall', Id: 'same-id' },
    { Date: '2026-10-02', Type: 'spend', Amount: '80', Party: 'Bakery', Id: 'same-id' },
  ], { accounts, existing: [] });
  ck('two rows with one Id both import, under different ids', twins.txns.length === 2 && twins.txns[0].id !== twins.txns[1].id);
}

export async function runExtra({ ck, section }) {
  section('CSV export: a payee that looks like a formula is not run by Excel');
  const rows = [{ Party: '=HYPERLINK("http://x.example","Click")', Amount: '-250', Note: '@SUM(A1)', Plain: 'Swiggy' }];
  const csv = toCsv(rows);
  const line = csv.split('\n')[1];
  ck('a formula-looking cell is written as text', line.startsWith('"\'=HYPERLINK') && line.includes("'@SUM(A1)"), line);
  ck('a negative number is left as a number', line.includes(',-250,'));
  const back = fromCsv(csv)[0];
  ck('reading it back gives the original text', back.Party === rows[0].Party && back.Note === '@SUM(A1)' && back.Amount === '-250' && back.Plain === 'Swiggy');

  section('Text decoding: a damaged character does not stop the file opening');
  const { bytesToUtf8, base64ToBytes } = await import('../../src/bytes.js');
  let out; let threw = false;
  try { out = bytesToUtf8(new Uint8Array([0x41, 0xf7, 0xbf, 0xbf, 0xbf, 0x42])); } catch { threw = true; }
  ck('an out-of-range code point becomes a placeholder', !threw && out.startsWith('A') && out.endsWith('B'), threw ? 'threw' : out);
  ck('base64 still decodes exactly', bytesToUtf8(base64ToBytes('4oK5IDEsMjUwIOKAkyBjYWbDqQ==')) === '₹ 1,250 – café');
}
