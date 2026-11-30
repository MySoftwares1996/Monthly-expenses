import React, { createContext, useContext, useMemo, useEffect, useState } from 'react';
import { useColorScheme, AccessibilityInfo } from 'react-native';
import { quiet } from './errorLog';
import { useStore } from './store';

import { iosGlassTokens, liquidGlassTokens } from './iosGlass';
import { fontLevelOf, BRAND, THEMES, FONT_LEVELS, SPLASH, GRADS, TILE, BENTO, IOS, iosTokens, glassTokens, smoothShadow } from './themeData';
import { appearanceThemeKey, lookStyleOf } from './nightModeCore';
import { setGlassBlur } from './blurSafe';
import { smoothFrom } from './smoothMode';
import { useDynamicTones } from './dynamicColor';
import { materialScheme } from './materialCore';

export { BRAND, THEMES, FONT_LEVELS, SPLASH, GRADS, TILE, BENTO, IOS, iosTokens };

const ThemeCtx = createContext(null);

// The theme last drawn, for props read outside a component's own useTheme (the keyboard's look on a plain TextInput).
let current = null;
/** 'dark' or 'light': the keyboard to show for a text box, matching the app's look (TextInput keyboardAppearance). */
export const keyboardLook = (t = current) => (t?.dark ? 'dark' : 'light');

/** The phone's "reduce transparency" accessibility setting, live; always false where the phone does not report it (Android). */
function usePhoneReduceTransparency() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let sub = null;
    AccessibilityInfo.isReduceTransparencyEnabled?.().then((v) => setOn(!!v)).catch(quiet('theme'));
    try { sub = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', (v) => setOn(!!v)); } catch (e) { quiet('theme')(e); }
    return () => { try { sub?.remove?.(); } catch (e) { quiet('theme')(e); } };
  }, []);
  return on;
}

export function ThemeProvider({ children }) {
  const { data } = useStore();
  // Settings > Look > Appearance: Light (the default), Dark, or Follow phone (the phone's dark mode, live as it changes).
  const phoneScheme = useColorScheme();
  const themeKey = appearanceThemeKey(data?.settings, phoneScheme);
  const fontLevel = fontLevelOf(data?.settings);   // Small unless the person picked a size
  // Settings > Look > Reduce transparency, or the phone's own setting where the phone tells us (iOS only; Android has none).
  const phoneReduce = usePhoneReduceTransparency();
  const reduce = !!data?.settings?.reduceTransparency || phoneReduce;
  // Settings > Look > Smooth and soft mode: lighter shadows (glassTokens) and the screens' plain background.
  const smooth = smoothFrom(data?.settings);
  // Settings > Look and feel > Style: 'ios' (default, the plain iOS look), 'glass' (iOS 26 glass), 'clean' or 'bento' (gradient tiles, src/bento.js). Applies at once, in light and dark.
  const style = lookStyleOf(data?.settings);
  // Material 3: Dynamic Color from the wallpaper on Android 12+, the app's own blue scheme elsewhere.
  const tones = useDynamicTones();
  const material = style === 'material';
  const ledger = style === 'ledger';     // Ledger, the default (src/ledgerCore.js)
  // iOS and Bento draw the iOS interface (large titles, inset grouped lists, glass bars; src/iosKit.js, src/iosChrome.js). Clean draws the app's
  // own simple interface (a plain top bar, flat bordered cards, a flat bottom bar: the classic branches of the same components) in pure white
  // (dark: black) with the real system colours. So the two looks are two interfaces, not one interface in two skins.
  const ios = style !== 'clean';
  const glassy = style === 'glass';       // the glass style: a coloured wallpaper, frosted cards, a floating bar
  // Glass blur (Settings > Look and feel, on unless switched off): the iOS glass look draws real blur behind its floating bar and top strip, also in Smooth mode.
  setGlassBlur(glassy && !reduce && data?.settings?.glassBlur !== false);

  const base = useMemo(() => {
    const t0 = THEMES[themeKey] || THEMES.pearl;
    const k = iosTokens(t0.dark, glassy ? (reduce ? 'system' : 'liquid') : style, t0, material ? materialScheme(t0.dark, tones) : null);   // Glass = iOS 26 glass; iOS = the plain system iOS look; Clean = pure white; Bento = the theme's own colours
    // The iOS style: every screen inherits the grey page and the white (dark: near-black) cards, so a screen not yet restyled still sits right on it.
    const t0b = { ...t0, bg: k.bg, bgAlt: k.bg, surface: k.group, surfaceAlt: t0.dark ? k.pressed : t0.surfaceAlt, border: k.sep };
    // Clean: the real system colours instead of the theme's single accent, and plain black / white text.
    const t = style === 'clean' || style === 'chat' || material || ledger ? { ...t0b, accent: k.blue, accentText: k.blue, ok: k.green, danger: k.red, warn: k.icons.orange, purple: k.icons.purple, pink: k.icons.pink, teal: k.icons.teal, indigo: k.icons.indigo, text: k.label, textDim: k.secondary } : t0b;
    const scale = FONT_LEVELS[fontLevel] || 1;
    const out = {
      ...t,
      glass: glassTokens(t, { smooth }),
      shadow: smooth ? smoothShadow(t) : t.shadow,
      smooth,
      iosTok: k,
      fs: (n) => Math.round(n * scale),
      fontLevel,
    };
    // The iOS style: flat iOS panel / chip / line tokens in place of the clean look's (src/iosGlass.js).
    // iOS: glass panels over a wallpaper (unless Reduce transparency is on: then the plain panels); Clean and Bento: the earlier panels.
    if (style === 'clean' || material || ledger) { const g = iosGlassTokens(out.glass, k); return { ...out, glass: { ...g, wall: { base: [k.bg, k.bg, k.bg, k.bg], blobs: [] } } }; }    // flat panels, one plain page colour, no glow
    return { ...out, glass: glassy && !reduce ? liquidGlassTokens(out.glass, k) : iosGlassTokens(out.glass, k) };
  }, [themeKey, fontLevel, reduce, smooth, ios, style, tones]);
  // t.ios: the iOS style is on (src/iosKit.js components then draw the iOS look; with it off they draw the existing one). t.iosTok: its tokens.
  const value = useMemo(() => ({ ...base, style, bento: style === 'bento', ios, material, ledger, flat: ledger || material || style === 'clean' || style === 'ios' || style === 'chat' || (glassy && reduce), glassy, chat: style === 'chat' }), [base, style, ios, reduce, glassy, ledger]);
  current = value;

  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

// Outside the provider (nothing renders there today) a bare theme would have no fs() and crash the first caller.
const FALLBACK_THEME = { ...THEMES.pearl, glass: glassTokens(THEMES.pearl), smooth: false, fs: (n) => n, fontLevel: 2, style: 'clean', bento: false, ios: false, flat: true, iosTok: iosTokens(false) };
export const useTheme = () => useContext(ThemeCtx) || FALLBACK_THEME;
/** 'ios', 'clean' or 'bento': the look the person picked in Settings > Look and feel > Style (iOS unless they chose another). */
export const useLookStyle = () => useTheme().style || 'clean';


// Pure colour maths lives in colour.js so it can be tested without React.
export { blend, opaque, withAlpha } from './colour';
