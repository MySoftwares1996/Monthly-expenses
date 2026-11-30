import { readFileSync } from 'node:fs';
import { VERSION_PATTERN, runningText } from '../../src/appUpdateCore.js';

export async function run({ ck, section }) {
  const e = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')).expo;
  const wf = readFileSync(new URL('../../.github/workflows/ota-update.yml', import.meta.url), 'utf8');

  section('Versions: APK, update and runtime');
  ck('the APK version and the update number are x.y.z', VERSION_PATTERN.test(e.version) && VERSION_PATTERN.test(e.extra.otaVersion));
  ck('the runtime is a fixed string, not the APK version\'s policy', typeof e.runtimeVersion === 'string' && VERSION_PATTERN.test(e.runtimeVersion));
  ck('over-the-air updates are on and point at the project', !!e.updates && e.updates.url === `https://u.expo.dev/${e.extra.eas.projectId}` && e.updates.requestHeaders['expo-channel-name'] === 'production');
  ck('the publish workflow puts the update number in front of its message and checks the numbers', /extra\.otaVersion/.test(wf) && /MESSAGE="\$OTA: \$MESSAGE"/.test(wf) && /must be like 1\.0\.1/.test(wf));

  section('Versions: what Settings shows');
  ck('built-in', runningText({ isEnabled: true, isEmbeddedLaunch: true, version: '1.1.0' }) === 'App 1.1.0 · built-in (no update yet)');
  ck('updates off', runningText({ isEnabled: false, version: '1.1.0' }) === 'App 1.1.0 · updates off');
  ck('an update shows its number', runningText({ isEnabled: true, isEmbeddedLaunch: false, updateId: 'abcdef12-3456', otaVersion: '1.0.2', version: '1.1.0' }).startsWith('App 1.1.0 · update 1.0.2'));
  ck('without a number it falls back to the short id', runningText({ isEnabled: true, isEmbeddedLaunch: false, updateId: 'abcdef12-3456', version: '1.1.0' }).startsWith('App 1.1.0 · update abcdef12'));
}
