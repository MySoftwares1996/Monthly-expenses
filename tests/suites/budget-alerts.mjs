import { budgetAlertsNow } from '../../src/expenseInsights.js';
import { searchAll } from '../../src/searchAll.js';

export async function run({ ck, section }) {
  section('Budget alerts at 80% and 100%');
  const mk = '2026-10';
  const sp = (a, category = 'Food') => ({ amount: a, category, main: 'Needs' });
  let r = budgetAlertsNow({ spends: [sp(7000)], mk, budget: 10000 });
  ck('under 80%: nothing', r.alerts.length === 0);
  r = budgetAlertsNow({ spends: [sp(8100)], mk, budget: 10000 });
  ck('at 80%: one notice with what is left', r.alerts.length === 1 && /80% of your monthly budget/.test(r.alerts[0].title) && /₹1,900 left/.test(r.alerts[0].body));
  const again = budgetAlertsNow({ spends: [sp(8500)], mk, budget: 10000, sent: r.sent });
  ck('not repeated for the same step', again.alerts.length === 0);
  const full = budgetAlertsNow({ spends: [sp(10500)], mk, budget: 10000, sent: r.sent });
  ck('at 100%: "used up", with the overspend', full.alerts.length === 1 && /used up/.test(full.alerts[0].title) && /₹500 over/.test(full.alerts[0].body));
  ck('both steps passed in one go give only the higher notice', budgetAlertsNow({ spends: [sp(12000)], mk, budget: 10000 }).alerts.length === 1);
  ck('a new month starts again', budgetAlertsNow({ spends: [sp(9000)], mk: '2026-11', budget: 10000, sent: full.sent }).alerts.length === 1);
  const cat = budgetAlertsNow({ spends: [sp(900, 'Food'), sp(100, 'Fuel')], mk, catBudget: { Food: 1000, Fuel: 1000 } });
  ck('a category limit has its own notice', cat.alerts.length === 1 && /Food limit/.test(cat.alerts[0].title));
  ck('no budget set: nothing', budgetAlertsNow({ spends: [sp(99999)], mk }).alerts.length === 0);

  const db = { loans: { items: [{ id: 'l1', dir: 'lent', person: 'Ravi', principal: 5000, start: '2026-09-01' }] }, alarms: { items: [{ id: 'a1', label: 'Gym', time: '06:00' }] }, chats: { items: { u1_u2: { name: 'Sita', messages: [{ id: 'm1', text: 'Dinner at the Biryani house', at: 1 }] } } } };
  const tools = (q) => searchAll({ db }, q).map((g) => g.tool).join();
  ck('search covers loans and alarms, and no longer bills', tools('airtel') === '' && tools('ravi') === 'Loans' && tools('gym') === 'Alarms');
  ck('chats left in an old install (the removed Messages tool) are not searched', tools('biryani') === '' && !/Messages/.test(tools('a')));
}
