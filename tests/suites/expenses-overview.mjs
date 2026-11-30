// Daily Expenses > Overview, rebuilt category-first: top categories with a "rest", the 7-day line per category, the over / left /
// none status, the plain-words limit line, the screen reader sentence, and that every old Overview section is still reachable.
import { readFileSync } from 'node:fs';
import { topCategories, categorySeries, lastDays, sparkPoints, seriesFor, statusLine, limitText, rowLabel, urgentDues, MORE_KEYS, dayKey, TOP_COUNT } from '../../src/expenseOverview.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { translate } from '../../src/i18n.js';
import { NEW_ROWS } from '../../src/i18nNew.js';

const src = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const at = (y, m, d, h = 12) => new Date(y, m, d, h, 0).toISOString();
const sp = (amount, when, extra = {}) => ({ id: `t${Math.random()}`, type: 'spend', amount, at: when, ...extra });

export async function run({ ck, section }) {
  section('Overview: the biggest categories');
  const items = [['Food', 700], ['Rent', 12000], ['Fuel', 700], ['Gym', 300], ['Movies', 50], ['Gifts', 20], ['Tea', 5], ['Zero', 0]].map(([label, value]) => ({ label, value, color: '#000' }));
  const tc = topCategories(items);
  ck('the top five by spend, largest first; equal amounts keep their order', tc.top.map((x) => x.label).join() === 'Rent,Food,Fuel,Gym,Movies' && TOP_COUNT === 5);
  ck('the rest are counted and added up (a category with nothing spent is no category)', tc.hasMore && tc.rest.count === 2 && tc.rest.value === 25);
  const few = topCategories(items.slice(0, 3));
  ck('three categories: all shown, nothing left over, no "All categories" count', few.top.length === 3 && !few.hasMore && few.rest.count === 0 && few.rest.value === 0);
  ck('no spending: nothing to show', topCategories([]).top.length === 0 && topCategories([{ label: 'A', value: 0 }]).top.length === 0 && topCategories().hasMore === false);

  section('Overview: the last 7 days of a category');
  const now = new Date(2026, 9, 30, 15, 0);
  ck('seven local days, oldest first, ending today', lastDays(now).join() === '2026-10-24,2026-10-25,2026-10-26,2026-10-27,2026-10-28,2026-10-29,2026-10-30');
  ck('a month start rolls back into the month before, and a year start into the year before', lastDays(new Date(2026, 10, 2)).join() === '2026-10-27,2026-10-28,2026-10-29,2026-10-30,2026-10-31,2026-11-01,2026-11-02' && lastDays(new Date(2027, 0, 3))[0] === '2026-12-28' && dayKey(new Date(2026, 1, 1)) === '2026-02-01');
  const tx = [
    sp(100, at(2026, 9, 30, 9), { category: 'Food' }), sp(50, at(2026, 9, 30, 10), { category: 'Food' }),
    sp(200, at(2026, 9, 27), { category: 'Food' }), sp(75, at(2026, 9, 24, 0), { category: 'Food' }),
    sp(999, at(2026, 9, 23, 23), { category: 'Food' }),                       // 8 days back: outside
    sp(40, at(2026, 9, 29), { category: 'Fuel' }), sp(5, at(2026, 9, 29), {}),
    sp(60, at(2026, 9, 29), { category: 'Food', isExpense: false }),           // not counted
    sp(70, at(2026, 9, 29), { category: 'Food', needsReview: true }),          // still waiting for review
    { id: 'i', type: 'income', amount: 5000, at: at(2026, 9, 29), category: 'Food' },
    sp(300, at(2026, 9, 31, 20), { category: 'Food' }),                        // dated ahead
    sp(25, at(2026, 9, 30, 20), { category: 'Food' }),                         // later today than now (15:00)
    sp(11, 'garbage', { category: 'Food' }),
  ];
  const s = categorySeries(tx, now);
  ck('days add up per category, index 6 = today', s.Food.join() === '75,0,0,200,0,0,150' && s.Fuel.join() === '0,0,0,0,0,40,0');
  ck('an entry without a category is Uncategorised', s.Uncategorised && s.Uncategorised[5] === 5);
  ck('income, Not counted, bank messages awaiting review, entries dated ahead (even later today) and bad dates are left out', s.Food.reduce((a, b) => a + b, 0) === 425 && !s.Income);
  ck('a category with nothing in the week is a flat zero line', seriesFor(s, 'Travel').join() === '0,0,0,0,0,0,0' && seriesFor({}, 'X').length === 7);
  const m1 = categorySeries([sp(30, at(2026, 9, 31)), sp(80, at(2026, 10, 1)), sp(20, at(2026, 9, 25))], new Date(2026, 10, 2, 9));
  ck('on the 2nd of a month the days of the month before still show', m1.Uncategorised.join() === '0,0,0,0,30,80,0');
  ck('an empty list, or none at all, gives nothing', Object.keys(categorySeries([], now)).length === 0 && Object.keys(categorySeries(undefined, now)).length === 0);
  const pts = sparkPoints([0, 10, 0, 5, 0, 0, 10]).split(' ');
  ck('the line has a point per day inside a 56 x 26 box, the highest day at the top', pts.length === 7 && pts.every((p) => { const [x, y] = p.split(',').map(Number); return x >= 0 && x <= 56 && y >= 0 && y <= 26; }) && pts[1].split(',')[1] === '3' && pts[0].split(',')[1] === '23');
  ck('no spending is a flat line along the bottom', new Set(sparkPoints([0, 0, 0, 0, 0, 0, 0]).split(' ').map((p) => p.split(',')[1])).size === 1 && sparkPoints([]).split(' ').length === 2);

  section('Overview: over, left or no budget');
  const over = statusLine({ budget: 20000, spent: 36045 });
  ck('over: warning sign and the amount over', over.kind === 'over' && over.amount === 16045 && over.text === '⚠ ₹16,045 over');
  const left = statusLine({ budget: 20000, spent: 15000 });
  ck('left: tick and the amount left', left.kind === 'left' && left.amount === 5000 && left.text === '✓ ₹5,000 left');
  ck('spent exactly the budget: nothing left, not over', statusLine({ budget: 100, spent: 100 }).kind === 'left' && statusLine({ budget: 100, spent: 100 }).amount === 0);
  ck('no budget (or 0, or nothing): none, so the card offers "Set a budget"', ['{}', '{"budget":0,"spent":50}'].every((j) => statusLine(JSON.parse(j)).kind === 'none') && statusLine().text === '');
  ck('a category row: "₹300 over limit", "₹3,000 left", or nothing without a limit', limitText({ spent: 1300, limit: 1000 }).text === '⚠ ₹300 over limit' && limitText({ spent: 1300, limit: 1000 }).kind === 'over' && limitText({ spent: 7000, limit: 10000 }).text === '₹3,000 left' && limitText({ spent: 500 }).text === '' && limitText({ spent: 500, limit: 0 }).kind === 'none');
  ck('urgent dues: late or due today only', urgentDues([{ state: 'overdue' }, { state: 'today' }, { state: 'upcoming' }, { state: 'paid' }]) === 2 && urgentDues() === 0);

  section('Overview: screen reader sentences');
  ck('"<name>, <amount>, <status>" with the warning sign left out', rowLabel({ name: 'Food', amount: 7000, status: limitText({ spent: 1300, limit: 1000 }).text }) === 'Food, ₹7,000, ₹300 over limit');
  ck('no limit: just name and amount', rowLabel({ name: 'Fuel', amount: 700, status: '' }) === 'Fuel, ₹700');
  const scr = src('src/screens/Expenses.js');
  ck('every category row is labelled that way and says what a tap does', /accessibilityLabel=\{rowLabel\(\{ name, amount: item\.value, status: status\.text \}\)\}/.test(scr) && /accessibilityHint=\{tr\('Opens the transactions for this category'\)\}/.test(scr));
  ck('rows are at least 56 high and the numbers use the text-size setting', /minHeight: 56, paddingVertical: 10, borderTopWidth: first/.test(scr) && /fontSize: t\.fs\(t\.ios \? 17 : 16\.5\)/.test(scr) && /<Polyline points=\{sparkPoints\(series, 56, 26\)\}/.test(scr));

  section('Overview: the screen');
  ck('six parts in order: summary card, Where it went, Today and Cash, Recent, More this month', (() => { const i = ['<HeroSurface grad="violet"', '<SectionHead title="Where it went"', '<FigureTile grad="teal"', '<SectionHead title="Recent"', '<SectionHead title="More this month"'].map((k) => scr.indexOf(k)); return i.every((x, n) => x > 0 && (!n || x > i[n - 1])); })());
  ck('summary card: Spent this month, a 30 sp amount, Budget with the over / left line, or a Set a budget button', /tr\('Spent this month'\)/.test(scr) && /fontSize: t\.fs\(30\), fontWeight: '800'/.test(scr) && /trf\('Budget \{amt\}'/.test(scr) && /sumStatus\.text/.test(scr) && /tr\('Set a budget'\)/.test(scr) && /statusLine\(\{ budget: Math\.max\(spendCap/.test(scr));
  ck('the card uses the app\'s gradient helper (violet), the clean look keeps a tinted card; no fixed colours', /HeroSurface grad="violet"/.test(scr) && !/#[0-9a-fA-F]{6}/.test(src('src/expenseOverview.js')));
  ck('Where it went: the top five, then an "All categories" row that opens Insights', /topCategories\(breakdownData, TOP_COUNT\)/.test(scr) && /onPress=\{\(\) => setActiveTab\('insights'\)\} accessibilityLabel=\{topCats\.hasMore/.test(scr));
  ck('a category row opens Transactions filtered to that category and month; Uncategorised opens the month\'s list of them', /toTransactions\(\{ \.\.\.EMPTY_LIST_FILTER, type: 'spend', category: label \}, 'counted'\)/.test(scr) && /if \(label === 'Uncategorised'\) return setCatDrill\(label\)/.test(scr));
  ck('Today opens Transactions (this month); Cash in hand opens the withdraw entry; a negative balance shows a minus and a warning sign', /const openToday = \(\) => \{ setMk\(monthKey\(\)\); toTransactions\(EMPTY_LIST_FILTER\)/.test(scr) && /type: 'transfer', toAccount: cashId/.test(scr) && /cashNow\.balance < 0 \? `⚠ \$\{inr\(cashNow\.balance\)\}`/.test(scr));
  ck('Recent is the newest three, with See all', /\.slice\(0, 3\), \[month\]\)/.test(scr) && /right=\{month\.length \? 'See all' : null\}/.test(scr));
  ck('the floating + Add expense button and the bottom tabs are as before', /accessibilityLabel="Add transaction"/.test(scr) && /position: 'absolute', right: 20, bottom: fabBottom/.test(scr) && /<BottomTabs/.test(scr));
  ck('the other tabs and the month picker are untouched', /activeTab === 'insights' \? \(/.test(scr) && /activeTab === 'manage' \? \(/.test(scr) && /accessibilityLabel=\{tr\('Choose month'\)\}/.test(scr));

  section('Overview: everything old is still reachable under "More this month"');
  const start = scr.indexOf('<SectionHead title="More this month"');
  const end = scr.indexOf(') : activeTab === \'insights\'');
  const more = scr.slice(start, end);
  ck('the rows are collapsed to begin with; open ones are remembered for the session only', /useState\(\(\) => \(\{ \.\.\.MORE_OPEN \}\)\)/.test(scr) && /^let MORE_OPEN = \{\};/m.test(scr) && /\{expandable && open && /.test(scr) && !/AsyncStorage|localStorage/.test(scr.slice(scr.indexOf('let MORE_OPEN'), scr.indexOf('let MORE_OPEN') + 200)));
  ck('every key in MORE_KEYS has a row', MORE_KEYS.every((k) => new RegExp(`toggleMore\\('${k}'\\)|moreOpen\\.${k}\\b`).test(more) || (k === 'sms' && /setSmsReviewOpen\(true\)/.test(more)) || (k === 'insights' && /setActiveTab\('insights'\)/.test(more))), MORE_KEYS.filter((k) => !new RegExp(`moreOpen\\.${k}\\b`).test(more)).join());
  ck('To pay, Due soon: the old cards and their actions (Deliveries, pay again, All n)', /navigation\.navigate\('Deliveries'\)/.test(more) && /onPress=\{\(\) => payAgain\(d\)\}/.test(more) && /setShowAllDues/.test(more));
  ck('the old components are all rendered inside it', ['TodayCard', 'PaceCard', 'LeftoverGoalCard', 'WeekCard', 'EnvelopesCard', 'LoansCard', 'SpendCalendar'].every((c) => new RegExp(`<${c}\\b`).test(more)));
  ck('plan, month end, bank messages, savings, the check-total list, the report and the money summary are inside it', /plan\.dues/.test(more) && /plan\.mains/.test(more) && /moveToNextMonth\(y\)/.test(more) && /setSmsReviewOpen\(true\)/.test(more) && /monthSaving\.byMain/.test(more) && /setCheckOpen\(true\)/.test(more) && /shareMonthReport\(data\.expenses, mk\)/.test(more) && /shareMoneySummary\(data, mk\)/.test(more) && /openBudget/.test(more));
  ck('a count badge on To pay and Due soon (red when something is late)', /title="To pay"[\s\S]*?badge=\{owed\.length\} badgeDanger/.test(more) && /title="Due soon"[\s\S]*?badge=\{urgent \|\| openDues\.length\} badgeDanger=\{urgent > 0\}/.test(more));
  ck('rows are buttons that say whether they are open', /accessibilityState=\{expandable \? \{ expanded: !!open \} : undefined\}/.test(scr));
  ck('the old Overview pieces that are not rows any more are gone (the orange hero, the old category bars)', !/HeroSurface grad="orange"/.test(scr) && !/Spent in\} \{periodLabel/.test(scr));

  section('Overview: words and release note');
  const rows = new Map(NEW_ROWS.map((r) => [r[0], r]));
  const words = ['Budget {amt}', 'Edit budget', 'Set a budget', 'All categories', '{n} more', 'Opens the transactions for this category', 'Cash in hand', 'Opens the transactions for today', 'More this month', '{amt} owed', '{n} coming up', 'Bank messages to review', "Today's limit and cash", 'Pace, week and envelopes', 'Plan the rest of the month', 'Money lent and borrowed', 'Budget, savings and money in', 'Calendar and report', 'Money health and when you spend', 'Opens Insights', '{amt} over limit', 'Move it, and it counts in {month}'];
  ck('the new words have Telugu and Hindi', words.every((w) => translate(w, 'te') !== w && translate(w, 'hi') !== w && rows.has(w)), words.filter((w) => translate(w, 'te') === w).join(' | '));
  ck('the words the rows and status lines use are translated too', ['Spent this month', 'To pay', 'Due soon', 'Today', 'Recent', 'See all', '{amt} left', '{amt} over', 'Where it went'].every((w) => translate(w, 'te') !== w && translate(w, 'hi') !== w));
  ck('placeholders survive in Telugu and Hindi', words.filter((w) => /\{\w+\}/.test(w)).every((w) => (w.match(/\{\w+\}/g) || []).every((p) => translate(w, 'te').includes(p) && translate(w, 'hi').includes(p))));
  ck('no English line is listed twice in the new rows', new Set(NEW_ROWS.map((r) => r[0])).size === NEW_ROWS.length);
  const rel = RELEASES.find((x) => x.id === '2027-03-01-expenses-overview');
  ck('a What\'s new note near the top, three lines, Telugu and Hindi, a unique id', !!rel && RELEASES.indexOf(rel) >= 0 && rel.items.length === 3 && new Set(RELEASES.map((r) => r.id)).size === RELEASES.length && [rel.title, ...rel.items].every((k) => translate(k, 'te') !== k && translate(k, 'hi') !== k));
  ck('the app version is not bumped', JSON.parse(src('app.json')).expo.version === '1.2.4');
}
