/**
 * Monthly Expenses' theme: Material 3 (Material You). Pure colour logic, so it is tested.
 *
 * - Dynamic Color: on Android 12+ the scheme is built from the phone's wallpaper palette (the system_accent / system_neutral
 *   tones, read by the native module's dynamicColors()). Elsewhere, or when the phone gives none, the app's own blue scheme.
 * - The money colours never follow the wallpaper: income green, expense orange-red and the warning amber are the same on
 *   every phone, so an amount always means the same thing at a glance.
 */

/** The app's own scheme (Android 7-11, or Dynamic Color unavailable): Material 3 roles around the brand blue. */
export const MONTHLY_EXPENSES_THEME = {
  light: {
    primary: '#1F5EDB', onPrimary: '#FFFFFF', primaryContainer: '#DAE2FF', onPrimaryContainer: '#001946',
    secondaryContainer: '#DCE2F9', onSecondaryContainer: '#141B2C',
    surface: '#F9F9FF', surfaceContainer: '#EDEDF4', surfaceContainerHigh: '#E7E8EE', surfaceContainerHighest: '#E1E2E8',
    onSurface: '#1A1B20', onSurfaceVariant: '#44474F', outline: '#757780', outlineVariant: '#C5C6D0',
  },
  dark: {
    primary: '#8AB4FF', onPrimary: '#002E69', primaryContainer: '#00429A', onPrimaryContainer: '#DAE2FF',
    secondaryContainer: '#3F4759', onSecondaryContainer: '#DCE2F9',
    surface: '#121318', surfaceContainer: '#1E1F25', surfaceContainerHigh: '#292A2F', surfaceContainerHighest: '#33353A',
    onSurface: '#E3E2E9', onSurfaceVariant: '#C5C6D0', outline: '#8F9099', outlineVariant: '#44474F',
  },
};

/** Money and warning colours: fixed on all Android versions (they do not follow the wallpaper). */
export const MONEY_COLOURS = {
  light: { incomeColor: '#15803D', expenseColor: '#C2410C', warnColor: '#B45309', incomeBg: '#DCFCE7', expenseBg: '#FFEDD5', warnBg: '#FEF3C7' },
  dark: { incomeColor: '#5EDB8A', expenseColor: '#FF9A62', warnColor: '#FFC857', incomeBg: '#12301E', expenseBg: '#3A2010', warnBg: '#3A2E10' },
};

const HEX = /^#[0-9A-F]{6}$/i;

/**
 * The Material 3 scheme from the phone's wallpaper tones ({ accent1_600: '#RRGGBB', neutral1_10: ..., ... }), the way Android's
 * own dynamic colour maps them. Null when a tone is missing (Android 11 and earlier, or an unusual phone), so the caller falls
 * back to MONTHLY_EXPENSES_THEME.
 */
export function schemeFromTones(tones, dark) {
  if (!tones || typeof tones !== 'object') return null;
  const pick = dark
    ? { primary: 'accent1_200', onPrimary: 'accent1_800', primaryContainer: 'accent1_700', onPrimaryContainer: 'accent1_100',
      secondaryContainer: 'accent2_700', onSecondaryContainer: 'accent2_100',
      surface: 'neutral1_900', surfaceContainer: 'neutral1_800', surfaceContainerHigh: 'neutral1_700', surfaceContainerHighest: 'neutral1_700',
      onSurface: 'neutral1_100', onSurfaceVariant: 'neutral2_200', outline: 'neutral2_400', outlineVariant: 'neutral2_700' }
    : { primary: 'accent1_600', onPrimary: 'accent1_0', primaryContainer: 'accent1_100', onPrimaryContainer: 'accent1_900',
      secondaryContainer: 'accent2_100', onSecondaryContainer: 'accent2_900',
      surface: 'neutral1_10', surfaceContainer: 'neutral1_50', surfaceContainerHigh: 'neutral1_100', surfaceContainerHighest: 'neutral1_100',
      onSurface: 'neutral1_900', onSurfaceVariant: 'neutral2_700', outline: 'neutral2_500', outlineVariant: 'neutral2_200' };
  const out = {};
  for (const [role, key] of Object.entries(pick)) {
    const v = tones[key];
    if (typeof v !== 'string' || !HEX.test(v)) return null;
    out[role] = v.toUpperCase();
  }
  return out;
}

/** The scheme to draw: Dynamic Color when the phone gives one, else the app's own. */
export const materialScheme = (dark, tones = null) => schemeFromTones(tones, dark) || MONTHLY_EXPENSES_THEME[dark ? 'dark' : 'light'];

/** `#RRGGBB` at `a` (0-1) as rgba(), for the pressed and fill layers Material 3 draws over a surface. */
export const alpha = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * The shared interface tokens (src/themeData.js iosTokens) in Material 3 colours and shapes: the page is the surface, cards are
 * filled surface containers with no shadow, primary for buttons and highlights, rounder 16 dp cards and pill-shaped search.
 */
export function materialTokens(base, dark, scheme) {
  const s = scheme;
  const m = MONEY_COLOURS[dark ? 'dark' : 'light'];
  return {
    ...base,
    radius: 16, searchRadius: 28, iconRadius: 12, button: 48, segHeight: 40, searchHeight: 48,
    bg: s.surface, group: s.surfaceContainer, sep: s.outlineVariant, label: s.onSurface, secondary: s.onSurfaceVariant, chevron: s.outline,
    blue: s.primary, onBlue: s.onPrimary, green: m.incomeColor, red: m.expenseColor,
    pressed: alpha(s.onSurface, 0.1), fill: s.surfaceContainerHighest, segThumb: s.secondaryContainer,
    bar: s.surfaceContainer, switchOff: s.surfaceContainerHighest, knobColor: dark ? s.onSurfaceVariant : '#FFFFFF',
    icons: { ...base.icons, blue: s.primary, green: m.incomeColor, red: m.expenseColor, orange: m.warnColor },
    material: s, money: m, dark: !!dark,
  };
}

/** The Expenses screen's own palette (src/expensesLook.js) in Material 3: filled cards, primary buttons, the money colours. */
export function materialExpensesLook(base, dark, scheme) {
  const s = scheme;
  const m = MONEY_COLOURS[dark ? 'dark' : 'light'];
  return {
    ...base,
    bg: s.surface, card: s.surfaceContainer, ink: s.onSurface, secondary: s.onSurfaceVariant,
    primary: s.primary, onPrimary: s.onPrimary, blue: s.primary,
    moneyIn: m.incomeColor, danger: m.expenseColor, amber: m.warnColor,
    hair: s.outlineVariant, track: s.surfaceContainerHighest, chip: s.surfaceContainerHigh,
    tagBg: s.secondaryContainer, tagInk: s.onSecondaryContainer, weekBar: s.primaryContainer,
    warnBg: m.warnBg, warnInk: m.warnColor, okBg: m.incomeBg, dangerBg: m.expenseBg,
    radius: 16, shadowOpacity: 0, elevation: 0,
  };
}
