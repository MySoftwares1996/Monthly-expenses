import fs from 'node:fs';
import {
  timesFor, unlockSequenceMs, rowDelay, shakeSteps, countdownShare, secondsLeft, drawOffset, lockPhase, copyState,
  CHECK_DRAW_MS, ROW_STAGGER_MS, SHAKE_X, FLIP_HALF_MS, TOAST_HOLD_MS, ROW_ANIMATED,
} from '../../src/cardsMotionCore.js';
import { motionPlan } from '../../src/iosMotionCore.js';
import { NEW_ROWS } from '../../src/i18nNew.js';
import { RELEASES } from '../../src/releaseNotes.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

export async function run({ ck, section }) {
  section('Cards live motion: the numbers');
  const full = timesFor(motionPlan({ reduce: false, smooth: false, focused: true }));
  const soft = timesFor(motionPlan({ reduce: false, smooth: true, focused: true }));
  const none = timesFor(motionPlan({ reduce: true, smooth: false, focused: true }));
  const away = timesFor(motionPlan({ reduce: false, smooth: false, focused: false }));
  ck('the tick draws in about half a second, the rows 0.2 s apart', full.drawMs === CHECK_DRAW_MS && CHECK_DRAW_MS === 500 && full.stagger === ROW_STAGGER_MS && ROW_STAGGER_MS === 200);
  ck('Smooth and soft mode halves the times and keeps the motion', soft.animate && soft.drawMs === 250 && soft.stagger === 100);
  ck('reduce motion and a screen that is not in front: every time is 0 and nothing moves', [none, away].every((x) => !x.animate && x.drawMs === 0 && x.stagger === 0 && x.slideMs === 0 && x.flipHalfMs === 0 && x.pulseMs === 0));
  ck('the unlock celebration is longer than the tick alone, and 0 with no motion', unlockSequenceMs(full) > full.drawMs && unlockSequenceMs(none) === 0 && unlockSequenceMs(null) === 0);
  ck('row delays: 0, 0.2, 0.4 ... for the first six, then the row just appears', rowDelay(0, full) === 0 && rowDelay(1, full) === 200 && rowDelay(5, full) === 1000 && rowDelay(ROW_ANIMATED, full) === -1 && rowDelay(0, none) === -1);
  ck('the shake is gentle (at most 10 points), ends where it began, and is empty with no motion', SHAKE_X.every((x) => Math.abs(x) <= 10) && SHAKE_X[SHAKE_X.length - 1] === 0 && shakeSteps(full).length === SHAKE_X.length && shakeSteps(none).length === 0);
  ck('the flip has two halves of 130 ms', FLIP_HALF_MS === 130 && full.flipHalfMs === 130);
  ck('the copy ring counts the clear delay down from full to empty', countdownShare(0, 15000) === 1 && countdownShare(7500, 15000) === 0.5 && countdownShare(15000, 15000) === 0 && countdownShare(99999, 15000) === 0 && countdownShare(10, 0) === 0);
  ck('seconds left rounds up and never goes below 0', secondsLeft(0, 15000) === 15 && secondsLeft(14001, 15000) === 1 && secondsLeft(20000, 15000) === 0);
  ck('the tick offset goes from the whole path to 0', drawOffset(0, 70) === 70 && drawOffset(1, 70) === 0 && drawOffset(0.5, 70) === 35 && drawOffset(2, 70) === 0);
  ck('the lock page phase follows celebrating, checking, relocked', lockPhase({ celebrating: true, checking: true }) === 'success' && lockPhase({ checking: true }) === 'checking' && lockPhase({ relocked: true }) === 'relocked' && lockPhase() === 'locked');
  ck('copyState needs a key', copyState(null) === null && copyState({ key: 'a:num', what: 'Card number' }).what === 'Card number');
  ck('the toast stays 2.5 seconds', TOAST_HOLD_MS === 2500);

  section('Cards live motion: the screens');
  const cards = read('src/screens/Cards.js');
  const motion = read('src/CardsMotion.js');
  const lockIos = read('src/screens/passwords/LockIos.js');
  ck('every piece asks the reduce-motion plan first (useMotionPlan + timesFor)', /useMotionPlan\(\)/.test(motion) && /timesFor\(/.test(motion));
  ck('the lock circle pulses while locked, draws a tick on success and shakes after a wrong try', /LockCircle/.test(motion) && /pulse/i.test(motion) && /AnimatedPath/.test(motion) && /shakeSteps\(/.test(motion));
  ck('the card number and CVV flip when shown (rotateX), the copy button counts down, the toast slides up', /rotateX/.test(motion) && /FlipText/.test(motion) && /CopyBtn/.test(motion) && /countdownShare|strokeDashoffset/.test(motion) && /CopyToast/.test(motion));
  ck('cards come in on unlock and go out on delete (the Wallet stack does it in every look)', /SlideRow/.test(motion) && /outMs/.test(motion) && /leavingId=\{leaving\}/.test(cards) && /firstPlay=\{rowsPlay\.current\}/.test(cards) && /leaving/.test(cards));
  ck('Cards uses them: the lock circle, the flip, the copy ring, the toast', ['LockCircle', 'FlipText', 'CopyBtn', 'CopyToast'].every((n) => new RegExp(`<${n}\\b`).test(cards)));
  ck('Cards shows the Unlocked celebration before the list, "Locked again" after an auto-lock, and a shake after a wrong try', /celebrat/i.test(cards) && /Locked again/.test(cards) && /countsAsFail/.test(cards) && /shakeKey/.test(cards));
  ck('the Password Manager lock page shares the circle', /LockCircle/.test(lockIos));
  ck('no colour literals and no new native module', !/#[0-9A-Fa-f]{3,8}\b|rgba?\(/.test(motion) && !/expo-haptics/.test(motion));
  const has = (k) => NEW_ROWS.some((r) => r[0] === k && r[1] && r[2]);
  ck('the new words have Telugu and Hindi', ['Unlocked', 'Locked again', '✓ {what} copied. Cleared in {n} seconds.'].every(has));
  const note = RELEASES.find((r) => r.id === '2027-05-06-cards-live');
  ck('a release note says so, translated', !!note && [note.title, ...note.items].every(has));
}
