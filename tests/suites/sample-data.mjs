import { addSampleData, removeSampleData, hasSampleData, sampleEntries, isSample, SAMPLE_BUDGET } from '../../src/sampleData.js';

export async function run({ ck, section }) {
  const now = new Date(2026, 10, 18, 14, 0, 0);
  const mine = { id: 'm1', type: 'spend', amount: 99, at: new Date(2026, 10, 17, 9).toISOString(), party: 'My own', account: 'cash' };
  const db = { expenses: { accounts: [{ id: 'cash', name: 'Cash', kind: 'cash', opening: 0 }], txns: [mine], budgets: {} } };

  section('Sample data: adding');
  const s = addSampleData(db, now);
  ck('entries, accounts and a budget are added; the own entry stays', hasSampleData(s) && s.expenses.txns.includes(mine) && s.expenses.accounts.length === 4 && s.expenses.budgets['2026-11'] === SAMPLE_BUDGET);
  ck('no sample entry is dated in the future (it would show as planned)', sampleEntries(now).every((x) => new Date(x.at).getTime() <= now.getTime()));
  ck('some entries are today, some yesterday, an income is there', ['0', '1'].every((n) => sampleEntries(now).some((x) => new Date(x.at).getDate() === 18 - Number(n))) && sampleEntries(now).some((x) => x.type === 'income'));
  ck('adding twice adds nothing more', addSampleData(s, now) === s);
  ck('every sample entry is marked', sampleEntries(now).every((x) => x.sample === true && isSample(x)) && !isSample(mine));

  section('Sample data: a budget you set yourself');
  const own = addSampleData({ expenses: { ...db.expenses, budgets: { '2026-11': 25000 } } }, now);
  ck('your own budget is not replaced', own.expenses.budgets['2026-11'] === 25000 && !own.expenses.sampleBudget);

  section('Sample data: removing');
  const r = removeSampleData(s);
  ck('exactly the sample goes: entries, accounts and its budget', !hasSampleData(r) && r.expenses.txns.length === 1 && r.expenses.txns[0] === mine && r.expenses.accounts.length === 1 && r.expenses.budgets['2026-11'] === undefined && !('sampleBudget' in r.expenses));
  const changed = { ...s, expenses: { ...s.expenses, budgets: { '2026-11': 30000 } } };
  ck('a budget you changed after adding is kept', removeSampleData(changed).expenses.budgets['2026-11'] === 30000);
  ck('removing with no sample changes nothing of yours', removeSampleData(db).expenses.txns.length === 1 && removeSampleData(own).expenses.budgets['2026-11'] === 25000);
}
