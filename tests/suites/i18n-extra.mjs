import { translate } from '../../src/i18n.js';
import { EXTRA_ROWS, PATTERNS } from '../../src/i18nExtra.js';

export async function run({ ck, section }) {
  section('More Telugu / Hindi');
  ck('every extra row has en, te and hi', EXTRA_ROWS.every((r) => r.length === 3 && r.every((x) => typeof x === 'string' && x)));
  const [en, te, hi] = EXTRA_ROWS[0];
  ck('an extra row translates', translate(en, 'te') === te && translate(en, 'hi') === hi && translate(en, 'en') === en);
  ck('patterns are regex + two functions', PATTERNS.every((p) => p[0] instanceof RegExp && typeof p[1] === 'function' && typeof p[2] === 'function'));
  const med = translate('💊 Time for Dolo', 'te');
  ck('medicine reminder keeps the name', med.includes('Dolo') && med !== '💊 Time for Dolo');
  ck('hindi too', translate('💊 Time for Dolo', 'hi').includes('Dolo'));
  ck('unknown text unchanged', translate('Zzz unknown', 'te') === 'Zzz unknown');
}
