import fs from 'node:fs';
import { renameItem, moveItem, accountRows, listRows, ACCOUNT_GROUPS, MANAGE_LISTS, groupOf } from '../../src/expenseManage.js';
import { SOURCES } from '../../src/optionSources.js';
import { DEFAULT_DB } from '../../src/storeCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { translate } from '../../src/i18n.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

const db0 = () => ({
  ...DEFAULT_DB,
  expenses: {
    ...DEFAULT_DB.expenses,
    accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', opening: 0 }, { id: 'sbi', name: 'SBI', kind: 'bank', opening: 1000 }, { id: 'hdfc', name: 'HDFC Card', kind: 'credit card', opening: 0 }],
    spendCategories: ['Food', 'Travel', 'Bills'], incomeCategories: ['Salary', 'Food'], categories: ['Food', 'Travel', 'Bills', 'Salary'],
    mainCategories: ['Needs', 'Wants'], tags: ['office', 'trip'], paymentModes: ['UPI', 'Cash'],
    txns: [
      { id: 1, type: 'spend', category: 'Food', main: 'Needs', tags: ['office'], mode: 'UPI', account: 'sbi', amount: 100 },
      { id: 2, type: 'spend', category: 'food', main: 'Wants', tags: ['trip', 'office'], mode: 'UPI', account: 'hdfc', amount: 50 },
      { id: 3, type: 'income', category: 'Food', amount: 10, account: 'sbi' },
      { id: 4, type: 'spend', category: 'Travel', amount: 20, account: 'cash' },
    ],
    favourites: [{ id: 'f', label: 'Lunch', category: 'Food', main: 'Needs', tags: [] }],
    recurring: [{ id: 'r', title: 'Tiffin', category: 'Food', main: 'Needs', amount: 30 }],
    categoryBudgets: { '2027-02': { Food: 3000, Meals: 500 } },
    mainCategoryBudgets: { '2027-02': { Needs: 20000 } },
  },
});

export async function run({ ck, section }) {
  section('Expenses > Manage: banks, credit cards, cash and wallets');
  ck('account groups: banks, credit cards, cash and wallets, and bills to pay (made by the app, no add button)', ACCOUNT_GROUPS.map((g) => g.key).join() === 'bank,card,cash,dues' && !ACCOUNT_GROUPS[3].add && groupOf('payable').key === 'dues' && groupOf('wallet').key === 'cash' && groupOf('credit card').key === 'card' && groupOf('odd').key === 'bank');
  const rows = accountRows(db0());
  ck('each account knows its group and how many entries use it', rows.find((a) => a.id === 'sbi').used === 2 && rows.find((a) => a.id === 'hdfc').group === 'card' && rows.find((a) => a.id === 'cash').used === 1);
  ck('a new credit card added through the shared source lands in Credit cards', accountRows(SOURCES.account.add(db0(), 'ICICI Amazon', { kind: 'credit card' }).db).some((a) => a.name === 'ICICI Amazon' && a.group === 'card'));

  section('Expenses > Manage: rename a category everywhere');
  const r = renameItem(db0(), 'spendCategory', 'Food', 'Groceries');
  const ex = r.db.expenses;
  ck('the spend list is renamed in place', ex.spendCategories.join() === 'Groceries,Travel,Bills');
  ck('spend entries move to the new name, whatever their capitals; income entries keep theirs', ex.txns[0].category === 'Groceries' && ex.txns[1].category === 'Groceries' && ex.txns[2].category === 'Food' && ex.txns[3].category === 'Travel' && r.changed === 2);
  ck('the combined filter list keeps Food while income still has it, and gains the new name', ex.categories.includes('Food') && ex.categories.includes('Groceries'));
  ck('favourites, repeating expenses and the budget follow', ex.favourites[0].category === 'Groceries' && ex.recurring[0].category === 'Groceries' && ex.categoryBudgets['2027-02'].Groceries === 3000 && !('Food' in ex.categoryBudgets['2027-02']));
  const m = renameItem({ ...db0(), expenses: { ...db0().expenses, spendCategories: ['Food', 'Travel', 'Bills'], categoryBudgets: { '2027-02': { Food: 3000, Travel: 500 } } } }, 'spendCategory', 'Food', 'Food & drinks').db.expenses.categoryBudgets['2027-02'];
  ck('a budget moves with its category', m['Food & drinks'] === 3000 && m.Travel === 500);
  ck('a name already in the list is refused', renameItem(db0(), 'spendCategory', 'Food', 'travel').error === 'That name is already in this list.');
  ck('a change of capitals only is allowed', renameItem(db0(), 'spendCategory', 'Food', 'FOOD').db.expenses.spendCategories[0] === 'FOOD');
  ck('an empty name or a missing item is refused', !!renameItem(db0(), 'spendCategory', 'Food', '  ').error && !!renameItem(db0(), 'spendCategory', 'Nope', 'X').error && !!renameItem(db0(), 'account', 'a', 'b').error);
  ck('the same name changes nothing', renameItem(db0(), 'spendCategory', 'Food', 'Food').changed === 0);
  const inc = renameItem(db0(), 'incomeCategory', 'Food', 'Food refund').db.expenses;
  ck('renaming an income category touches income entries only, and drops the old name from the combined list only when no list has it', inc.txns[2].category === 'Food refund' && inc.txns[0].category === 'Food' && inc.categories.includes('Food'));
  const solo = renameItem(db0(), 'spendCategory', 'Travel', 'Commute').db.expenses;
  ck('a category only spend had leaves the combined list', !solo.categories.includes('Travel') && solo.categories.includes('Commute') && solo.txns[3].category === 'Commute');

  section('Expenses > Manage: other lists');
  const mn = renameItem(db0(), 'mainCategory', 'Needs', 'Must have').db.expenses;
  ck('main category: entries, favourites, repeats and main budgets follow', mn.txns[0].main === 'Must have' && mn.txns[1].main === 'Wants' && mn.favourites[0].main === 'Must have' && mn.recurring[0].main === 'Must have' && mn.mainCategoryBudgets['2027-02']['Must have'] === 20000);
  const tg = renameItem(db0(), 'tag', 'office', 'trip').error;
  const tg2 = renameItem(db0(), 'tag', 'office', 'work').db.expenses;
  ck('tags: renamed inside each entry\'s tag list; a clash is refused', tg === 'That name is already in this list.' && tg2.txns[0].tags.join() === 'work' && tg2.txns[1].tags.join() === 'trip,work' && tg2.tags.join() === 'work,trip');
  const pm = renameItem(db0(), 'paymentMode', 'UPI', 'GPay').db.expenses;
  ck('payment mode: entries follow', pm.txns[0].mode === 'GPay' && pm.txns[1].mode === 'GPay' && pm.paymentModes[0] === 'GPay');
  ck('a list that was never set still renames without inventing fields', !('recurring' in renameItem({ expenses: { tags: ['a'], txns: [] } }, 'tag', 'a', 'b').db.expenses));
  ck('listRows counts uses per item', listRows(db0(), 'spendCategory').find((o) => o.value === 'Food').used === 2 && listRows(db0(), 'tag').find((o) => o.value === 'office').used === 2);
  ck('every list on the tab has a shared source', MANAGE_LISTS.every((l) => SOURCES[l.key] && SOURCES[l.key].read(db0()).length >= 0));

  section('Expenses > Manage: order');
  ck('move up and down', moveItem(db0(), 'spendCategory', 'Travel', -1).expenses.spendCategories.join() === 'Travel,Food,Bills' && moveItem(db0(), 'spendCategory', 'Food', 1).expenses.spendCategories.join() === 'Travel,Food,Bills');
  const d = db0();
  ck('moving past an end returns the same data', moveItem(d, 'spendCategory', 'Food', -1) === d && moveItem(d, 'spendCategory', 'Bills', 1) === d && moveItem(d, 'spendCategory', 'Gone', 1) === d);

  section('Expenses > Manage: the tab');
  const exp = src('src/screens/Expenses.js');
  const tab = src('src/ExpenseManage.js');
  ck('Expenses has a fourth tab, Manage (Accounts in the iOS look), in the swipe tabs and the bottom bar', /\['manage', 'Manage'\]\]/.test(exp) && /\{ key: 'manage', label: 'Manage', icon: 'config' \}/.test(exp) && /\{ key: 'manage', label: 'Accounts', icon: 'book' \}/.test(exp) && /activeTab === 'manage' \? \(\s*<><ManageTab /.test(exp));
  ck('accounts open the screen\'s own account sheet; lists save through the shared sources and renameItem', /onEditAccount\(a\)/.test(tab) && /SOURCES\.account\.add/.test(tab) && /renameItem\(db,/.test(tab) && /SOURCES\[it\.key\]\.remove/.test(tab));
  ck('no hard-coded colours in the tab', !/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(tab));
  const rel = RELEASES.find((x) => x.id === '2027-02-09-expenses-manage-tab');
  ck('a What\'s new note, translated', !!rel && RELEASES.indexOf(rel) >= 0 && [rel.title, ...rel.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
  ck('the tab\'s words are translated', ['Banks', 'Credit cards', 'Cash and wallets', 'Add bank', 'Add credit card', 'Spend categories', 'Payment modes', 'Rename or delete', 'Move up', 'Move down'].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
}
