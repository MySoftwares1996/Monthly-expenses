import { translate } from '../../src/i18n.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
import { PHOTO_EDITOR_WORDS, PDF_EDITOR_WORDS, wordMap } from '../../src/editorWords.js';

export async function run({ ck, section }) {
  section('Telugu / Hindi for the newest screens');
  ck('every new row has English, Telugu and Hindi, all different from each other where they should be', NEW_ROWS.every((r) => r.length === 3 && r.every((x) => typeof x === 'string' && x.length) && r[1] !== r[0] && r[2] !== r[0] || /^(\d+(:\d+)?|A4|B&W)/.test(r[0])));
  ck('no English word is listed twice', new Set(NEW_ROWS.map((r) => r[0])).size === NEW_ROWS.length);
  const dup = [];
  for (const w of [...PHOTO_EDITOR_WORDS, ...PDF_EDITOR_WORDS]) {
    const te = translate(w, 'te'); const hi = translate(w, 'hi');
    if ((te === w || hi === w) && !/^(\d+:\d+|A4|B&W)$/.test(w)) dup.push(w);
  }
  ck('every word on the photo and PDF editor pages has Telugu and Hindi (' + dup.join(' | ') + ')', dup.length === 0);
  const m = wordMap(PHOTO_EDITOR_WORDS, (s) => translate(s, 'te'));
  ck('the page gets a map of English to Telugu', m.Save === 'సేవ్' && m['Hold: original'] && Object.keys(m).length > 40);
  ck('the Settings rows, alarm choices, card bill and water banner are covered', ['Critical', '💳  Add a credit card from its bill message', '💧 How much did you just drink?'].every((w) => translate(w, 'te') !== w && translate(w, 'hi') !== w));
}
