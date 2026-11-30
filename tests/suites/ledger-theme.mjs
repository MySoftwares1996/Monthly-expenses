import { LEDGER_COLOURS, LEDGER_MONEY, LEDGER_HERO, LEDGER_SIZES, ledgerTokens, ledgerExpensesLook, heroTone } from '../../src/ledgerCore.js';
import { MONEY_COLOURS } from '../../src/materialCore.js';
import { lookStyleOf, lookStylePatch, DEFAULT_LOOK_STYLE, LOOK_STYLES, OFFERED_LOOK_STYLES } from '../../src/nightModeCore.js';
import { iosTokens, contrast } from '../../src/themeData.js';
import { ringPace } from '../../src/expensesMotionCore.js';

export async function run({ ck, section }) {
  section('Ledger: the default look');
  ck('Ledger is the default style', DEFAULT_LOOK_STYLE === 'ledger' && lookStyleOf({}) === 'ledger' && lookStyleOf({ lookStyle: 'material' }) === 'ledger');
  ck('an old saved style that was never picked reads as Ledger', lookStyleOf({ lookStyle: 'clean', lookStyleChosen: false }) === 'ledger');
  ck('Material 3 picked on purpose is kept', lookStyleOf({ lookStyle: 'material', lookStyleChosen: true }) === 'material');
  ck('picking Ledger saves it as a choice', lookStylePatch('ledger').lookStyle === 'ledger' && lookStylePatch('ledger').lookStyleChosen === true);
  ck('Settings offers Ledger first, then Material 3', OFFERED_LOOK_STYLES.map((x) => x[0]).join() === 'ledger,material' && OFFERED_LOOK_STYLES.every(([k]) => LOOK_STYLES.some(([j]) => j === k)));

  section('Ledger: text can be read');
  for (const mode of ['light', 'dark']) {
    const c = LEDGER_COLOURS[mode]; const m = LEDGER_MONEY[mode]; const h = LEDGER_HERO[mode];
    ck(`${mode}: text and grey text on the page and on a card (4.5:1)`, [c.bg, c.card].every((bg) => contrast(c.ink, bg) >= 4.5 && contrast(c.dim, bg) >= 4.5));
    ck(`${mode}: the accent, money in and money out read on a card`, [c.accent, m.in, m.out].every((x) => contrast(x, c.card) >= 4.5));
    ck(`${mode}: text on the accent (a chosen chip, the Add button)`, contrast(c.onAccent, c.accent) >= 4.5);
    ck(`${mode}: the warning text on its soft background`, contrast(m.warn, m.warnBg) >= 4.5);
    ck(`${mode}: white figures and grey labels on the summary card`, contrast(h.ink, h.bg) >= 7 && contrast(h.dim, h.bg) >= 4.5);
  }

  section('Ledger: one meaning for money in every style');
  for (const mode of ['light', 'dark']) {
    const lm = LEDGER_MONEY[mode]; const mm = MONEY_COLOURS[mode];
    ck(`${mode}: out and warning are Material 3's colours`, lm.out === mm.expenseColor && lm.warn === mm.warnColor);
  }

  section('Ledger: the tokens the screens draw with');
  const k = iosTokens(false, 'ledger');
  ck('the shared tokens take Ledger colours', k.ledger === true && k.bg === LEDGER_COLOURS.light.bg && k.group === LEDGER_COLOURS.light.card && k.blue === LEDGER_COLOURS.light.accent && k.green === LEDGER_MONEY.light.in && k.red === LEDGER_MONEY.light.out);
  ck('tight sizes: 14 corners, 48 rows, 28 icons, 12 margins', k.radius === 14 && k.rowMin === 48 && k.icon === 28 && k.inset === 12 && LEDGER_SIZES.gutter === 12);
  ck('dark mode has its own colours', iosTokens(true, 'ledger').bg === LEDGER_COLOURS.dark.bg && iosTokens(true, 'ledger').dark === true);
  ck('a chosen chip is filled with the accent, its text readable', ledgerTokens({ icons: {} }, false).onBlue === LEDGER_COLOURS.light.onAccent);
  const look = ledgerExpensesLook({ bank: ['#000000'] }, false);
  ck('Expenses: flat cards with a hairline in light mode, the summary card colours', look.elevation === 0 && look.shadowOpacity === 0 && look.border === LEDGER_COLOURS.light.hair && look.hero === LEDGER_HERO.light && look.bank.length === 1);
  ck('Expenses: no hairline in dark mode', ledgerExpensesLook({}, true).border === undefined);

  section('Ledger: the pace word on the summary card');
  const p = (spent, day = 15) => ringPace({ spent, budget: 30000, day, daysInMonth: 30, isCurrent: true });
  ck('on track', heroTone(p(14000), false) === 'ok');
  ck('ahead of pace (15% ahead)', heroTone(p(20000), false) === 'ahead');
  ck('over the budget', heroTone(p(31000), true) === 'over');
  ck('no budget: no word', heroTone(ringPace({ spent: 100, budget: 0 }), false) === null);
}
