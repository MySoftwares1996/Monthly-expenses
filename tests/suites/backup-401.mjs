import fs from 'node:fs';
import { googleWords, isAuthRefused, AUTH_REFUSED } from '../../src/googleBackupCore.js';

const src = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
export async function run({ ck, section }) {
  section('Drive backup: Google refuses the saved sign-in (401)');
  const raw = 'Google Drive answered 401: Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential. See https://developers.google.com/identity/sign-in/web/devconsole-project.';
  ck('the 401 from Drive, however it is worded, is recognised', isAuthRefused(new Error(raw)) && isAuthRefused(new Error('Request had invalid authentication credentials')) && isAuthRefused(new Error('Expected OAuth 2 access token')) && isAuthRefused(new Error(AUTH_REFUSED)));
  ck('other failures are not taken for it', !isAuthRefused(new Error('Google Drive answered 403: storageQuotaExceeded')) && !isAuthRefused(new Error('No internet')) && !isAuthRefused(new Error('Google Drive answered 429: rateLimitExceeded')));
  ck('it is told in plain words, with what to do, not as Google\'s long error text', googleWords(new Error(raw)) === AUTH_REFUSED && !/OAuth|devconsole/.test(AUTH_REFUSED) && /Connect Google Drive/.test(AUTH_REFUSED));
  ck('a full Drive, a busy Drive and no internet still read as before', /full/i.test(googleWords(new Error('Google Drive answered 403: storageQuotaExceeded'))) && googleWords(new Error('network down')) !== AUTH_REFUSED);

  section('Drive backup: asks Google again before giving up');
  const gb = src('src/googleBackup.js');
  ck('a refused sign-in is tried once more after a short wait, other failures are not retried', /if \(!isAuthRefused\(e\)\) throw e;/.test(gb) && /if \(attempt === 1\) \{ await new Promise\(\(r\) => setTimeout\(r, 1500\)\); continue; \}/.test(gb) && /async function runOnce\(\)/.test(gb));
  ck('each try asks Google for a token itself, so the second one is a new request', /async function runOnce\(\)[\s\S]{0,200}const tok = await token\(interactive\)/.test(gb));

  section('Drive backup: a token Google keeps handing out is thrown away');
  ck('after the retry, a backup you asked for resets the Google access once and tries again; a background backup never shows a screen', /attempt === 2 && interactive && \(await resetGoogleAccess\(\)\)\) continue/.test(gb) && /async function resetGoogleAccess\(\)[\s\S]{0,300}NativeTools\.driveReset/.test(gb));
  ck('Connect Google Drive does the same when the list is refused, and an older build without the reset just reports it', /!isAuthRefused\(e\) \|\| !\(await resetGoogleAccess\(\)\)\) throw e;/.test(gb) && /if \(!NativeTools\?\.driveReset\) return false;/.test(gb));
  const mod = src('modules/native-tools/android/src/main/java/expo/modules/nativetools/NativeToolsModule.kt');
  ck('the native side has driveReset: it asks Google to revoke the Drive access, by name, and rejects E_DRIVE_RESET when it cannot', /AsyncFunction\("driveReset"\)/.test(mod) && /"revokeAccess"/.test(mod) && /E_DRIVE_RESET/.test(mod) && /driveReset: Native\.driveReset/.test(src('modules/native-tools/index.js')));

  section('Home: a failed backup is said once');
  const home = src('src/iosHome.js');
  ck('the Today card leaves the backup failure to the Needs you group', /backupSummary && backupSummary\.failed && !editing/.test(home));
}
