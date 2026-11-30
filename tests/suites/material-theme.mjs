import { MONTHLY_EXPENSES_THEME, MONEY_COLOURS, schemeFromTones, materialScheme, materialTokens, materialExpensesLook } from '../../src/materialCore.js';
import { lookStyleOf, normaliseAppearance, appearanceThemeKey, DEFAULT_LOOK_STYLE } from '../../src/nightModeCore.js';
import { iosTokens } from '../../src/themeData.js';

// Android's wallpaper tones as the native module returns them: every palette and tone, a plain #RRGGBB each.
const tones = {};
for (const p of ['accent1', 'accent2', 'neutral1', 'neutral2']) for (const t of [0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]) {
  const v = Math.round(255 * (1 - t / 1000)).toString(16).padStart(2, '0');
  tones[`${p}_${t}`] = `#${p === 'accent1' ? '20' : v}${v}${p.startsWith('accent') ? 'FF' : v}`.toUpperCase();
}

export async function run({ ck, section }) {
  section('Material 3: still offered, kept when picked');
  ck('Material 3 is no longer the default (Ledger is)', DEFAULT_LOOK_STYLE !== 'material' && lookStyleOf({ lookStyle: 'material' }) !== 'material');
  ck('a style picked on purpose is kept', lookStyleOf({ lookStyle: 'ios', lookStyleChosen: true }) === 'ios' && lookStyleOf({ lookStyle: 'material', lookStyleChosen: true }) === 'material');
  ck('light / dark follows the phone unless chosen', normaliseAppearance(undefined) === 'system' && appearanceThemeKey({}, 'dark') !== appearanceThemeKey({}, 'light'));

  section('Material 3: the app\'s own colours (Android 7-11)');
  const L = MONTHLY_EXPENSES_THEME.light; const D = MONTHLY_EXPENSES_THEME.dark;
  ck('primary is the brand blue, lighter in dark mode', L.primary === '#1F5EDB' && D.primary === '#8AB4FF');
  ck('money colours are fixed: income green, expense orange-red, warning amber',
    MONEY_COLOURS.light.incomeColor === '#15803D' && MONEY_COLOURS.dark.incomeColor === '#5EDB8A'
    && MONEY_COLOURS.light.expenseColor === '#C2410C' && MONEY_COLOURS.dark.expenseColor === '#FF9A62'
    && MONEY_COLOURS.light.warnColor === '#B45309' && MONEY_COLOURS.dark.warnColor === '#FFC857');
  ck('no wallpaper tones: the app\'s own scheme', materialScheme(false, null) === L && materialScheme(true, {}) === D);

  section('Material 3: Dynamic Color (Android 12+)');
  const dl = schemeFromTones(tones, false); const dd = schemeFromTones(tones, true);
  ck('light uses accent1 600 for primary, neutral1 10 for the page', dl.primary === tones.accent1_600 && dl.surface === tones.neutral1_10 && dl.onSurface === tones.neutral1_900);
  ck('dark uses accent1 200 for primary, neutral1 900 for the page', dd.primary === tones.accent1_200 && dd.surface === tones.neutral1_900 && dd.onSurface === tones.neutral1_100);
  ck('a missing or broken tone falls back to the app\'s own scheme', schemeFromTones({ ...tones, accent1_600: 'blue' }, false) === null && materialScheme(false, { accent1_600: '#123456' }) === L);

  section('Material 3: the tokens the screens draw with');
  const k = iosTokens(false, 'material', null, dl);
  ck('buttons and highlights take the primary; money keeps its own colours', k.blue === dl.primary && k.green === MONEY_COLOURS.light.incomeColor && k.red === MONEY_COLOURS.light.expenseColor && k.icons.orange === MONEY_COLOURS.light.warnColor);
  ck('filled cards on the surface, rounder corners', k.bg === dl.surface && k.group === dl.surfaceContainer && k.radius === 16 && k.searchRadius === 28);
  ck('without a scheme the default blue scheme is used', iosTokens(true, 'material').blue === '#8AB4FF');
  const look = materialExpensesLook({ bank: ['#000000'] }, true, D);
  ck('Expenses: primary buttons, flat cards, money colours', look.primary === D.primary && look.card === D.surfaceContainer && look.elevation === 0 && look.moneyIn === '#5EDB8A' && look.danger === '#FF9A62' && look.warnInk === '#FFC857' && look.bank.length === 1);
  ck('the money colours are not touched by Dynamic Color', materialTokens({ icons: {} }, false, dl).green === '#15803D');
}
