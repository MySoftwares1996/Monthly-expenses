/**
 * Undo after a quick action (a task completed, a drink removed). One at a time: a newer one commits the older one first. The bottom
 * banner is the app's own (src/ui.js UndoBar, in the iOS inverse banner style); it stays 5 seconds.
 *
 *   const undo = useUndo();
 *   undo.show('Task completed', { undo: () => restore(), commit: () => finalise() });   // `undo` puts it back; `commit` runs once the time is up
 *   return <View>...{undo.element}</View>;                                        // `above`: points to lift it above a tab bar or button
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UndoBar } from '../ui';
import { undoQueue } from './kitCore';
import { UNDO_MS } from './tokens';

export function UndoToast({ message, onUndo, onDone, above = 0 }) {
  return <UndoBar key={message} message={message} actionLabel="Undo" onAction={onUndo} onDone={onDone} seconds={UNDO_MS / 1000} above={above} />;
}

export function useUndo({ above = 0 } = {}) {
  const queue = useMemo(() => undoQueue(), []);
  const [cur, setCur] = useState(null);
  const timer = useRef(null);
  const clear = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  const show = useCallback((message, { undo, commit } = {}) => {
    clear();
    const item = queue.show({ message, undo, commit });
    setCur({ id: item.id, message: item.message });
    timer.current = setTimeout(() => { queue.expire(item.id); setCur((c) => (c && c.id === item.id ? null : c)); }, UNDO_MS + 400);
  }, [queue]);
  const pressUndo = useCallback(() => { clear(); if (cur) queue.press(cur.id); setCur(null); }, [queue, cur]);
  const done = useCallback(() => { setCur(null); }, []);
  // Leaving the screen commits what is still waiting.
  useEffect(() => () => { clear(); queue.dismiss(); }, [queue]);
  const element = cur ? <UndoToast key={cur.id} message={cur.message} onUndo={pressUndo} onDone={done} above={above} /> : null;
  return { show, element, pending: !!cur };
}
