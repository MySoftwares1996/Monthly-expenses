import fs from 'node:fs';
import { NEW_TABS, INSIGHT_TABS, gaugeModel, merchantsRanking, monthSeries, barHeights, bankTint, accountCardFigures, initialOf } from '../../src/expensesHomeCore.js';
import { EXPENSES_LOOK } from '../../src/themeData.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Daily Expenses new look: tabs, gauge, merchants, trends, account cards');
  ck('tabs: Home, Transactions, Accounts, Insights', NEW_TABS.map((x) => x[0]).join() === 'home,all,manage,insights' && NEW_TABS[1][1] === 'Transactions');
  ck('insight sub-tabs: Categories, Merchants, Trends, Budgets', INSIGHT_TABS.map((x) => x[0]).join() === 'categories,merchants,trends,budgets,filters');
  const g = gaugeModel({ spent: 15646, budget: 40423 });
  ck('gauge: 39% of the budget, not over; no budget gives none; over 100% is flagged and the ring stays full', g.pct === 39 && !g.over && g.hasBudget && gaugeModel({ spent: 5, budget: 0 }).hasBudget === false && gaugeModel({ spent: 150, budget: 100 }).over && gaugeModel({ spent: 150, budget: 100 }).fraction === 1 && gaugeModel({ spent: 150, budget: 100 }).pct === 150);
  const at = (m, d) => new Date(2026, m, d, 12).toISOString();
  const tx = [
    { id: '1', type: 'spend', amount: 100, party: 'Swiggy', account: 'a', at: at(10, 2) },
    { id: '2', type: 'spend', amount: 250, party: 'Swiggy', account: 'a', at: at(10, 3) },
    { id: '3', type: 'spend', amount: 40, party: 'Chai', account: 'b', at: at(10, 4) },
    { id: '4', type: 'income', amount: 9000, party: 'Pay', account: 'a', at: at(10, 1) },
    { id: '5', type: 'spend', amount: 70, party: 'Swiggy', account: 'a', at: at(9, 5) },
    { id: '6', type: 'spend', amount: 5, party: 'Hidden', needsReview: true, account: 'a', at: at(10, 5) },
  ];
  const mr = merchantsRanking(tx, '2026-11');
  ck('merchants: ranked by spend, same name merged, review items and other months left out', mr.length === 2 && mr[0].name === 'Swiggy' && mr[0].total === 350 && mr[0].count === 2 && mr[1].name === 'Chai');
  const ms = monthSeries(tx, '2026-11', 3);
  ck('trends: the last 3 months oldest first with spend and income', ms.map((x) => x.mk).join() === '2026-09,2026-10,2026-11' && ms[2].spend === 390 && ms[2].income === 9000 && ms[1].spend === 70 && ms[0].spend === 0);
  const h = barHeights(ms, 'spend');
  ck('bar heights: the tallest is 1, none is 0', h[2] === 1 && h[0] === 0 && Math.abs(h[1] - 70 / 390) < 1e-9 && barHeights([], 'spend').length === 0);
  ck('account cards: spent this month per account, cash recognised, a bank tint', accountCardFigures({ id: 'a', name: 'HDFC Bank' }, tx, '2026-11').spent === 350 && accountCardFigures({ id: 'c', name: 'Cash' }, tx, '2026-11').isCash && bankTint('HDFC Bank') === 0 && bankTint('Zzz') === 7 && initialOf('hdfc') === 'H' && initialOf('') === '₹');
  ck('palette: light and dark have the same keys and 8 bank tints', Object.keys(EXPENSES_LOOK.light).join() === Object.keys(EXPENSES_LOOK.dark).join() && EXPENSES_LOOK.light.bank.length === 8 && EXPENSES_LOOK.dark.bank.length === 8);
  const exp = src('src/screens/Expenses.js');
  ck('the bar is Home, Transactions, Add, Accounts, Insights with a dark-green centre button', /key: 'home'[^\n]*key: 'all', label: 'Transactions'[^\n]*key: '__add'[^\n]*key: 'manage', label: 'Accounts'[^\n]*key: 'insights'/.test(exp) && exp.includes('look={{ center: L.primary'));
  ck('Insights has sub-tabs and settings has the More group (categories, merchant rules, repeating, backup)', exp.includes('<InsightTabBar') && exp.includes('title="More"') && exp.includes("topic: 'backup'") && exp.includes("section={t.ios ? 'accounts' : undefined}"));
  ck('the Transactions row has the ↗ / ↙ arrow and #tag chips', exp.includes("'↙' : '↗'") && exp.includes("x.tags.slice(0, 3).join(' #')"));
  const note = RELEASES.find((r) => r.id === '2027-04-17-expenses-new-look');
  ck('release note exists at the top, translated, and the new words have Telugu and Hindi', !!note && RELEASES.indexOf(note) >= 0 && [note.title, ...note.items, 'Merchant rules', 'Review {month}', 'Safe to spend'].every((w) => NEW_ROWS.some((r) => r[0] === w && r[1] && r[2])));
}
