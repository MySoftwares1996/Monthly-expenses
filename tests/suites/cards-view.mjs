import fs from 'node:fs';
import { NEW_ROWS } from '../../src/i18nNew.js';
import { RELEASES } from '../../src/releaseNotes.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Cards: the card page has only Show and Copy buttons (option A)');
  const cards = read('src/screens/Cards.js');
  const page = cards.slice(cards.indexOf('<Sheet visible={!!open}'), cards.indexOf('<Sheet visible={!!form}'));
  ck('no big card picture on the page or in the screen', !/RealCard/.test(cards) && !/RealCard/.test(page));
  ck('every detail is a block with a label above the value, the label never wraps', /const block = /.test(cards) && /numberOfLines=\{1\} style=\{\{ color: K\.dim, fontSize: t\.fs\(12\.5\)/.test(cards));
  ck('the card number has Show and Copy; CVV has Show and Copy; expires, name, helpline, website and notes only Copy', /block\('Card number'[^\n]*hide: true[^\n]*copy: open\.number/.test(page) && /block\('CVV'[^\n]*hide: !!open\.cvv[^\n]*copy:/.test(page) && /block\('Expires'[^\n]*copy: open\.expiry/.test(page) && ['Name on card', 'Helpline', 'Website', 'Notes'].every((l) => new RegExp(`block\\('${l}'[^\\n]*copy:`).test(page) && !new RegExp(`block\\('${l}'[^\\n]*hide:`).test(page)));
  ck('Expires and CVV share one row', /flexDirection: 'row', gap: 10 \}\}>\s*\{!!open\.expiry && block\('Expires'/.test(page));
  ck('fields without a value are hidden', /\{!!open\.helpline && block/.test(page) && /\{!!open\.link && block/.test(page) && /\{!!open\.notes && block/.test(page) && /\{!!open\.name && block/.test(page));
  ck('Show and Copy are 44 pt round buttons with spoken names', /function RoundBtn/.test(cards) && /width: 44, height: 44, borderRadius: 22/.test(cards) && /label=\{`\$\{tr\(opts\.revealed \? 'Hide' : 'Show'\)\} \$\{tr\(label\)\}`\}/.test(cards));
  ck('three small tags (bank, type, network) sit under the header', /\[open\.bank, tr\(typeWord\(open\.type\)\), open\.network\]/.test(page));
  ck('Edit and Delete are the only other buttons, then the hint with both seconds', /tr\('Edit'\)/.test(page) && /tr\('Delete'\)/.test(page) && /Shown values hide after \{h\} seconds\. Copied text is cleared after \{n\} seconds\./.test(page) && /hideSec/.test(page) && /clipSec/.test(page));
  ck('no selectable text and copy still clears itself', !/selectable/.test(cards) && /copyCleared\(text, clipSec \* 1000\)/.test(cards) && /useAutoHide/.test(cards));
  ck('the list is the Wallet stack in every look, with the footer note', /<WalletStack/.test(cards) && !/minHeight: 72/.test(cards) && /Locked when you leave the app\. Numbers never show in this list\./.test(cards));
  ck('no hardcoded colours in the new code', !/#[0-9A-Fa-f]{3,8}\b/.test(page) && !/rgba?\(/.test(page));
  const has = (k) => NEW_ROWS.some((r) => r[0] === k && r[1] && r[2]);
  ck('the new words have Telugu and Hindi', has('Shown values hide after {h} seconds. Copied text is cleared after {n} seconds.') && has('🔒 Locked when you leave the app. Numbers never show in this list.'));
  const note = RELEASES.find((r) => r.id === '2027-05-04-card-view');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every(has));
}
