/**
 * Daily Expenses, live (iOS look): the pace card, the swipe actions on a row, a row that was just added, the Insights ring drawn in arc
 * by arc, bars that grow, content that slides with the month, a green check after a save, empty states. The pure parts are tested here
 * (src/expensesHomeCore.js paceStatus / newRowIds / rowSwipeActions, src/expensesMotionCore.js); the screens are checked for using the
 * shared kit and the motion plan (reduce motion, Always show animations and Smooth mode all come through src/iosMotion.js).
 */
import fs from 'node:fs';
import { paceStatus, PACE_WORDS, newRowIds, rowSwipeActions, daysInMonthOf } from '../../src/expensesHomeCore.js';
import {
  drawnArcs, monthDirection, barDelay, paceFill, FRESH_MS, PULSE_FROM, SAVED_MS, CHIP_POP, CHIP_POP_MS, SAVE_SQUEEZE, ARC_MS, BAR_MS, BAR_STAGGER_MS, CARD_STAGGER_ROWS,
} from '../../src/expensesMotionCore.js';
import { swipeEnd, swipeRest } from '../../src/kit/kitCore.js';
import { SWIPE } from '../../src/kit/tokens.js';

export async function run({ ck, section }) {
  const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

  section('Pace against the plan');
  ck('no limit (or no days) means no plan: the card is not shown', paceStatus({ spent: 500, limit: 0, day: 5, daysInMonth: 30 }).hasPlan === false && paceStatus({ spent: 500, limit: 1000, day: 5, daysInMonth: 0 }).hasPlan === false);
  const mid = paceStatus({ spent: 14000, limit: 28000, day: 15, daysInMonth: 30 });
  ck('half the limit spent half way through the month is on track (green)', mid.hasPlan && mid.status === 'ontrack' && mid.tone === 'good' && Math.abs(mid.expected - 0.5) < 1e-9 && Math.abs(mid.actual - 0.5) < 1e-9);
  ck('clearly below the pace is under plan (green)', paceStatus({ spent: 7000, limit: 28000, day: 15, daysInMonth: 30 }).status === 'under' && paceStatus({ spent: 7000, limit: 28000, day: 15, daysInMonth: 30 }).tone === 'good');
  ck('5 to 15 points above the pace is slightly ahead (amber)', paceStatus({ spent: 16800, limit: 28000, day: 15, daysInMonth: 30 }).status === 'ahead' && paceStatus({ spent: 16800, limit: 28000, day: 15, daysInMonth: 30 }).tone === 'warn');
  ck('more than 15 points above the pace is over plan (red)', paceStatus({ spent: 21000, limit: 28000, day: 15, daysInMonth: 30 }).status === 'over' && paceStatus({ spent: 21000, limit: 28000, day: 15, daysInMonth: 30 }).tone === 'bad');
  ck('the whole limit spent is over plan whatever the day', paceStatus({ spent: 28001, limit: 28000, day: 30, daysInMonth: 30 }).status === 'over');
  ck('the bar fill is capped at the whole bar and never negative', paceFill(0.4) === 0.4 && paceFill(1.7) === 1 && paceFill(-3) === 0 && paceFill('x') === 0);
  ck('every status has its words', ['under', 'ontrack', 'ahead', 'over'].every((k) => !!PACE_WORDS[k]) && PACE_WORDS.ahead === 'slightly ahead of plan');
  ck('days in a month, a leap February included', daysInMonthOf(new Date(2028, 1, 10)) === 29 && daysInMonthOf(new Date(2027, 1, 10)) === 28 && daysInMonthOf(new Date(2026, 10, 9)) === 30);

  section('A row that was just added');
  ck('the first look has no new rows; later looks name only the ids that were not there', JSON.stringify(newRowIds(null, [{ id: 'a' }])) === '[]' && JSON.stringify(newRowIds(new Set(['a']), [{ id: 'b' }, { id: 'a' }])) === JSON.stringify(['b']) && JSON.stringify(newRowIds(['a', 'b'], [{ id: 'a' }, { id: 'b' }])) === '[]');
  ck('the tint fades over 1.2 s and the figure pulses from 1.15', FRESH_MS === 1200 && PULSE_FROM === 1.15);

  section('Swipe actions on a Transactions row');
  const spend = { id: 'x1', type: 'spend', isExpense: true };
  const off = { id: 'x2', type: 'spend', isExpense: false };
  const linked = { id: 'x3', type: 'spend', link: { src: 'loan' } };
  const income = { id: 'x4', type: 'income' };
  ck('a counted spend offers "Not expense" (it sets isExpense false) and Delete', rowSwipeActions(spend).notExpense && rowSwipeActions(spend).notExpenseWord === 'Not expense' && rowSwipeActions(spend).notExpenseNext === false && rowSwipeActions(spend).canDelete);
  ck('a not-counted spend offers "Count as expense" (it sets isExpense true)', rowSwipeActions(off).notExpenseWord === 'Count as expense' && rowSwipeActions(off).notExpenseNext === true);
  ck('an entry another tool keeps cannot be deleted here', rowSwipeActions(linked).canDelete === false && rowSwipeActions(linked).notExpense === true);
  ck('income has Delete only, no "Not expense"', rowSwipeActions(income).notExpense === false && rowSwipeActions(income).notExpenseNext === null && rowSwipeActions(income).canDelete);
  ck('the swipe with two actions: a short swipe opens both, a far one runs the main action', swipeRest('open', { reveal: SWIPE.reveal * 2 + 8 }) === -(SWIPE.reveal * 2 + 8) && swipeEnd(-(SWIPE.reveal * 2 + 8 + 80), 0, { reveal: SWIPE.reveal * 2 + 8, commit: SWIPE.reveal * 2 + 8 + 70 }) === 'commit' && swipeEnd(-90, 0, { reveal: SWIPE.reveal * 2 + 8, commit: SWIPE.reveal * 2 + 8 + 70 }) === 'open');

  section('Insights: arcs, bars and the month slide');
  const segs = [{ label: 'a', start: 0, end: 0.5 }, { label: 'b', start: 0.5, end: 0.8 }, { label: 'c', start: 0.8, end: 1 }];
  ck('the ring is drawn arc by arc: half way round only the first arc is whole', JSON.stringify(drawnArcs(segs, 0.4)) === JSON.stringify([{ label: 'a', start: 0, end: 0.4 }]) && drawnArcs(segs, 0.65).length === 2 && drawnArcs(segs, 0.65)[1].end === 0.65);
  ck('fully drawn it is the arcs as they were; nothing at 0', JSON.stringify(drawnArcs(segs, 1)) === JSON.stringify(segs) && drawnArcs(segs, 0).length === 0 && ARC_MS === 900);
  ck('bars grow over 600 ms, 40 ms apart, the first ten only', BAR_MS === 600 && barDelay(0) === 0 && barDelay(3) === 3 * BAR_STAGGER_MS && barDelay(CARD_STAGGER_ROWS) === 0 && barDelay(2, false) === 0);
  ck('a later month slides in from the right, an earlier one from the left, the same month not at all', monthDirection('2026-10', '2026-11') === 1 && monthDirection('2026-11', '2026-10') === -1 && monthDirection('2026-11', '2026-11') === 0 && monthDirection(null, '2026-11') === 0);

  section('Add transaction');
  ck('the check after a save stays 0.9 s, a chip pops to 1.08 over 120 ms, the Save button dips to 0.94', SAVED_MS === 900 && CHIP_POP === 1.08 && CHIP_POP_MS === 120 && SAVE_SQUEEZE === 0.94);
  const add = src('src/screens/AddTransaction.js'); const parts = src('src/addTxnIosParts.js');
  ck('a successful save shows the green check (iOS look, not with reduce motion) before it closes; Save & add another resets the form at once', /SuccessOverlay visible=\{!!saved\}/.test(add) && /t\.ios && kitPlan\.animate\) setSaved\(\{ caption: `\$\{tr\('Saved'\)\} · \$\{inr\(amt\)\}`, back: true \}\)/.test(add) && /else navigation\.goBack\(\)/.test(add) && /back: false/.test(add));
  ck('the save logic is untouched: the same save runs, only the way out waits for the check', /done\.current = true;\n      if \(t\.ios && kitPlan\.animate\)/.test(add) && /setResetAt\(Date\.now\(\)\);\n      if \(t\.ios/.test(add));
  ck('Save and Save & add dip under the finger; the amount nudges when a digit is added; the category chips pop', /<SqueezeBox/.test(add) && /<AmountTick text=\{amount\}>/.test(add) && /<ChipPop on=\{!!shown\}/.test(parts));

  section('The screens use the kit and the motion plan');
  const home = src('src/ExpensesHome.js'); const gauge = src('src/ExpensesGauge.js'); const ring = src('src/ExpensesRing.js'); const mot = src('src/ExpensesMotion.js');
  const ex = src('src/screens/Expenses.js'); const tabs = src('src/ExpensesInsightsTabs.js'); const acc = src('src/ExpensesAccountsTab.js'); const sw = src('src/kit/SwipeRow.js');
  ck('Home: the pulse on Safe to spend, the review card slides in, a new entry keeps a green tint, sections rise in on every visit; no separate pace card (the ring says the pace)', !/<PlanPaceCard/.test(home) && /pulse live=\{showSafe\} label=\{tr\('Safe to spend'\)\}/.test(home) && /<SlideInRight>/.test(home) && /FreshHighlight/.test(home) && /const intro = true;/.test(home) && /HomeRise index=\{0\} play=\{intro\}/.test(home));
  ck('the pace card itself still hides with no plan (kept for any other screen)', /if \(!p\.hasPlan\) return null/.test(mot));
  ck('the ring sweeps and the amount counts up every time Home opens; later it follows changes', !/useIntroOnce/.test(gauge) && /AnimatedCircle/.test(gauge) && /useCountUp\(wholeRupees\(spent\)\)/.test(gauge) && /new Animated\.Value\(plan\.animate \? 0 : g\.fraction\)/.test(gauge) && /danger = red == null/.test(gauge));
  ck('Insights: the ring is drawn in arc by arc once per start and the total counts up', /drawnArcs\(segs, progress\)/.test(ring) && /useIntroOnce\('expenses-ring'\)/.test(ring) && /CountText play=\{intro\}/.test(ring));
  ck('Insights: category cards rise in with a stagger and their bars, the merchant bars and the Trends columns grow', /<StaggerItem key=\{r\.label\} index=\{rowIndex\}>/.test(tabs) && (tabs.match(/<GrowBar/g) || []).length >= 2 && /<GrowColumn/.test(tabs));
  ck('Insights: the content slides with the month; Budgets bars fill; the tab page fades and slides', /<MonthSlide monthKey=\{isAll \? 'all' : mk\}>/.test(ex) && (ex.match(/<ProgressBar grow/g) || []).length === 2 && /<IosTabFade on=\{t\.ios\}/.test(ex));
  ck('Accounts: cards rise in and the figures count up once per start', /<StaggerItem index=\{index\}>/.test(acc) && /useIntroOnce\('expenses-accounts'\)/.test(acc) && /index=\{accIndex\}/.test(src('src/ExpenseManage.js')));
  ck('Transactions (iOS): rows rise in, swipe left shows "Not expense" and Delete, Undo comes through the same bar as before; the other looks keep their own swipe', /<KitSwipeRow label=\{rowTitle\(x\)\} actionLabel="Delete" tone="bad"/.test(ex) && /secondary=\{acts\.notExpense/.test(ex) && /flipExpense/.test(ex) && /setPendingUndo\('Expenses'/.test(ex) && /<SwipeRow onDelete=\{\(\) => deleteOne\(x\)\} onCopy=\{\(\) => copyToToday\(x\)\}>/.test(ex));
  ck('copy to today stays reachable on the iOS look by pressing and holding a row', /onLongPress=\{\(\) => copyToToday\(x\)\}/.test(ex) && /onLongPress=\{onLongPress\}/.test(ex));
  ck('the swipe row takes an optional second action with its own accessibility action', /secondary/.test(sw) && /name: 'secondary'/.test(sw));
  ck('empty states: no entries / no matches use the kit EmptyState with one action, on the iOS look only', /<EmptyState icon=\{query\.trim\(\) \|\| filterN \? '🔍' : '🧾'\}/.test(ex) && /Clear filters/.test(ex) && /EmptyState icon="🧾"/.test(home));
  ck('the + button dips under the finger (PressScale)', /<PressScale onPress=\{\(\) => onChange\(x\.key\)\}/.test(src('src/iosChrome.js')));
  ck('every piece asks the shared motion plan, so reduce motion, Always show animations and Smooth mode all apply', (mot.match(/useMotionPlan\(\)/g) || []).length >= 8 && /useMotionPlan/.test(src('src/charts.js')) && /useMotionPlan/.test(gauge) && /useMotionPlan/.test(ring));
  ck('no hard-coded colour in the new motion file, sizes by t.fs', !/#[0-9a-fA-F]{3,6}\b/.test(mot) && /t\.fs\(/.test(mot));

  section('Expenses live: words and note');
  const { RELEASES } = await import('../../src/releaseNotes.js');
  const note = RELEASES.find((r) => r.id === '2027-05-13-expenses-live');
  ck('a release note says what moves, in English', !!note && /Daily Expenses/.test(note.title) && note.items.length >= 3);
  const rows = (await import('../../src/i18nGroupExpenses.js')).GROUP_EXPENSES_ROWS;
  ck('every new word has Telugu and Hindi, none repeated', rows.length >= 12 && rows.every((r) => r.length === 3 && r[1] && r[2]) && new Set(rows.map((r) => r[0])).size === rows.length);
  ck('the words are wired into the dictionary', /GROUP_EXPENSES_ROWS/.test(src('src/i18n.js')));
}
