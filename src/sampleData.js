/**
 * Sample data for Daily Expenses: Settings > Add sample data fills this month with believable entries, a budget and three
 * accounts, so every screen can be seen with something on it. Pure functions over the saved data (db), so they are tested.
 *
 * Everything added is marked: entries and accounts have an id that starts with "sample-" and `sample: true`; a budget set by
 * the sample is remembered in `expenses.sampleBudget`. Removing sample data takes out exactly those and nothing else, so
 * the person's own entries, accounts and budget are never touched.
 */

export const SAMPLE_PREFIX = 'sample-';
export const SAMPLE_BUDGET = 40000;

const ACCOUNTS = [
  { id: 'sample-hdfc', name: 'HDFC Bank', kind: 'bank', opening: 62000, sample: true },
  { id: 'sample-icici', name: 'ICICI card', kind: 'credit card', opening: 0, sample: true },
  { id: 'sample-paytm', name: 'Paytm', kind: 'wallet', opening: 1500, sample: true },
];

// [days ago, hour, party, type, amount, main, category, account, tags]
const ROWS = [
  [0, 9, 'Swiggy', 'spend', 420, 'Wants', 'Food', 'sample-hdfc', []],
  [0, 11, 'Metro card recharge', 'spend', 220, 'Needs', 'Transport', 'sample-paytm', []],
  [0, 13, 'Chai Point', 'spend', 60, 'Wants', 'Snacks', 'cash', []],
  [1, 18, 'BigBasket', 'spend', 1180, 'Needs', 'Groceries', 'sample-icici', ['home']],
  [1, 15, 'Uber', 'spend', 260, 'Needs', 'Transport', 'sample-hdfc', []],
  [2, 20, 'Airtel postpaid', 'spend', 799, 'Needs', 'Bills', 'sample-icici', []],
  [2, 12, 'Apollo Pharmacy', 'spend', 342, 'Needs', 'Health', 'sample-hdfc', []],
  [3, 19, 'Zepto', 'spend', 486, 'Needs', 'Groceries', 'sample-hdfc', []],
  [4, 17, 'Petrol · HP', 'spend', 1500, 'Needs', 'Transport', 'sample-icici', []],
  [4, 21, 'Netflix', 'spend', 199, 'Wants', 'Subscriptions', 'sample-icici', []],
  [5, 14, 'Dr. Reddy clinic', 'spend', 600, 'Needs', 'Health', 'sample-hdfc', []],
  [6, 13, 'Dominos', 'spend', 640, 'Wants', 'Food', 'sample-hdfc', []],
  [7, 19, 'Amazon', 'spend', 2299, 'Wants', 'Shopping', 'sample-icici', []],
  [8, 10, 'Electricity bill', 'spend', 1850, 'Needs', 'Bills', 'sample-hdfc', []],
  [9, 16, 'Cinema', 'spend', 700, 'Wants', 'Entertainment', 'sample-hdfc', []],
  [10, 12, 'Rent', 'spend', 12000, 'Needs', 'Rent', 'sample-hdfc', []],
  [11, 9, 'Salary', 'income', 52000, null, 'Salary', 'sample-hdfc', []],
];

const dayAt = (now, daysAgo, hour) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, 0, 0);
  return d.getTime() > now.getTime() ? new Date(now.getTime() - 60000) : d;   // never in the future (that would be "planned", not spent)
};
const monthOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** True for an entry or account made by the sample. */
export const isSample = (x) => !!x && (x.sample === true || String(x.id || '').startsWith(SAMPLE_PREFIX));

/** The sample entries as saved rows, dated relative to `now`. */
export function sampleEntries(now = new Date()) {
  return ROWS.map(([ago, hour, party, type, amount, main, category, account, tags], i) => ({
    id: `${SAMPLE_PREFIX}${i + 1}`, sample: true, type, amount, at: dayAt(now, ago, hour).toISOString(), party,
    mode: 'UPI', account, isExpense: type === 'spend', main, sub: null, tags, repeats: false, category, note: '', attachments: [],
    source: 'manual', needsReview: false,
  }));
}

/** Does the saved data hold any sample entry or account? */
export const hasSampleData = (db) => ((db?.expenses?.txns) || []).some(isSample) || ((db?.expenses?.accounts) || []).some(isSample);

/** db with the sample added (nothing is added twice). A budget is set for this month only if there is none. */
export function addSampleData(db, now = new Date()) {
  const ex = db?.expenses || {};
  if (hasSampleData(db)) return db;
  const mk = monthOf(now);
  const have = new Set((ex.accounts || []).map((a) => a.id));
  const setBudget = !(Number((ex.budgets || {})[mk]) > 0);
  return {
    ...db,
    expenses: {
      ...ex,
      accounts: [...(ex.accounts || []), ...ACCOUNTS.filter((a) => !have.has(a.id))],
      txns: [...sampleEntries(now), ...(ex.txns || [])],
      ...(setBudget ? { budgets: { ...(ex.budgets || {}), [mk]: SAMPLE_BUDGET }, sampleBudget: { mk, amount: SAMPLE_BUDGET } } : {}),
    },
  };
}

/** db with exactly the sample taken out: its entries, its accounts and the budget it set (if it is still the sample's). */
export function removeSampleData(db) {
  const ex = db?.expenses || {};
  const sb = ex.sampleBudget;
  const { sampleBudget, ...rest } = ex;   // eslint-disable-line no-unused-vars
  const budgets = { ...(ex.budgets || {}) };
  if (sb && Number(budgets[sb.mk]) === Number(sb.amount)) delete budgets[sb.mk];
  return {
    ...db,
    expenses: { ...rest, txns: (ex.txns || []).filter((x) => !isSample(x)), accounts: (ex.accounts || []).filter((a) => !isSample(a)), budgets },
  };
}
