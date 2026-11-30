/**
 * Dynamic Color: the phone's wallpaper tones (Android 12+), read once at start and again each time the app comes back to the
 * front (the wallpaper may have changed). Null until read, and always null where the phone or the build has none.
 */
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import Native from '../modules/native-tools';
import { quiet } from './errorLog';

let tones = null;
const listeners = new Set();

async function refresh() {
  if (Platform.OS !== 'android' || !Native?.dynamicColors) return;
  try {
    const next = await Native.dynamicColors();
    const changed = JSON.stringify(next || null) !== JSON.stringify(tones);
    tones = next && typeof next === 'object' && Object.keys(next).length ? next : null;
    if (changed) listeners.forEach((fn) => fn(tones));
  } catch (e) { quiet('dynamicColor')(e); }
}

/** The wallpaper tones, live. */
export function useDynamicTones() {
  const [value, setValue] = useState(tones);
  useEffect(() => {
    listeners.add(setValue);
    refresh();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    return () => { listeners.delete(setValue); sub.remove(); };
  }, []);
  return value;
}
