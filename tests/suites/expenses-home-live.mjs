import fs from 'node:fs';
import { ringPace, wentOver, rowInDelay, weekHeights, flyingEntry, PACE_AHEAD, ROW_IN_STAGGER_MS, ROW_IN_ROWS } from '../../src/expensesMotionCore.js';
import { weekSpend } from '../../src/expensesHomeCore.js';
import { RELEASES } from '../../src/releaseNotes.js';
import { NEW_ROWS } from '../../src/i18nNew.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Expenses live Home: the ring\'s pace');
  const day12 = { budget: 30000, day: 12, daysInMonth: 30 };
  ck('on track while spending is within pace (blue)', ringPace({ ...day12, spent: 11250 }).state === 'ok' && ringPace({ ...day12, spent: 11250 }).word === 'On track');
  ck('amber once 15% ahead of where it should be by today', PACE_AHEAD === 1.15 && ringPace({ ...day12, spent: 13900 }).state === 'ahead' && ringPace({ ...day12, spent: 13700 }).state === 'ok');
  ck('red only when over the budget', ringPace({ ...day12, spent: 30001 }).state === 'over' && ringPace({ ...day12, spent: 29000 }).state === 'ahead');
  ck('early in the month a few rupees are not "ahead" (at least 2% of the budget)', ringPace({ budget: 30000, day: 1, daysInMonth: 30, spent: 1500 }).state === 'ok');
  ck('the marker sits at today\'s share of the month; a past month has no marker and no pace word', ringPace({ ...day12, spent: 100 }).marker === 0.4 && ringPace({ ...day12, spent: 100, isCurrent: false }).marker === null && ringPace({ ...day12, spent: 100, isCurrent: false }).word === '');
  ck('no budget: no pace at all', ringPace({ spent: 500, budget: 0 }).state === 'none');
  ck('the shake only when spending goes over while on screen, never on the first draw', wentOver(false, true) && !wentOver(null, true) && !wentOver(true, true) && !wentOver(false, false));

  section('Expenses live Home: the last seven days');
  const now = new Date(2026, 10, 12, 18, 0);
  const at = (d, h = 10) => new Date(2026, 10, d, h).toISOString();
  const tx = [
    { id: 1, type: 'spend', amount: 620, at: at(12) }, { id: 2, type: 'spend', amount: 450, at: at(12, 19) },
    { id: 3, type: 'spend', amount: 980, at: at(6) }, { id: 4, type: 'spend', amount: 300, at: at(5) },
    { id: 5, type: 'spend', amount: 200, at: at(11), isExpense: false }, { id: 6, type: 'spend', amount: 999, at: at(11), needsReview: true },
    { id: 7, type: 'spend', amount: -150, at: at(10), refundOf: 'x' }, { id: 8, type: 'spend', amount: 500, at: at(10) }, { id: 9, type: 'income', amount: 9000, at: at(10) },
  ];
  const w = weekSpend(tx, now);
  ck('seven days, oldest first, today last', w.length === 7 && w[6].today && w[6].label === 'Thu' && w[0].key === '2026-11-06');
  ck('a future entry today is not counted yet; what was spent so far today is', w[6].total === 620);
  ck('Not counted and still-in-review spends are left out; income never counts', w[5].total === 0);
  ck('a refund takes its amount off its day', w[4].total === 350);
  ck('the day before the week is not in it', w[0].total === 980 && !w.some((d) => d.key === '2026-11-05'));
  ck('bar heights: the tallest is full, a small day shows a sliver, an empty day nothing', JSON.stringify(weekHeights([980, 10, 0, 490], 52)) === JSON.stringify([52, 3, 0, 26]) && weekHeights([0, 0]).every((x) => x === 0));

  section('Expenses live Home: rows and the new entry');
  ck('recent rows slide in 70 ms apart, the first five only; none with no motion', rowInDelay(0) === 0 && rowInDelay(4) === 4 * ROW_IN_STAGGER_MS && rowInDelay(ROW_IN_ROWS) === -1 && rowInDelay(0, false) === -1);
  const rows = [{ id: 'a', type: 'spend', amount: 450 }, { id: 'b', type: 'income', amount: 900 }, { id: 'c', type: 'spend', amount: -50 }, { id: 'd', type: 'spend', amount: 99, isExpense: false }];
  ck('only a new counted spend flies into the ring (not income, a refund or a Not counted spend)', flyingEntry(rows, ['a'])?.id === 'a' && !flyingEntry(rows, ['b', 'c', 'd']) && !flyingEntry(rows, []));

  section('Expenses live Home: the screen');
  const home = read('src/ExpensesHome.js'); const gauge = read('src/ExpensesGauge.js'); const ex = read('src/screens/Expenses.js'); const mo = read('src/ExpensesMotion.js');
  ck('the gauge sweeps on every visit with a glowing tip, today\'s marker and the pace word; it shakes when going over', /ringPace\(\{ spent, budget, day, daysInMonth, isCurrent \}\)/.test(gauge) && /showTip &&/.test(gauge) && /pace\.marker != null/.test(gauge) && /wentOver\(wasOver\.current, danger\)/.test(gauge) && /SHAKE_PX/.test(gauge));
  ck('Income, Budget and Safe to spend count up; Safe to spend has a live dot', (home.match(/useCountedInr\(/g) || []).length >= 4 && /live=\{showSafe\}/.test(home) && /<PulseDot on color=\{L\.moneyIn\}/.test(home));
  ck('the 7-day strip is on the current month\'s Home, fed by weekSpend', /<WeekStrip week=\{week\} \/>/.test(home) && /weekSpend\(txns, new Date\(\)\)/.test(ex) && /week=\{homeWeek\}/.test(ex));
  ck('rows slide in, their icons pop, a new entry\'s amount flies to the ring, the envelope wiggles', /<RowIn key=\{x\.id\} index=\{i\}>/.test(home) && /enter=\{i\}/.test(ex) && /<IconPop enter=\{enter\}/.test(ex) && /<FlyChip stamp=\{flying\.id\}/.test(home) && /<WiggleOnce delay=\{520\}>/.test(home));
  ck('every loop stops when it ends; no new module (Animated only, so it goes out as an update)', (mo.match(/Animated\.loop\(/g) || []).length === (mo.match(/loop\.stop\(\)/g) || []).length && !/from '(?:react-native-reanimated|lottie-react-native|moti)'/.test(mo + gauge + home));
  ck('the flying amount, the tip, the shake and the wiggle wait for full motion (not Smooth and soft)', /if \(!stamp \|\| !plan\.spring/.test(mo) && /const showTip = plan\.spring/.test(gauge) && /if \(!go \|\| !plan\.spring\)/.test(gauge) && /if \(!plan\.spring\) return undefined;\n    const a = Animated\.sequence\(\[Animated\.delay\(delay\)/.test(mo));

  section('Expenses live Home: words and note');
  const tr = new Map(NEW_ROWS.map((r) => [r[0], r]));
  ck('the pace words have Telugu and Hindi', ['On track', 'Ahead of pace', 'Over budget'].every((x) => tr.has(x) && tr.get(x)[1] && tr.get(x)[2]));
  ck('a release note says what moves', !!RELEASES.find((r) => r.id === '2027-05-20-expenses-live'));

  section('One workflow run per release');
  const verify = read('.github/workflows/verify.yml'); const ota = read('.github/workflows/ota-update.yml');
  ck('Verify no longer starts by itself on pull requests and pushes (only by hand)', !/^\s+pull_request:/m.test(verify) && !/^\s+push:/m.test(verify) && /workflow_dispatch:/.test(verify));
  ck('the one update run also compiles the native Kotlin, so nothing Verify checked is lost', /npm run verify/.test(ota) && /npm run compile:native/.test(ota));
}
