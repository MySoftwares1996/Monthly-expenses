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

/** The version numbers: an APK is 1.1.0, 1.1.1, ... (app.json `version`); an over-the-air update is 1.0.1, 1.0.2, ... (app.json `extra.otaVersion`). */
export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** One line saying what is running: the app (APK) version and the update number, or that no update has arrived yet. */
export function runningText({ isEnabled, isEmbeddedLaunch, updateId, createdAt, version, otaVersion } = {}) {
  const app = version ? `App ${version}` : 'App';
  if (!isEnabled) return `${app} · updates off`;
  if (isEmbeddedLaunch || !updateId) return `${app} · built-in (no update yet)`;
  const d = createdAt ? new Date(createdAt) : null;
  const when = d && Number.isFinite(d.getTime()) ? ` · ${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
  return `${app} · update ${otaVersion || String(updateId).slice(0, 8)}${when}`;
}
