/**
 * Settings > App updates: the words for what the update check found. Pure, so they are tested; src/AppUpdate.js talks to expo-updates.
 * `state`: 'idle' | 'checking' | 'downloading' | 'ready' | 'current' | 'off' | 'error'.
 */
export const UPDATE_CHIP = { idle: 'Check for updates', checking: 'Checking…', downloading: 'Downloading…', ready: 'Restart to update', current: 'Check again', off: 'Check for updates', error: 'Try again' };

export const updateStatusText = (state, detail = '') => ({
  idle: 'Updates come by themselves when the app opens. Tap to check now.',
  checking: 'Looking for a new version…',
  downloading: 'Downloading the new version…',
  ready: 'A new version is ready. Restart the app to use it.',
  current: 'You have the latest version.',
  off: 'Updates are off in this build (a development copy, or an app installed before updates were added). Install the newest APK once.',
  error: `Could not check${detail ? `: ${detail}` : ''}. Check your internet and try again.`,
}[state] || '');

/** One line saying what is running: the built-in version, or an update (its short id and date). */
export function runningText({ isEnabled, isEmbeddedLaunch, updateId, createdAt, version } = {}) {
  const v = version ? `Version ${version}` : 'Version';
  if (!isEnabled) return `${v} · updates off`;
  if (isEmbeddedLaunch || !updateId) return `${v} · built-in (no update yet)`;
  const d = createdAt ? new Date(createdAt) : null;
  const when = d && Number.isFinite(d.getTime()) ? ` · ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
  return `${v} · update ${String(updateId).slice(0, 8)}${when}`;
}
