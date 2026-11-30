import fs from 'node:fs';
import {
  WALLET, expandedIndex, walletTops, walletHeight, nextTap, walletKinds, walletFilter, faceGradient, faceLines, faceSpeech, walletTimes,
  flyDelay, sheenAfter, sheenDelay, expandDelay, breathOffset, breathKeyframes, tiltAt, tiltRange,
} from '../../src/cardsWalletCore.js';
import { timesFor } from '../../src/cardsMotionCore.js';
import { motionPlan } from '../../src/iosMotionCore.js';
import { GROUP_CARDS_ROWS } from '../../src/i18nGroupCards.js';
import { RELEASES } from '../../src/releaseNotes.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  const timesOf = (opts) => walletTimes(timesFor(motionPlan({ reduce: false, smooth: false, focused: true, ...opts })));
  const full = timesOf({});
  const soft = timesOf({ smooth: true });
  const none = timesOf({ reduce: true });
  const away = timesOf({ focused: false });

  section('Cards Wallet stack: the layout');
  const cards = [
    { id: 'a', bank: 'HDFC Bank UPI', type: 'credit', network: 'RuPay', number: '6521 3333 4444 7771' },
    { id: 'b', bank: 'Axis Bank NEO', type: 'credit', network: 'Mastercard', number: '5555 4444 3333 9356' },
    { id: 'c', bank: 'HDFC Bank', type: 'debit', network: 'Mastercard', number: '5100 2222 3333 7448' },
    { id: 'd', bank: 'RBL Bank', type: 'credit', network: 'Mastercard', number: '5100 2222 3333 9743' },
  ];
  ck('a face is 226 high (the shape of a real card) and only its top 54 shows when another lies over it', WALLET.faceH === 226 && WALLET.peek === 54 && walletTops(4).join() === '0,54,108,162');
  ck('collapsed height is the last top plus a whole face; no cards, no height', walletHeight(4) === 162 + 226 && walletHeight(1) === 226 && walletHeight(0) === 0 && walletTops(0).length === 0);
  const e1 = walletTops(4, 1);
  ck('a face opened: those above it squeeze to 40, it shows whole with room under it, the ones below start after that', e1.join() === `0,40,${40 + 226 + 56},${40 + 226 + 56 + 54}`);
  ck('the first face opened leaves nothing above it to squeeze', walletTops(3, 0).join() === `0,${226 + 56},${226 + 56 + 54}`);
  ck('the last face opened: the actions sit under it and the stack is that much taller', walletHeight(4, 3) === walletTops(4, 3)[3] + 226 + 56);
  ck('an index that is not in the list changes nothing', walletTops(3, 9).join() === walletTops(3).join() && walletTops(3, -1).join() === walletTops(3).join() && walletHeight(3, 7) === walletHeight(3));
  ck('the faces never go back up: tops are strictly increasing in every state', [-1, 0, 1, 2, 3].every((e) => walletTops(4, e).every((v, i, a) => i === 0 || v > a[i - 1])));
  ck('expandedIndex finds the open card, -1 when none or gone', expandedIndex(cards, 'c') === 2 && expandedIndex(cards, null) === -1 && expandedIndex(cards, 'zzz') === -1);
  ck('first tap opens a face, a second tap on it opens the card page, another face opens that one instead', nextTap(null, 'a').open === false && nextTap('a', 'a').open === true && nextTap('a', 'b').open === false && nextTap('a', 'b').expanded === 'b');

  section('Cards Wallet stack: the chips and the face');
  const kinds = walletKinds(cards);
  ck('chip counts: all, credit, debit (everything that is not credit counts as debit)', kinds.all === 4 && kinds.credit === 3 && kinds.debit === 1 && walletKinds([]).all === 0 && walletKinds(null).credit === 0);
  ck('the filter keeps the order and the right cards', walletFilter(cards, 'credit').map((c) => c.id).join() === 'a,b,d' && walletFilter(cards, 'debit').map((c) => c.id).join() === 'c' && walletFilter(cards, 'all').length === 4 && walletFilter(cards, 'x').length === 4);
  const [g1, g2] = faceGradient('#336699', '#101020');
  ck('a face gradient: the card colour, then a deeper one made from the dark ink', g1 === '#336699' && /^#[0-9A-F]{6}$/.test(g2) && g2 !== g1 && parseInt(g2.slice(1, 3), 16) < parseInt('33', 16));
  const lines = faceLines(cards[0], (s) => s);
  ck('the face says the bank, "Credit · RuPay" and only the last four digits', lines.title === 'HDFC Bank UPI' && lines.sub === 'Credit · RuPay' && lines.last4 === '7771' && lines.networkText === 'RUPAY');
  ck('a face without a network says only the type', faceLines({ bank: 'X', type: 'debit', number: '1234' }, (s) => s).sub === 'Debit');
  ck('the spoken name: bank, type, ending, last four', faceSpeech(cards[0], (s) => s) === 'HDFC Bank UPI, Credit, ending 7771');
  ck('nothing but the last four digits is in what a face says', !JSON.stringify(lines).includes('6521') && !faceSpeech(cards[0], (s) => s).includes('3333'));

  section('Cards Wallet stack: the live motion numbers');
  ck('after an unlock the first eight faces fall in 90 ms apart, bottom of the stack first, the rest are simply there', flyDelay(0, full) === 0 && flyDelay(1, full) === 90 && flyDelay(7, full) === 630 && flyDelay(8, full) === -1 && flyDelay(-1, full) === -1);
  ck('the sheen starts as each face lands (70% of the fall) and is -1 with no fall', sheenAfter(0, full) === Math.round(full.flyMs * 0.7) && sheenAfter(90, full) === 90 + Math.round(full.flyMs * 0.7) && sheenAfter(-1, full) === -1 && sheenDelay(2, full) === 180 + Math.round(full.flyMs * 0.7));
  ck('the fall is about half a second, the sheen 600 ms', full.flyMs === 520 && full.sheenMs === 600 && full.sheenStagger === 90);
  ck('the faces nearest the tapped one move first, 30 ms apart, never more than 150 ms; nothing open, no wait', expandDelay(2, 2, full) === 0 && expandDelay(1, 2, full) === 30 && expandDelay(4, 2, full) === 60 && expandDelay(30, 2, full) === 150 && expandDelay(1, -1, full) === 0);
  ck('Smooth and soft mode halves the times and drops the spring-only motion (breath and tilt)', soft.animate && !soft.spring && soft.flyMs === 260 && soft.breathPx === 0 && soft.tiltDeg === 0 && soft.breathMs === 0);
  ck('reduce motion and a screen that is behind: every time is 0, no fall, no sheen, no breath, no tilt', [none, away].every((x) => !x.animate && x.flyMs === 0 && x.sheenMs === 0 && x.breathPx === 0 && x.tiltDeg === 0 && flyDelay(0, x) === -1 && sheenAfter(0, x) === -1 && expandDelay(0, 1, x) === 0));
  ck('the breath is tiny (2 points), slow (3.6 s a loop) and each face is a little behind the one before', full.breathPx === 2 && full.breathMs === 3600 && Math.abs(breathOffset(0, 0, full)) < 1e-9 && breathOffset(1, 0, full) !== breathOffset(0, 0, full));
  const all = []; for (let t = 0; t <= 3600; t += 100) for (let i = 0; i < 5; i += 1) all.push(Math.abs(breathOffset(i, t, full)));
  ck('the breath never goes past 2 points either way', Math.max(...all) <= 2.0001 && Math.max(...all) > 1.9);
  ck('with no breath the offset is 0', breathOffset(3, 1234, none) === 0 && breathOffset(3, 1234, soft) === 0);
  const kf = breathKeyframes(2, full);
  ck('the breath keyframes cover one loop, start and end at the same place (a seamless loop), and rise in order', kf.inputRange[0] === 0 && kf.inputRange[kf.inputRange.length - 1] === 1 && kf.outputRange[0] === kf.outputRange[kf.outputRange.length - 1] && kf.inputRange.every((v, i, a) => i === 0 || v > a[i - 1]) && kf.inputRange.length === kf.outputRange.length);
  ck('the tilt is +3 degrees at the bottom edge of the screen, 0 in the middle, -3 at the top, never more', tiltAt(1000, 0, 800, 3) === 3 && tiltAt(400, 0, 800, 3) === 0 && tiltAt(-50, 0, 800, 3) === -3 && Math.abs(tiltAt(99999, 0, 800, 3)) === 3);
  const r = tiltRange(500, 800, 3);
  ck('the scroll interpolation matches it: scroll offset 500 - 800 gives +3, offset 500 gives -3, and it is rising', r.inputRange[0] === -300 && r.inputRange[1] === 500 && r.outputRange[0] === 3 && r.outputRange[1] === -3 && r.inputRange[0] < r.inputRange[1]);

  section('Cards Wallet stack: the screen');
  const cs = read('src/screens/Cards.js');
  const ws = read('src/CardsWallet.js');
  const core = read('src/cardsWalletCore.js');
  ck('every look draws the stack (no look check around it) and the old row list is gone', /\{stackList\.length > 0 && \(\s*<WalletStack/.test(cs) && !/t\.ios && stackList/.test(cs) && !/\{!t\.ios && list\.length > 0/.test(cs) && !/SlideRow/.test(cs) && !/minHeight: 72/.test(cs));
  ck('the chips and the Which card to use row are drawn in every look too', /\{cards\.length > 0 && \(\s*<>\s*<ChipRow/.test(cs) && !/t\.ios && cards\.length > 0/.test(cs));
  ck('the chips All / Credit / Debit with counts, and Which card to use above the stack', /\[\['all', 'All'\], \['credit', 'Credit'\], \['debit', 'Debit'\]\]/.test(cs) && /kinds\[k\]/.test(cs) && cs.indexOf('Which card to use') < cs.indexOf('<WalletStack'));
  ck('search, Add card, Security, export and import, the lock and the auto-lock are all still there', /IosSearchBar/.test(cs) && /＋ Add card/.test(cs) && /title="Security"/.test(cs) && /Export encrypted file/.test(cs) && /useIdleLock/.test(cs) && /lockNow/.test(cs));
  ck('a tap on a face opens it, a second tap the card page, a tap elsewhere puts it back', /nextTap\(expandedId, id\)/.test(cs) && /if \(r\.open\) \{ setDetail\(id\)/.test(cs) && /onCollapse=\{onWalletCollapse\}/.test(cs) && /<Pressable accessible=\{false\} accessibilityRole="none" onPress=\{onCollapse\}/.test(ws));
  ck('opening and closing a face glides the rest (springExpand) and a shown number is hidden again', /springExpand\(\);\s*setExpandedId\(id\)/.test(cs) && /setExpandedId\(null\); setShown\(\{\}\)/.test(cs));
  ck('the open face goes back when the search or the filter no longer shows it, and when the screen locks', /walletFilter\(filterCards\(cards, query\), kind\)\.some/.test(cs) && /setShown\(\{\}\); setExpandedId\(null\); setDetail\(null\)/.test(cs));
  ck('the stack gets the page scroll (tilt) and tells the breath when scrolling starts and stops', /onScrollY=\{\(y\) => scrollY\.setValue\(y\)\}/.test(cs) && /onScrollBegin=/.test(cs) && /onScrollEnd=/.test(cs) && /scrolling=\{scrolling\}/.test(cs));
  const ui = read('src/ui.js');
  ck('Screen passes the scroll offset and the drag start and end through', /onScrollY, onScrollBegin, onScrollEnd/.test(ui) && /onScrollBeginDrag=\{scroll \? onScrollBegin/.test(ui) && /onMomentumScrollEnd=\{scroll \? onScrollEnd/.test(ui));
  ck('every face is a button with a spoken name and an expanded state; its hint says what a tap does', /accessibilityLabel=\{faceSpeech\(card, tr\)\}/.test(ws) && /accessibilityState=\{\{ expanded: !!expanded \}\}/.test(ws) && /accessibilityHint=/.test(ws));
  ck('a face shows only the last four digits; the whole number only when the open face is shown', /revealNum \? groupNumber\(card\.number\) : expanded \? \(maskNumber\(card\.number\)/.test(ws) && /revealNum=\{i === e && !!revealNum\}/.test(ws));
  ck('the number flips on Show (the existing flip), and the copy symbol on the card turns into a tick when copied', /FlipText/.test(ws) && /done=\{copiedKey === `\$\{card\.id\}:num`\}/.test(ws) && /CARD_FACE\.tick/.test(ws));
  ck('Show / Hide and Open are the kit chips', /<Chip label=\{revealNum \? 'Hide' : 'Show'\}/.test(ws) && /<Chip label="Open" tone="blue"/.test(ws));
  ck('the copy still clears itself and the number is copied only through the screen\'s own copy', /copy\(c\.number, 'Card number', `\$\{c\.id\}:num`\)/.test(cs) && /copyCleared\(text, clipSec \* 1000\)/.test(cs));
  ck('nothing is written to disk or storage by the stack', !/AsyncStorage|SecureStore|writeFile|FileSystem/.test(ws) && !/console\./.test(ws));

  section('Cards Wallet stack: motion rules');
  ck('the fall is a spring with a small overshoot (native driver), in Smooth mode a plain timing', /Animated\.spring\(fly, \{ toValue: 1, delay: enter, speed: 10, bounciness: 7, useNativeDriver: true \}\)/.test(ws) && /Animated\.timing\(fly,/.test(ws));
  ck('the fall starts from below, turned -4 degrees and at 92%, and every pop stays under 1.06', /WALLET\.fromBelow/.test(ws) && /\$\{WALLET\.fromAngle\}deg/.test(ws) && WALLET.fromBelow === 640 && WALLET.fromAngle === -4 && WALLET.fromScale === 0.92 && !/scale[^\n]{0,60}1\.[1-9]/.test(ws));
  ck('the sheen is one diagonal translucent band crossing once per face, only when motion is on', /sheenX/.test(ws) && /rotate: '20deg'/.test(ws) && /wt\.animate && wt\.sheenMs > 0/.test(ws) && /sheen, \{ toValue: 1, delay: sheenAt, duration: wt\.sheenMs/.test(ws));
  ck('the breath is a native loop with an amplitude value that fades to 0 while a face is open, while scrolling, when the app is in the background', /run = !!wt\.breathPx && e < 0 && !scrolling && appActive && cards\.length > 0/.test(ws) && /Animated\.loop\(/.test(ws) && /Animated\.multiply\(breath\.interpolate\(breathKeyframes\(index, wt\)\), amp\)/.test(ws) && /AppState\.addEventListener\('change'/.test(ws));
  ck('the screen being behind stops the motion through the shared plan (focused)', /useCardsTimes\(\)/.test(ws) && /focused: false/.test(read('tests/suites/cards-live.mjs')) && away.animate === false);
  ck('a face dips under the finger (0.97) with the shared press scale', /usePressScale\(0\.97\)/.test(ws) && /onPressIn=\{press\.onPressIn\}/.test(ws));
  ck('faces spring to their new places with the nearest first (delay), or glide with a timing in Smooth mode', /Animated\.spring\(pos, \{ toValue: top, delay: delayRef\.current/.test(ws) && /Animated\.timing\(pos, \{ toValue: top, delay: delayRef\.current/.test(ws) && /moveDelay=\{expandDelay\(i, e, wt\)\}/.test(ws));
  ck('the faces under the open one ease down in turn, the chips fade and slide up under it, and they reverse when it closes', /ActionChips/.test(ws) && /outputRange: \[-10, 0\]/.test(ws) && /toValue: visible \? 1 : 0/.test(ws) && /setMounted\(false\)/.test(ws));
  ck('a face the filter took out fades and shrinks where it was, a new one falls in', /ghosts/.test(ws) && /ghost:\$\{g\.card\.id\}/.test(ws) && /fresh\.current\.set\(c\.id, flyDelay\(k, wt\)\)/.test(ws));
  ck('a deleted card fades out (the delete runs when it has gone, as before)', /leaving=\{leavingId === c\.id\}/.test(ws) && /onGone=\{onGone\}/.test(ws) && /onWalletGone = useCallback\(\(id\) => finishDelete\(id\), \[\]\)/.test(cs));
  ck('the tilt sits on its own inner view and is driven by the scroll offset; the native values are on the outer one', /perspective: 700/.test(ws) && /scrollY\.interpolate/.test(ws) && /tiltRange\(centre, viewH, wt\.tiltDeg\)/.test(ws) && /useNativeDriver: true/.test(ws));
  ck('faces are memoised and every animation starts on mount or on a real change, never on a plain re-render', /React\.memo\(function Face/.test(ws) && /\}, \[top\]\)/.test(ws) && /\}, \[\]\); \/\/ eslint-disable-line react-hooks\/exhaustive-deps/.test(ws));
  ck('reduce motion: every face is placed at once and the end values are set', /if \(ghost \|\| !wt\.animate\) \{ pos\.setValue\(top\)/.test(ws) && /if \(enter < 0 \|\| !wt\.animate\) \{ fly\.setValue\(1\); sheen\.setValue\(1\)/.test(ws));
  ck('no hardcoded colour in the stack, the core or the screen additions', !/#[0-9A-Fa-f]{3,8}\b/.test(ws) && !/#[0-9A-Fa-f]{3,8}\b/.test(core.replace(/\/\*[\s\S]*?\*\//g, '')));

  section('Cards Wallet stack: words and note');
  const has = (k) => GROUP_CARDS_ROWS.some((x) => x[0] === k && x[1] && x[2]);
  ck('the new words have Telugu and Hindi, none repeated', ['Opens the card', 'Shows this card', 'Open card', 'Card network', 'No match.'].every(has) && new Set(GROUP_CARDS_ROWS.map((x) => x[0])).size === GROUP_CARDS_ROWS.length);
  const note = RELEASES.find((x) => x.id === '2027-05-15-cards-wallet');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every(has) && /Wallet/.test(note.title));
  ck('the words are wired in next to the other group rows', /GROUP_CARDS_ROWS/.test(read('src/i18n.js')));

  section('Cards: copy on the card, bill dates, which card to use');
  const wsrc = read('src/CardsWallet.js'); const cardsSrc = read('src/screens/Cards.js'); const daySrc = read('src/CardDayPick.js');
  ck('the open face has a copy symbol after the number and after the CVV (CVV only on a card that has one); the Copy chip is gone', /<CopySquare label=\{tr\('Copy card number'\)\}/.test(wsrc) && /<CopySquare small label=\{tr\('Copy CVV'\)\}/.test(wsrc) && /!!card\.cvv/.test(wsrc) && !/label=\{copied && copied\.key/.test(wsrc));
  ck('the CVV stays dots until Show', /revealNum \? card\.cvv : '•'\.repeat/.test(wsrc));
  ck('a credit card with its bill days shows the next statement and next due date under it; room is made in the stack', /Next statement/.test(wsrc) && /Next due date/.test(wsrc) && WALLET.datesH > 0 && walletTops(3, 0, WALLET.datesH).join() === `0,${226 + 56 + WALLET.datesH},${226 + 56 + WALLET.datesH + 54}` && walletHeight(3, 2, 10) === walletTops(3, 2, 10)[2] + 226 + 56 + 10);
  ck('a credit card without the days gets a Set bill days chip', /label="Set bill days"/.test(wsrc));
  ck('the day chooser is small chips (1 to 31 and Not set)', /<ChipRow wrap>/.test(daySrc) && /DAYS\.map\(\(n\) => <Chip/.test(daySrc) && !/aspectRatio/.test(daySrc));
  ck('the list marks the card with the most days "Use today" and every credit card shows its days; a tip row opens it', /rankCards\(cards, new Date\(\)\)/.test(cardsSrc) && /Use today · \{n\} days/.test(cardsSrc) && /Use \{card\} today/.test(cardsSrc) && /pill=\{pills \? pills\[c\.id\] : null\}/.test(wsrc));
  ck('a day chosen on the open face is saved on that card', /setDayPick\(\{ scope: 'card', key, id: c\.id \}\)/.test(cardsSrc) && /pick\.id \|\| detail/.test(cardsSrc));

  section('Cards: the stack at the top, the card to use open by default');
  const cs2 = read('src/screens/Cards.js');
  const posStack = cs2.indexOf('<WalletStack'); const posSearch = cs2.indexOf('<IosSearchBar value={query}'); const posWhich = cs2.indexOf('title="Which card to use"');
  ck('the stack comes first on the screen; search, the chips and Which card to use come below it', posStack > 0 && posStack < posSearch && posSearch < posWhich);
  ck('after the faces fall in, the card to use today (else the first card) opens by itself, once per unlock, and never over a page or form that is open', /autoOpened/.test(cs2) && /plan\.ranked\.length > 1 \? shownFaces\.find/.test(cs2) && /detail \|\| form/.test(cs2) && /setExpandedId\(\(cur\) => cur \|\| target\.id\)/.test(cs2));
}
