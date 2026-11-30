import fs from 'node:fs';
import { NEW_ROWS } from '../../src/i18nNew.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Cards: copy buttons and the network on the card face');
  const face = read('src/cardParts.js');
  const cards = read('src/screens/Cards.js');
  ck('the card face has copy buttons for the number, the expiry date and the CVV, only when the screen passes onCopy and the card is not a stacked strip', /onCopy\('num'\)/.test(face) && /onCopy\('exp'\)/.test(face) && /onCopy\('cvv'\)/.test(face) && (face.match(/!!onCopy && !stacked/g) || []).length === 3);
  ck('the CVV button copies without ever drawing the CVV on the card', !/card\.cvv\s*\}\s*<\/Text>/.test(face) && /CVV ⧉/.test(face));
  ck('the network (Visa, Mastercard ...) is drawn large, 30, on the face', /fontSize: t\.fs\(stacked \? 18 : 30\)/.test(face) && /String\(card\.network\)\.toUpperCase\(\)/.test(face));
  ck('the copy buttons are labelled for screen readers', /accessibilityLabel=\{tr\(what\)\}/.test(face));
  ck('the card page copies the number, the expiry and the CVV with the self-clearing copy, each with its own key', /`\$\{open\.id\}:\$\{key\}`/.test(cards) && /copyCleared\(text, clipSec \* 1000\)/.test(cards) && /key, 'num'|'num'/.test(cards));
  const has = (k) => NEW_ROWS.some((r) => r[0] === k && r[1] && r[2]);
  ck('the new words have Telugu and Hindi', ['Copy expiry date', 'Expiry date', 'Card network'].every(has));
}

