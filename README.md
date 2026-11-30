# My Personal Tracker — Expo project

React Native / Expo app: Daily Expenses, Tasks & Reminders, Step Count, Investments,
EPFO Passbook, Health Records and Calculator, plus Settings. (Tasks and EPFO Passbook were
removed in v2.4, then both came back, rebuilt, in v2.5 and v2.6; Hydration remains removed.)
Built to produce an installable **Android APK through EAS Build on expo.dev**.

> **Bank SMS:** the downloaded app (APK) can read bank and card messages on the phone (Expenses > Settings > Add expenses from
> bank SMS, off until allowed); the Google Play build has no SMS permission (`app.config.js` PLAY_LEAVES_OUT) and keeps
> **Paste a message**. RECEIVE_SMS is blocked in every build. Reader: `SmsFilter.kt`, the inbox observer in `TrackerService.kt`,
> `getRecentSms` / `drainSmsQueue` in `NativeToolsModule.kt`, and `src/smsCapture.js` on the JS side.

---

## 1. Requirements

- Node.js **22.13 or newer** (Expo SDK 58 requirement) — `node -v`
- A free account on https://expo.dev
- No Android Studio needed: EAS compiles on Expo's servers.

## 2. Set up

```bash
npm install
npx expo install --fix      # pins every native module to the exact SDK 58 version
npm i -g eas-cli
eas login
eas init                    # creates the project on expo.dev and writes extra.eas.projectId
```

`eas init` is what links this folder to your expo.dev account — run it before your first build.

## 3. Build the APK

```bash
eas build -p android --profile preview
```

That uses the `preview` profile in `eas.json`, which sets `"buildType": "apk"` and internal
distribution. When the build finishes (usually 10–20 minutes) the terminal prints a download
link, and the same build appears under your project on expo.dev. Open that link on the phone,
download, and allow "install from unknown sources".

Other profiles:

| Command | Output | Use for |
|---|---|---|
| `eas build -p android --profile preview` | APK | side-loading on your own phone |
| `eas build -p android --profile production-apk` | APK, signed release, auto version bump | sharing a stable build |
| `eas build -p android --profile production` | AAB | Play Store upload only |

Signing: the first build asks whether to generate an Android keystore. Say yes — EAS stores it
and reuses it, so later builds upgrade cleanly over the installed app. Back it up with
`eas credentials`.

Building on your own machine instead of Expo's servers (needs Android SDK + JDK 17):

```bash
eas build -p android --profile preview --local
```

## 4. Day-to-day development

```bash
npx expo run:android                         # builds and installs a debug APK on the phone or emulator
npx expo start                               # then reload JS changes instantly
```

Expo Go will not run this project — geofencing, notifications, and the WebView need the
app's own native build (`npx expo run:android`).

## 5. Google Apps Script backend (optional but recommended)

`apps-script/Code.gs` is the backend for Work Tracker sync, whole-app backup, and Gmail fetch.

1. Open a new Google Sheet → Extensions → Apps Script.
2. Paste in `apps-script/Code.gs`, save.
3. Deploy → New deployment → Web app. Execute as **Me**, access **Anyone**.
4. Copy the `/exec` URL.
5. In the app: Work Tracker → Config → paste the URL and a profile name.
   Settings → Google Sheets backup → same URL for the other seven tools.

Gmail fetch asks for Gmail authorisation the first time you run it.

## 6. Where things live

```
App.js                  navigation + providers
src/store.js            AsyncStorage database, schema for all tools
src/theme.js            Pearl, Glassmorphism, Neumorphism, Claymorphism, 3D Hero + 4 text sizes
src/ui.js               shared components (Card, Btn, Field, Chips, Sheet)
src/charts.js           pie / donut, line chart, progress bar (react-native-svg)
src/notify.js           notification channels, scheduling, snooze
src/bytes.js            shared byte-level helpers (base64 <-> bytes, UTF-8/Latin-1 decode)
src/pdfText.js          on-device PDF text extraction (no OCR, no server) - pako + a small PDF parser
src/epfoParser.js       EPFO passbook text -> strict JSON
src/xlsxRead.js         on-device .xlsx reader (a hand-rolled ZIP + spreadsheet-XML reader)
src/investmentImport.js Mutual Fund / Stock Order History .xlsx -> investment ledger rows
src/taskRecur.js        recurring-task next-due-date logic (minutes/hourly/daily/monthly/yearly)
src/alarm.js            in-app looping tone + vibration while a task alarm rings
src/taskActions.js      arm/cancel a task's OS alarm chain; recurrence on completion
src/TaskAlarmOverlay.js global "task is due" alarm, mounted once so it rings on any screen
src/geofence.js         location permission, Google Maps links and Android geofence watching (the Habit Tracker's place alerts)
src/stepAlgo.js         accelerometer step detection (gravity strip, band-pass,
                        adaptive threshold, 250 ms gate, 10-step rhythm buffer)
src/sms.js              parser for a bank message (pasted, or read by src/smsCapture.js in the downloaded app)
src/backup.js           the single whole-app backup (health record files embedded), merge or replace
src/healthRecordsCore.js  pack / unpack / merge Health Records for the backup
src/attachments.js      camera, gallery and file uploads for Health Records
src/imageEditorHtml.js  auto-crop + filters photo editor (runs in a WebView)
src/expenseCsv.js       Daily Expenses <-> CSV
src/sheets.js           Apps Script client (backup, Gmail, AI advice)
src/nlp.js              "call bank tomorrow 4pm" -> title + due date
src/csv.js              CSV export and import
src/screens/*.js        one file per tool
apps-script/Code.gs     the Google Apps Script backend
```

See `CHANGELOG.md` for what v2 added.

## 7. Things that need your input

- **Work Tracker** — now native, not a WebView. Point it at your Apps Script deployment in its
  Config tab. It is excluded from the JSON file backup because it round-trips through that sheet.
- **Bank messages** — paste them: Expenses › Settings › **Paste a message** reads the amount, payee and date from a
  bank or UPI message you copy. The downloaded app can read bank SMS when switched on; the Play build never does unless it was made with the explicit SMS opt-in (workflow input with_sms = yes, after Google approves the declaration).
- **Custom ringtones** — drop the sound file in `assets/` and register a notification channel
  for it in `src/notify.js`; Android plays whatever the channel is set to.

## 8. Icons

`assets/` contains placeholder artwork so the build succeeds. Replace `icon.png` (1024×1024),
`adaptive-icon.png` (1024×1024, transparent), `splash.png` and `notification-icon.png`
(white-on-transparent) with your own before sharing the app.

---

## 8. What changed in v1.1

**Fixed**
- Background SMS rows were written straight to the database and were then
  overwritten by the in-memory copy on the next UI edit. They now go to a
  pending queue that the Expenses screen drains on focus.
- Backup "merge" replaced nested history (steps, hydration
  log, investment txns, EPFO snapshots). It now merges per day and per id,
  existing data always winning.
- Transaction amounts were taken from the first rupee figure in an SMS, which
  is often the available balance. Balance phrases are now excluded.
- `cr` / `dr` were treated as debit/credit hints; they appear in almost every
  balance line, so credits were filed as spends. Removed.
- Transaction timestamps came from parse time, not from the message.
- Duplicate detection matched on amount alone over six hours, collapsing two
  genuine payments of the same value. Now amount + direction + payee/card
  within fifteen minutes.
- A ringing task alarm queued sixty notifications; now five, two minutes apart,
  with looping audio in the foreground.
- `persist()` ran inside a `setState` updater, so React could write twice.
- The step detector credited ten peaks spread over 25 seconds as a walk.
- Dashboard recomputed its summary on every unrelated store write.

**Added**
- `getAdvice` handler in `apps-script/Code.gs`. The AI Advisor previously
  called an action the backend did not implement and always errored. The model
  key lives in Script Properties, never in the app.
- `SHARED_TOKEN` check on every backend request. The web app is public, so
  without it anyone with the URL could read your expenses and Gmail.
  Set it in Script Properties and in Settings > Sync security.
- Ringtones: five bundled tones plus system default and silent, auditionable
  before choosing. Per task, for hydration, and as defaults in Settings.
- Hydration alert settings: interval mode or fixed times you enter yourself,
  ringtone, vibration, and how hard it nags when ignored.
- Investment transaction date is now a date picker, capped at today.
- SMS background polling is opt-in under Settings > SMS capture.

### Ringtones

`assets/sounds/*.wav` are copied into `android/app/src/main/res/raw` at
prebuild by the `sounds` array in the `expo-notifications` plugin config.
Android fixes a channel's sound at creation, so `src/ringtones.js` creates one
channel per (group, ringtone) pair on demand. To add a tone: drop a `.wav` in
`assets/sounds` (lowercase, digits and underscore only), add it to `RINGTONES`
in `src/ringtones.js` and to the `sounds` array in `app.json`, then rebuild.

### SMS capture

`src/sms.js` parses and de-duplicates; the only missing piece is a native
reader. Implement `NativeModules.SmsReader.getRecent(seconds)` returning
`[{ body, sender, receivedAt }]` and everything downstream already works.
Until then the toggle in Settings stays off.

---

## 9. What changed in v1.3

**Native module (`modules/native-tools`)**
A local Expo module, auto-linked from the `modules` directory. It exists because
two things Expo does not expose were needed:

- `getRecentSms(seconds)` reads the SMS inbox, so bank messages can become
  expense rows. Previously this was a stub returning an empty array, which is
  why auto-record never did anything.
- `getStepCounter()` reads Android's `TYPE_STEP_COUNTER`. That counter is
  maintained by the sensor hub and keeps running whether or not the app is
  alive, so steps taken with the app closed are no longer lost. JS stores a
  baseline and banks the difference; a reboot (counter resets to zero) is
  detected via the boot timestamp and never counted as a huge delta.

Neither works in Expo Go - both need a development or preview build.

**Expenses**
- Ten transactions shown, with "Show all N" to expand. Collapses again on a new
  search or month.
- Account cards are half-width, two to a row, so bank and cash sit side by side.
- Auto-record now lives on this screen: a toggle, a "Scan messages now" button,
  and the runtime READ_SMS prompt. Parsed rows land in the pending-review list
  directly beneath.

**Steps**
- Reconciles on screen focus and every minute while open, plus a
  background-fetch snapshot every 15 minutes to keep day attribution right
  across midnight.
- Falls back to the accelerometer detector only when no hardware counter exists.

**Investments**
- Asset type, asset name and transaction type are all dropdowns.
- A first-time fund or stock is added through the asset-name dropdown itself
  ("+ Add a new fund or stock").
- Current NAV / share price added; saving it updates `marketData` for that
  asset everywhere.
- Folio number removed.

**Tasks**
- The alarm keeps sounding until Done, Ack or Snooze. A watchdog re-asserts the
  looping tone and vibration every 30s in case the OS takes audio focus.
- Snooze is 15 minutes.

**Throughout**
- Modals open from the top of the screen instead of sliding up from the bottom.
- Button, pill, chip and segmented labels are pinned to one line and scale down
  slightly rather than wrapping a single letter onto a second row.

---

## 10. What changed in v1.4

### Always-on foreground service
`modules/native-tools` now ships `TrackerService`, a foreground service that
holds a permanent listener on `TYPE_STEP_COUNTER` and watches the SMS inbox
through a `ContentObserver` plus a short polling sweep (15s by default).

This is the only reliable way on Android to keep counting and capturing with
the app closed or swiped away. It requires a permanent, silent notification -
that notification is what buys the process its life, so it cannot be hidden.
`onTaskRemoved` restarts the service if the app is swiped away, `START_STICKY`
asks Android to restore it if it is killed, and `BootReceiver` brings it back
after a reboot or an app update.

Turn it on under Settings > Background tracking. For OEMs with aggressive
battery management (Xiaomi, Oppo, Vivo, OnePlus, Samsung), also allow
unrestricted battery use for the app, or the OS will stop the service anyway.

### Notifications at OS level
(The office timer notification this section once described was removed with the Attendance tool.)

### SMS filtering
Loan offers and marketing are rejected in two places: `SmsFilter.kt` before a
message reaches the queue, and `PROMO_HINTS` in `src/sms.js` before a row is
created. OTPs are rejected outright. Tested against pre-approved loan offers,
credit-limit adverts, cashback marketing and EMI adverts, all of which contain
transaction-like wording.

### Investments
Every ledger row opens the editor pre-filled; saving updates in place and there
is a delete option. The ledger pages 50 at a time.

### EPFO
Upload the passbook PDF directly. The phone cannot extract PDF text, so the
file goes to your own Apps Script backend, which converts it through Drive
(with OCR for scans) and deletes both temporary files immediately. Add the
Drive API advanced service to the script once, under Services.

### Expenses
Tapping a category card opens every transaction behind that figure, with the
category total and a tap-through to edit each one.

### Interface
- Sheet content is clipped to its rounded corners, gets keyboard avoidance, a
  wrapping title and bottom padding, so content no longer spills past the edges.
- Welcome screen logo more than doubled.

### Hardcodes removed
- The personal Work Tracker URL is gone from `DEFAULT_DB`; it is set in the app.
- `'2026-09'` month fallback, the 8.5h and 9.5h literals, and the 200000 step
  threshold are now derived or named constants.
- `'MPT_DB_V1'` is imported from the store instead of retyped in `geofence.js`.
- Fixed pastel and green hexes replaced with theme tints, so cards stay readable
  in dark mode.
- `package.json` version was 1.0.0 while `app.json` said 1.3.0; both are 1.4.0.
- `expo-modules-core` is imported directly by the native module's JS entry and
  is now declared as a dependency rather than relied on transitively.

---

## 11. What changed in v1.5

Cleanup and reliability pass; no new screens.

**Hardcoding removed**
- `DEFAULTS` in `src/store.js` is now the single source of truth for every
  fallback (shift times, break, late grace, geofence radius, step goal,
  hydration figures, SMS poll interval, task repeat). `DEFAULT_DB` is built
  from it and every screen reads from it. Previously the same literals were
  repeated across roughly a dozen sites, so changing a default in one place
  left the others silently disagreeing.
- The late-arrival grace period was a bare `+ 15` inside the monthly stats
  loop. It is now `attendance.lateGraceMinutes`, editable under Setup.
- Placeholder text no longer contains the owner's name, employer or a
  real-looking EPFO member id.

**Bug fixed**
- `scanNow` read its "N transactions added" count from inside a React state
  updater. React may run an updater more than once and does not guarantee it
  has run by the next statement, so the reported count could be wrong or zero
  even when rows were saved. The new rows are now computed before the update.
- Dead `scheduleInterval` removed from `src/notify.js`.

**Battery optimisation**
The main reason background tracking stops on OEM Android. The app now detects
whether it is exempt, shows a warning in Settings when it is not, and offers a
one-tap prompt (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`), falling back to
the battery list and then to the app's own settings page. The check refreshes
when you return from the system screen.

**Steps across midnight**
`TrackerService` now credits each step delta to the calendar day it happened
on, because the service is alive at that moment and knows the date. JS prefers
these per-day totals and only falls back to baseline arithmetic when the
service is not running, with the baseline kept in sync so nothing is counted
twice.

**SMS sender allowlist**
Optionally restrict capture to named bank codes. Matching ignores the carrier
prefix, so `HDFCBK` matches `VM-HDFCBK`, `AD-HDFCBK` and `JD-HDFCBK`. Blank
means accept any sender that passes the content filter.

**Still open by choice**
Backup files remain unencrypted JSON. Adding a passphrase needs a vetted crypto
dependency and a key-derivation step; it is worth doing but is a feature, not a
cleanup, so it is deliberately not bundled into this pass.

---

## 12. What changed in v1.6

### Storage split (the important one)
Everything used to live in one JSON blob re-serialised on every write, so
typing a character into an amount field rewrote the entire transaction history.
At roughly 1.2 MB of growth a year, that also ran into Android's 6 MB
AsyncStorage ceiling in about five years.

The five collections that actually grow — transactions, step
hours, water log, work-tracker tasks — now have their own storage keys. Slices
are compared by reference, so an edit that does not touch a collection does not
rewrite it; the remaining "core" of settings and config is a few KB. Existing
installs migrate on first launch: the slices are lifted out of the old blob and
written in the new layout, with nothing lost. `plugins/withAsyncStorageSize.js`
also raises the ceiling to 50 MB, since `android/` is regenerated by prebuild
and cannot be hand-edited.

`src/storeCore.js` holds the pure logic (defaults, merging, persistence) with
no React or JSX. `src/store.js` keeps the provider and re-exports everything,
so every `import { ... } from '../store'` is unchanged.

### Crash guard
`src/ErrorBoundary.js` wraps the app outside the providers. A render crash now
shows the error, offers **export my data** first, then reload, then clearing a
single collection (settings and categories survive), and only then a full wipe.
The destructive options stay locked until an export has been taken. With all
data local, "the app won't open" was previously very close to "the data is
gone".

### Backup encryption
Optional passphrase on export, and the restore flow detects an encrypted file
and prompts. PBKDF2-SHA256 with a random 128-bit salt and 150,000 iterations,
AES-256-CBC with a per-file IV, and an HMAC over the envelope so a wrong
passphrase or a tampered file fails loudly instead of yielding garbage. Not
CryptoJS's default passphrase mode, which derives keys with a single MD5 pass.
There is no recovery if the passphrase is lost.

### autoBackup now does something
The switch was declared and rendered but nothing read it, so it implied you
were backed up when you were not. It now pushes to Apps Script when the app
goes to the background, at most once an hour, after flushing pending writes.

### Checks and tests in the repo
- `npm run check` — parses every file, catches components rendered without an
  import imports pointing at
  names a module does not export, and hardcoded colours.
- `npm test` — 68 assertions over SMS parsing and loan filtering, duplicate
  detection, backup merging, storage migration, step accounting, Maps links and
  encryption. `tests/loader.mjs` swaps native modules for stubs so the logic
  runs under plain node.
- `npm run verify` runs both. Worth running before every build.

### Hardcoding
Final sweep is clean: no personal names, no colours outside the theme, no
inline default literals, no stray storage keys. The error boundary is the one
deliberate exception — it renders outside `ThemeProvider`, because the theme
may be what crashed, so its four colours are named constants at the top of the
file.

---

## 13. What changed in v1.7

### Build failures fixed

Three faults, all in code I added, all in the Android module:

1. **`expo-modules-core` was pinned to `~3.0.0`** — a version I guessed rather
   than looked up. It ships with Expo and must match the SDK exactly; a
   guessed range installs a second conflicting copy, breaks the native build
   and fails `expo-doctor`. The pin is removed; Expo provides it.
2. **`lintOptions { }`** was deprecated in AGP 7 and *removed* in AGP 8, which
   Expo SDK 57 uses. Gradle stops with "Could not find method lintOptions()".
   Replaced with `lint { }`.
3. **`crypto-js` failed dependency validation.** It is pure JavaScript and will
   never appear in the React Native Directory, so it is listed under
   `expo.install.exclude` instead of failing the check on every build.

Carried over from v1.6.1: the missing `useDefaultAndroidSdkVersions()` (without
it `compileSdk` is never set) and relative manifest component names (AGP 8 no
longer resolves a leading dot).

### Native bridge hardened
Every Kotlin function now returns a JSON string rather than a map or list.
Expo's automatic type conversion does not cover every shape and a converter
failure appears as an opaque runtime error on the device; a string always
crosses intact. `src/nativeJson.js` parses on the way back and falls back
rather than throwing, and it is covered by tests.

### `npm run check:native`
Static analysis for the Android side. It cannot prove the Kotlin compiles —
there is no Android SDK or Kotlin compiler in the authoring environment, and
that limitation is the reason these build failures reached you at all. What it
does catch is the class of mistake that actually broke this project:

- Gradle blocks removed by a newer AGP (`lintOptions`, `aaptOptions`)
- a missing `useDefaultAndroidSdkVersions()` or `namespace`
- relative manifest component names, and components that name a class which
  does not exist
- unbalanced braces or parentheses in Kotlin
- Android symbols used without their import
- drift between the functions Kotlin exposes and the ones JavaScript calls
- permissions in the module manifest that are missing from `app.json`

Each of those rules was verified by reintroducing the real fault and confirming
the checker reports it. One rule was wrong when first written — a comment
containing the word `compileSdk` satisfied the check, which is precisely how
the missing SDK call slipped through — so comments are now stripped first.

`npm run verify` runs the JavaScript checks, the native checks and 79 tests.

---

## 14. What changed in v1.8 — the SMS reader

### Root cause: the native module never reached the build
`.gitignore` contained `android/`, meant for the generated folder at the
project root. A pattern without a leading slash matches at any depth, so it
also excluded `modules/native-tools/android/` — the hand-written Kotlin. EAS
Build uploads from git and honours `.gitignore`, so every build since v1.3 was
sent without the SMS reader, the step-counting service, the ongoing
notification and the battery prompt. `NativeTools` resolved to `null` and the
SMS card fell back to "needs a build that includes the SMS reader".

The patterns are now `/android/` and `/ios/`. `npm run check:native` asks git
directly whether every file under `src`, `modules`, `plugins`, `assets` and
`apps-script` would be uploaded, using `--no-index` so it tests the patterns
themselves rather than whatever happens to be tracked locally. Verified against
the old `.gitignore`: it names all six missing files.

**This means the next build is the first time the Kotlin is compiled by
anyone.** The static checks cover the mistakes that have broken this project
before, but they cannot prove it compiles.

### Parser faults found with real bank templates
Tests were written from the actual alert formats of HDFC, SBI, ICICI, Axis and
Kotak before any fix, and failed on seven cases:

- **SBI UPI debits dropped entirely** — SBI writes "debited by 250.0" with no
  Rs, INR or ₹. An amount is now also read from the verb phrase.
- **Credits carrying an OTP safety warning dropped entirely**, salary
  included — any message containing the word "OTP" was rejected. Only
  messages that carry a code ("123456 is your OTP", "OTP is 884213") are now.
- **Five wrong payees.** The parser took the first `to|from` in the message,
  and banks often name the sending account first: HDFC's UPI template came back
  as "HDFC", Kotak as "Kotak", Axis as a phone number, the HDFC card spend as
  "Block". Payees are now direction-aware, checked in order of reliability (UPI
  path, ICICI's "; X credited", VPA, then keywords), and bank names, account
  numbers, phone numbers and amounts are rejected as candidates.

The Kotlin pre-filter had the same OTP rule plus two of its own — it required
"sent to" (HDFC writes "Sent Rs.500 ... To ZOMATO") and a currency marker (SBI
has none). It is now deliberately looser than the JS parser, since a message
wrongly let through is dropped a moment later by tested code, while one wrongly
rejected is lost. The 7-day scan also capped at 100 messages *before*
filtering, so a busy inbox of OTPs pushed real transactions out; it now filters
first and caps at 500.

### The screen
- Turning auto-record on imports the last week immediately. It used to queue
  rows and ask you to leave and reopen the screen, which looked exactly like
  nothing happening.
- Android 13+ puts sideloaded apps under "restricted settings": the SMS dialog
  never appears and the request fails instantly. That is now detected and
  explained step by step, with a button to the app's settings page.
- **Check SMS reader** walks the chain — reader present, permission, bank
  messages found, recorded — and shows where it stops, with counts of why
  messages were skipped and up to three samples.

### Tests
139 passing. The SMS suites cover nine real bank templates, five messages that
must be rejected, the full import chain against a mixed inbox, rescanning
without duplicates, and diagnostics. The Kotlin filter's rules are read straight
out of `SmsFilter.kt` and run against the same messages, so the test cannot
drift from the source; restoring the old rules makes it fail on HDFC, Kotak and
the salary case.

---

## 15. v1.8.1 — first-compile fixes

v1.8 was the first build in which EAS actually received the Kotlin (the
`.gitignore` fix), so it was the first time the module was ever compiled. It
failed. Reading the sources as the compiler would found:

- **`androidx.core.content.ContextCompat`** imported in two files, while the
  module declares no androidx dependency. Whether androidx is on the module's
  classpath depends on what `expo-modules-core` happens to re-export, so this
  can fail with "Unresolved reference: ContextCompat". Replaced with
  `Context.checkSelfPermission()`, part of Android itself since API 23
  (the module's minimum is 24). The module now has no androidx imports.
- **A nullable `Intent` passed to `PendingIntent.getActivity()`** in two
  places. `getLaunchIntentForPackage()` returns `Intent?`; it now falls back to
  `Intent()`.
- **`versionCode` / `versionName` in a library module** — legacy DSL newer
  Android Gradle Plugin versions reject. The `android {}` block is now just the
  namespace.

`check-native` has a rule for each of these three, and all three fire against
the exact v1.8 source that failed.

---

## 16. What changed in v1.9

### One dropdown, one list per option, everywhere
**Root cause of "a new option doesn't show next time":** screens kept their own
copies of the same list. Add Transaction saved categories to `spendCategories`
while everything else read `categories`, so categories created there never
appeared elsewhere, and once that copy existed it stopped seeing categories
added anywhere else. Investment saved a new fund only when the transaction was
saved, so cancelling lost it. Work Tracker, Tasks and Settings each had their
own managers; Main Category was hardcoded as not addable; Tasks had no type
selector at all.

`src/optionSources.js` now defines every editable list, each pointing at
exactly one place in the database, and `OptionPicker` in `src/ui.js` is the
only dropdown. Type a name that does not exist and it offers to create it; it
is saved immediately and appears in every picker using that list. Each option
can be deleted in place, with a count of the records that use it (they keep
their value). Accounts in use cannot be deleted, because their balance would
drop out of every total. Fixed business lists (priority, repeat, investment
transaction type) use the same picker without create or delete.

`normaliseOptions()` repairs existing data on every load and restore: folds the
shadow list back in, moves Salary to income categories when no spend uses it,
and restores any value a record still uses. It is idempotent.

Option managers are gone from Settings. Account kind and opening balance are
edited by tapping the account card on Daily Expenses.

### Daily Expenses
- New **Filter** tab: main category, category, sub-category and tags (match
  any or all), with spent / received / count.
- Auto-imported SMS box realigned.

### Bugs found along the way
- `Field` silently dropped `secureTextEntry`, so the backup passphrase showed
  in plain text.
- Settings could delete an account transactions still used.
- `check.js` now flags components declared inside other components: they are
  a new type on every render and remount. It found four; all fixed.

### Known limit
JavaScript cannot run with the app fully closed, so the status notification
then shows the last figures rather than live ones, and says when the distance
was measured. A live notification with the app closed would have to be drawn
by the native tracker service.

Tests: 259 passing. Kotlin compiled with the real compiler: 19 classes.

---

## 18. What changed in v2.1

### Expenses
- **No default values.** The entry form pre-fills nothing: payment mode,
  account, main category and category start empty, and you are asked for an
  account on save instead of it silently becoming "Cash". The seeded tag list
  (`personal`, `office`) is gone, so a tag exists only once you create it.
  Two hidden fallbacks also went: saving without a category stored "Unknown",
  and the SMS parser pre-filled "Unknown". Uncategorised spends group as
  "Uncategorised". (No version of the form ever pre-selected a tag; the seeded
  list was the only source.)
- **Single-screen entry form.** Dense two-column rows instead of five cards;
  Delete is a 🗑️ icon beside the type selector; Notes removed (an existing note
  on an old entry is kept, just not shown).
- **Independent categories.** One category list for spends and income, and one
  flat sub-category list. Main category, category and sub-category are chosen
  independently; none narrows or resets another. Existing data folds in
  automatically.
- **Daily Expenses in three tabs:** Dashboard (summary, SMS capture, categories,
  accounts, recurring, trends), Filters, and All Transactions (every month,
  searchable by payee, any category level, tag, mode or amount). All
  Transactions used to show only the current month unless you searched, and the
  screen has no month picker. The 🔍 icon, which did nothing, opens it.

### Swipeable tabs, app-wide
Daily Expenses, Hydration, Investment and Work Tracker: swipe left
or right to change tab; tapping still works. Only a clearly horizontal drag is
claimed (`src/swipe.js`, tested), so scrolling is unaffected.

## 20. v2.3 — building without EAS

GitHub Actions can now build the signed APK. Full walkthrough:
`docs/BUILD_WITH_GITHUB.md`. What it needed:

- **`plugins/withReleaseSigning.js`.** Expo's generated `android/app/build.gradle`
  (checked against the real `expo-template-bare-minimum@58.0.26`) signs release
  builds with the *debug* key. Such an APK cannot install over the EAS-signed
  app, and uninstalling deletes all data. The plugin signs release builds with
  your keystore when `ANDROID_KEYSTORE_PATH` is set, changes nothing otherwise
  (so EAS builds are unaffected), and throws rather than fall back silently if
  the template's layout changes.
- **`scripts/ci-version-code.js`.** EAS keeps build numbers on its servers
  (`appVersionSource: remote`); a local build would use 1 and Android refuses a
  lower versionCode over a higher one. CI uses 1000 + run number.
- **`package-lock.json` regenerated.** It was missing `crypto-js`, and `npm ci`
  refuses a lockfile that disagrees with `package.json`.
- **`.gitignore`** now excludes `*.jks`, `*.keystore`, `credentials.json` and
  `credentials/`, so a downloaded signing key cannot be pushed by accident.
- The workflow refuses to upload an APK signed with the debug key, and deletes
  the key from the build machine when it finishes.

---

## 21. What changed in v2.4

### Removed: Tasks, EPFO Passbook, Hydration
The three tools are gone from the Dashboard, navigation, notifications and the
backup. On the first launch after updating, their saved data is dropped from
storage (including the separate water-log key), and any task alarm or water
reminder an older version had already scheduled with Android is cancelled, so
nothing keeps ringing with no screen left to stop it. An old backup file that
still contains them restores everything else and ignores those three.

### One backup for the whole app
Health Records no longer has its own Backup/Restore. **Settings > Backup &
restore** now writes one JSON file with every tool, and Health Records ride along
with their photos and PDFs embedded as base64, so that single file is all a new
phone needs. Restore:
- **Merge** adds what is missing at every level: a new doctor under an existing
  patient, or a new report under an existing doctor, is added (the old
  Health Records restore always created duplicate patients instead).
- **Replace** overwrites everything.
- Afterwards, attachment files no record points at are deleted.
- An old separate Health Records backup file is still accepted.

### Health Records uploads
- Three ways to add a file: **Camera** (the phone's own camera app, via
  `expo-image-picker`), **Gallery**, or **File / PDF**.
- A new photo opens straight in the editor, **already cropped**: the page finds
  the document (the largest bright, four-cornered region) and places the four
  corners on it. If it guessed wrong, drag a corner, drag inside to move the
  frame, tap *Auto detect* or *Full photo*, or *Rotate*. The crop is a
  perspective fix, so a report shot at an angle comes out flat.
- **Filters**: Original, Enhance, Grayscale, Document (evens out shadows to a
  clean white page), B&W, plus brightness and contrast.
- PDFs skip all of that.
- Every attachment stays editable after upload: tap it to view, rename, re-crop
  / re-filter (images) or remove. Files are only deleted when the record is
  saved, so closing the record without saving leaves it exactly as it was.
- The editor runs inside `react-native-webview` (already in the build), so no
  extra native image library is needed. Tested headlessly in Chromium against a
  tilted-page photo, a plain image with no document edge and an unreadable file.

### Daily Expenses CSV
*All Transactions* tab has **Export CSV** and **Import CSV**.
- Export: every transaction (not the SMS review queue), oldest first, account
  names instead of ids, UTF-8 with BOM so Excel shows ₹ correctly.
- Import: this app's export, or a sheet from elsewhere - headers are matched
  loosely (Date / Txn Date, Party / Narration, Debit + Credit columns...),
  dates may be `YYYY-MM-DD` or `DD/MM/YYYY`. Nothing is replaced; rows already
  on the phone are skipped, so importing the same file twice adds nothing.
  Unknown account names are created; unreadable rows are listed by line number.
- `src/csv.js` now parses quoted line breaks properly (a multi-line note used
  to split into broken rows).

---

## 22. What changed in v2.5 — Tasks & Reminders, rebuilt

Tasks is back as its own tool (Dashboard > Time & Work > Tasks), on the same OS-level alarm
chain design proven out before v2.4 removed it, plus a global alarm so it rings on whichever
screen is open, not only inside Tasks itself.

### Fields
- **Category** - Task, Event or Birthday by default; an editable list (Settings-style dropdown),
  so more can be added the same way every other category in the app is.
- **Purpose of task** - the reminder's own text; shown in the list and in the notification.
- **Due date & time** - `DateTimeField`, selection only (native date and time pickers); there is
  no free-text entry. Required to save, since the whole point of the tool is the alarm.
- **Priority** - High / Medium / Low, colours the card's left edge.
- **Recurring** - None, Minutes (custom interval), Hourly, Daily, Monthly, Yearly. A completed
  recurring task immediately schedules its next occurrence.

### OS-level alerts, even with the app closed
The moment a task is saved, `scheduleAlarmSeries()` hands the *whole* alert chain to Android up
front - the due-time notification, then 10 more two minutes apart - so nothing depends on the
app's JS still running. Each carries Done / Ack / Snooze action buttons that work straight from
the lock screen (`opensAppToForeground: false`), handled headlessly by a background notification
task even if the app was swiped away. Whichever screen is open in the foreground when a task
comes due, `TaskAlarmOverlay` (mounted once in `App.js`, not inside the Tasks screen) shows a
locked "ring until acknowledged" sheet with looping tone and vibration - it also polls every 15s
for anything overdue, in case a notification was dismissed or delayed. Exact-alarm permission
(Android 12+) is checked on launch and once per task save, with a one-tap fix, because without it
Doze can silently downgrade and delay the whole chain. Notification permission is requested the
normal way, the first time it is needed - the same runtime prompt used for every other alert in
the app.

### Backup
Tasks and its category list are back in the single whole-app backup (`tasks`, `taskTypes` in
`BACKUP_SECTIONS`), merging by id like every other list.

---

## 23. What changed in v2.6 — EPFO Passbook, rebuilt (reads the PDF itself)

EPFO Passbook is back (Dashboard > Money > EPFO Passbook), and this time the app reads the
downloaded passbook PDF **itself, entirely on the phone** - no Google Apps Script backend, no
internet connection, no server ever sees the file.

### On-device PDF text extraction
`src/pdfText.js` is a small, purpose-built PDF text reader, not a general one:
- Objects are found by scanning the file for `N G obj ... endobj` rather than walking a
  cross-reference table - simpler, and just as reliable for the kind of non-linearised PDF a
  report generator produces.
- Compressed streams are inflated with `pako` (a dependency-free JS zlib) - by far the most
  common PDF stream filter.
- Each page's fonts and content streams are read, tracking which font is selected (`Tf`) so every
  shown string is decoded through the right one: a simple font (Type1/TrueType) one byte at a
  time via its `ToUnicode` map or WinAnsiEncoding, a composite font (Type0/Identity-H, the usual
  choice for a generator mixing scripts - EPFO's passbook mixes English and Hindi in one file)
  two bytes at a time, always via its `ToUnicode` CMap.
- Lines are rebuilt from the text matrix: this generator positions every shown string with an
  absolute `Tm`, so a changed Y coordinate between two strings is a new line, an unchanged one is
  the same line.

This only works on a PDF with a real text layer - true of every "download as PDF" statement,
EPFO's Member Passbook included (the same reason its text can already be copy-pasted in a desktop
viewer). A scanned/photographed passbook has no text layer, and falls back to a "paste the text
instead" box in the same screen.

### The parser: rows that wrap across several lines
A real extracted PDF keeps whatever line breaks the statement's layout produced - a "TRANSFER IN
(Old Member Id- ...)" note routinely wraps across 3+ physical lines before the amount columns
appear, something a hand-typed sample never exercised. `src/epfoParser.js` now groups a ledger row
forward from its start line (wage-month + date + CR/DR) until the amount columns are found, so a
wrapped row is read the same as a single-line one instead of being recorded with every amount
`null`. The particulars boundary also now walks back exactly the table's five trailing number
columns (two wage figures, three contribution figures) rather than an unbounded run, so a
due-month code glued to its digits (e.g. "042026") stays out of the amount columns.

### Merging across uploads
Uploading a later statement adds to the running ledger rather than replacing it - rows are
deduped by date + wage-month + type + amounts + particulars (EPFO's own PDF prints no id for a
ledger row), so re-uploading a statement that covers already-seen months creates no duplicates.
The closing balance shown is whichever upload's "as of" date is the most recent seen so far.
`src/backup.js`'s general array-merge (used when restoring a JSON backup file, not from a new PDF)
was also fixed to dedupe an id-less row by content instead of by object reference, which had
silently never deduped anything for exactly this shape of data.

### Tests
`tests/suites/pdf-text.mjs` builds tiny PDFs by hand (no binary fixture, no personal data
committed to the repo) covering: a simple WinAnsi font, an uncompressed stream, string escapes, a
`TJ` kerning array, a Type0/Identity-H font via both CMap forms (`bfchar` and `bfrange`), and the
base64 round trip. `tests/suites/epfo.mjs` covers the parser, including the wrapped-row case, with
fabricated identity details. Both were developed and cross-checked against a real EPFO Member
Passbook PDF during development, but that file is never committed.

---

## 24. What changed in v2.7 — Investments: file import, on top of manual entry

Investments now reads two specific real-world exports directly from the file, the same on-device
approach as EPFO Passbook - a Mutual Fund platform's Order History and a stock broker's Order
History, both as `.xlsx`. Manual entry ("Log an investment") is unchanged and still there; import
is an addition, not a replacement.

### On-device `.xlsx` reading
`.xlsx` is a ZIP archive of small XML files. `src/xlsxRead.js` hand-rolls a ZIP central-directory
reader (entries inflated with `pako`, already a dependency for EPFO's PDF reading) and a
regex-based reader for `xl/sharedStrings.xml` and each `xl/worksheets/sheetN.xml`, turning every
sheet into plain rows of cell values - no `xlsx`/SheetJS dependency, no native module.
`src/bytes.js` pulls the byte-level helpers (base64 decode, UTF-8/Latin-1 decode) both this and
`src/pdfText.js` need into one shared, dependency-free module.

### Detecting the two known formats, not any spreadsheet
`src/investmentImport.js` finds the header row by content (every required column name present,
case-insensitively, in some row) rather than by position, so a reordered or widened export still
reads correctly - but a file that doesn't carry a recognised header set is reported as
unrecognised, never guessed at:
- **Mutual Fund Order History** (Scheme Name / Transaction Type / Units / NAV / Amount / Date) -
  PURCHASE/SIP → Buy, REDEEM/REDEMPTION → Sell, dividend/IDCW → Dividend; an unrecognised
  transaction type, a zero amount, or an unreadable date is skipped and reported, not guessed at.
- **Stock Order History** (Stock name / Symbol / ISIN / Type / Quantity / Value / Exchange /
  Exchange Order Id / Execution date and time / Order status) - only rows whose Order status is
  Executed are recorded; BUY/SELL map directly; the row's own Exchange Order Id is used as its
  dedupe key, since the file gives it a real one.

### Uploading the same or an overlapping file again adds nothing new
A row is deduped against what's already in the ledger by a `sourceKey` - the stock's own Exchange
Order Id where the file provides one, otherwise built from scheme/type/units/price/amount/date for
a mutual-fund row, which carries no id of its own. Uploading the same statement twice, or a later
one covering some already-seen dates, only adds the genuinely new rows.

### Tests
`tests/suites/xlsx-read.mjs` builds tiny `.xlsx` files by hand (no binary fixture) covering shared
strings, numeric cells, a stored (uncompressed) entry, blank/sparse rows, multiple sheets,
non-ASCII text and XML-escaped punctuation. `tests/suites/investment-import.mjs` covers header
detection, both formats' field mapping, every skip case, and re-importing the same or an
overlapping file - all with fabricated sample data. Both were also cross-checked against real
Mutual Fund and Stock order-history exports during development; neither file is committed.

## 25. What changed in v2.8 — Investment & EPFO redesign: dashboards, filters, sort

### Quantities are no longer rounded off
Holdings' unit counts used `.toFixed(2)`, silently rounding a quantity to 2 decimal places the way
a currency figure legitimately is. Units aren't currency - a fund can be held to 4+ decimal places,
and the figure should read exactly as entered or imported. `fmtUnits()` (`src/storeCore.js`) shows
a quantity exactly, only rounding to 6 places first to drop binary floating-point noise from summed
rows (`0.1 + 0.2` territory), then trimming trailing zeros - never forcing a fixed decimal count.
Investment's holdings list and import preview both use it now instead of `.toFixed(2)`.

### Investment and EPFO redesigned: Dashboard / Filters / Ledger
Both screens were rebuilt from scratch around the same three-tab structure (`Segmented` + `SwipeTabs`,
matching the app's existing tab pattern):
- **Dashboard** - the at-a-glance view: portfolio value / PF balance, holdings or running totals, and
  a bar chart (deployment per month for Investment; Employee vs Employer contributions per wage
  month for EPFO).
- **Filters** - built for analysis, not just narrowing the ledger: pick filters, see a live "Filtered
  result" summary card and its own bar chart update immediately, with a one-tap Clear.
  - **Investment**: filter by Asset type, Asset name (fund/stock), Transaction type, and a date range.
  - **EPFO**: filter by **Share** (Employee / Employer / Pension / All), entry type (Credit/Withdrawal),
    and a date range. The passbook prints three separate columns on every row - employee share,
    employer share, pension - since the two contribute at different rates; that's the employee-wise
    / employer-wise split this ledger actually supports. The PDF has no per-row establishment name to
    filter by (only one establishment per statement, at the top), so that couldn't be added as a filter.
- **Ledger** - every transaction, with its own sort control (Newest/Oldest first, Amount high/low).

### Sort + "show 5, then expand" everywhere
Both ledgers now default to showing only the 5 most recent entries, with a
`••• Show all N transactions` / `▲ Show only the 5 most recent` toggle beneath - the same pattern in
both places, so a long history doesn't have to be scrolled past to reach the filters or dashboard above it.

### Main Dashboard: 4 real tabs
The four categories (Time & Work, Money, Health, Tools) were a long stacked scroll of four sections
one under another. They're now an actual `Segmented` + `SwipeTabs` pair - the same tab pattern used
inside Investment and EPFO - so switching categories is a tap or a swipe instead of scrolling.

### Tests
`tests/suites/store.mjs` adds coverage for `fmtUnits()`: clean values pass through unchanged, whole
numbers show no decimals, values beyond 2 decimals are kept in full (not rounded to 2), trailing
zeros are trimmed, floating-point summation noise is dropped, and non-numeric input shows a dash
rather than crashing.

## 26. What changed in v2.9 — task alarms that actually wake and unlock the screen

Task alarms already survived the app being closed - src/notify.js hands the whole "ring until
acknowledged" chain to the OS ahead of time, so it does not depend on this app's JS still running.
What it could not do on a locked phone was turn the screen on, get past the lock screen, or play
loudly over silent/Do Not Disturb: a plain notification cannot do any of that, on Android 15 or any
other version. This adds the genuine, OS-sanctioned mechanism for it - a full-screen intent - as a
second, independent path alongside the existing notification chain, not a replacement for it.

### The full-screen alarm path (modules/native-tools)
Three pieces, added to the app's own hand-written native module rather than a config plugin, since
an Expo Module's AndroidManifest.xml and Kotlin sources are merged in automatically and survive
`expo prebuild --clean` on their own:
- **AlarmReceiver** - fires from `AlarmManager` at the task's exact due time, independent of the
  app's process (it runs even if the app was force-closed). It posts one notification whose
  `setFullScreenIntent()` is what the OS is allowed to promote straight to a full-screen launch when
  the phone is locked or asleep - the one Android-sanctioned way left to start an Activity from the
  background. If the phone is actively in use, Android deliberately downgrades this to a heads-up
  banner instead (full-screen intents can never hijack the screen while someone is typing), which is
  why the notification also carries its own title, text and a Done action button - so there's still
  a direct way to dismiss it from the shade if the user does not tap through.
- **AlarmRingingActivity** - `setShowWhenLocked(true)` + `setTurnScreenOn(true)` (API 27+, with the
  matching window flags below that) get it past the lock screen and wake the display;
  `FLAG_KEEP_SCREEN_ON` stops it timing out while it rings. Audio plays on `USAGE_ALARM`, the one
  stream that overrides silent mode and Do Not Disturb the way a real alarm clock does, looped
  through a `MediaPlayer`; vibration loops alongside it. Every button here only stops the native
  ringing and hands off to MainActivity with the chosen action (Done/Snooze/none) as an intent extra
  - the actual completion/acknowledge/recurrence logic stays in one place, the existing JS task store,
  instead of being duplicated in Kotlin.
- **NativeToolsModule** gains `scheduleFullScreenAlarm`/`cancelFullScreenAlarm` (one native alarm per
  task - it rings continuously by itself until dismissed, unlike a plain notification's sound, which
  is why the existing chain repeats but this does not), `isFullScreenIntentAllowed`/
  `requestFullScreenIntentPermission` (the Android 14+ gate on promoting a notification to
  full-screen at all, separate from the existing exact-alarm permission), and
  `consumeInitialAlarmAction` (what launched the app this time, if it was the alarm flow).

### Wired into the existing chain, not alongside it
`src/notify.js`'s `scheduleAlarmSeries()`/`cancelForTask()` - already the one place every call site
arms or cancels a task's alerts - now also arm/cancel the native alarm, so nothing in `Tasks.js` or
`taskActions.js` had to change. `src/TaskAlarmOverlay.js` reads `consumeInitialAlarmAction()` once on
mount and again on every foreground transition (`AppState`), so a tap on the native alarm screen -
whether the app was killed or merely backgrounded - lands on the same Done/Ack/Snooze handling a
notification tap already gets. A `singleTask` Activity reused instead of recreated does not update
`getIntent()` on its own; a small config plugin (`plugins/withAlarmMainActivity.js`) adds the
`onNewIntent()` override MainActivity needs so that extra is actually there to read.

### What could not be verified here
Kotlin was not compiled or run on a device in this environment (no Android SDK/emulator) - it was
checked with `npm run check:native` (the existing static checker: unbalanced braces, missing
imports, manifest components that do not resolve, drift between what Kotlin exposes and what
JavaScript calls) and with a real `expo prebuild` to confirm the config plugin and manifest merge
apply cleanly. The real build-and-run verification happens the same way every native change here
does - the GitHub Actions APK build, then a install on a real phone.

### Tests
`tests/suites/full-screen-alarm.mjs` covers the `withAlarmMainActivity` plugin against a real,
saved `MainActivity.kt` (idempotency, a fresh import, an unexpected layout refused rather than
silently skipped) and `src/tracker.js`'s native-alarm wrappers (scheduling, cancelling, the
Android-14 permission gate, consuming a Done/Ack/Snooze/plain-open launch), plus that
`scheduleAlarmSeries()`/`cancelForTask()` in `src/notify.js` drive the native alarm alongside the
existing notification chain.

## 27. What changed in v2.10 — a backup reminder, and a documentation fix

### Nothing in this app syncs to the cloud - a stale backup is a real risk
Expenses, investments, EPFO, health records and tasks all live only in this phone's local storage.
The one safety net is the manual JSON export in Settings, and there was nothing telling you it had
gone stale. The Dashboard now checks once per app session and, only once there is real data worth
protecting (a fresh install with nothing entered yet is never nagged), prompts you to back up if
you never have, or if it has been more than three weeks since the last export - with a direct
"Back up now" button straight to Settings.

`hasAnyData()` and `isBackupStale()` (`src/storeCore.js`) are the two pure functions behind this,
covered by `tests/suites/store.mjs`.

### Documentation fix: SMS auto-capture was already built
The README and a comment in `src/sms.js` still described SMS auto-capture as a future addition
needing a native reader module - it was already built in `modules/native-tools`' `TrackerService`
(added for the office presence feature, since removed) and already has an on/off toggle in Settings. Both are
corrected to describe what is actually there, rather than what a much earlier version of this app
still needed.

## 28. What changed in v2.11 — App lock

### A PIN (and optionally biometric) now guards the whole app
Expenses, investments, EPFO and health records all held genuinely sensitive data with nothing
standing between an unlocked phone and seeing it all. `src/appLock.js` wraps `expo-secure-store`
(a PIN, encrypted at rest via the Android Keystore - never written into the regular settings JSON,
so it is never included in a backup file and a restore on a new phone never silently carries an old
PIN over) and `expo-local-authentication` (fingerprint/face, offered only when the device actually
has a sensor with something enrolled).

`src/AppLockGate.js` is a global, undismissable overlay - the same mounting pattern as
an always-mounted component - that locks on cold start and every return from the background (not on a plain
re-render while the app stays open), tries biometric automatically when it's turned on, and falls
back to a PIN field otherwise. Settings has the new "App lock" card: turn it on (which asks for a
PIN the first time), turn on biometric once a PIN exists, or change the PIN later.

### Tests
`tests/suites/app-lock.mjs` covers setting/verifying/replacing/clearing a PIN and the biometric
availability checks (hardware present without anything enrolled, no sensor at all, a
cancelled/failed scan), against new `expo-secure-store`/`expo-local-authentication` test stubs.

### Documentation fix: the "SMS capture" card's own description was stale
Separately from the SMS fix above, the *in-app* Settings screen still described its "SMS capture"
toggle as pointless ("needs a native SMS reader... until then this stays off"). It is a real,
useful feature - a periodic background-fetch safety-net scan on top of the main tracking service,
in case that service was killed - and its description now says so.

## 29. v2.11.1 — a dependency audit fix

`npm audit` reported 16 advisories, which turned out to be just two actual root issues fanned out
across their dependency graphs:

- **`uuid` (moderate, 10 of the 16)** - an old `uuid@7` pulled in by `xcode` (used by
  `@expo/config-plugins` only for iOS project file generation, something this Android-only app
  never runs). Fixed with an `overrides` entry pinning `uuid` to `^11.1.1` everywhere in the tree,
  without touching `expo`/`expo-sharing`'s own versions. Verified with a clean `npm ci` (what CI
  actually runs) and a full `expo prebuild`.
- **`node-forge` (high, the remaining 6)** - used by `@expo/cli`'s EAS code-signing-certificate
  path, itself a dependency of `expo`/`expo-updates`. `npm audit`'s only fix is downgrading `expo`
  to v44 - a different major SDK entirely, not a patched version of this project's SDK 57 - because
  no patched `node-forge` release exists yet (1.4.0, the latest published version, is still the one
  flagged). Left as is: this app has `expo.modules.updates.ENABLED: false` in `app.json`, so the
  code-signing path isn't exercised, and it is build-tooling only (`@expo/cli`), never code that
  ships inside the built APK. Worth re-running `npm audit` after a future `expo` SDK bump in case a
  fix lands upstream by then.

## 30. What changed in v2.12 — Investments: Goals and SIPs, wired up

`storeCore.js` has always had `investments.goals` and `investments.sips`, but the Investment screen
never read or wrote either - the data model existed, the UI didn't. A new "Plans" tab (alongside
Dashboard/Filters/Ledger) closes that gap:

- **Goals** - a name, a target amount, an optional target date, and which holdings count toward it
  (the whole portfolio, or one asset type). Progress is read live from current holding value, not
  tracked separately, so it never drifts from the real ledger. With a target date set, it also shows
  the monthly pace needed from today to still hit it on time.
- **SIPs** - a standing monthly commitment (fund/stock, amount, day of the month, active/paused) -
  not a payment scheduler. A month counts as paid the moment a matching SIP-type transaction for
  that fund exists in the ledger that month, so the status (Paid/Due/Overdue) always reflects what
  was actually logged, never a separate record that could disagree with it.

`src/investmentPlans.js` holds the pure maths (due-date clamping, the paid/due/overdue state
machine, goal progress and pacing), the same way `investmentFilter.js` keeps the Filters tab's
maths pure and testable.

### Tests
`tests/suites/investment-plans.mjs` - 27 checks covering due-date clamping (including a day-31 SIP
in a 28-day month), the monthly-commitment total excluding paused plans, the paid/due/overdue state
machine, goal progress scoped to one asset type vs. the whole portfolio, capping at 100% without
going negative, and the required-monthly-pace calculation.

## 31. What changed in v2.13 — Daily Expenses: receipt photo attachments

Every transaction can now carry one or more receipt/bill photos, the same soft-copy-file pattern
Health Records already uses for prescriptions and reports - a permanent copy in the app's own
storage, not a reference to wherever the picker found it, embedded as base64 only inside the single
JSON backup so a restore on a new phone needs nothing else.

### Where it lives
- `src/AttachmentPicker.js` - the thumbnails-plus-add-buttons UI (camera/gallery/file, tap to view,
  rename, crop or remove), extracted from `HealthRecords.js` so Daily Expenses could reuse the exact
  same component rather than duplicating it. Health Records' own behaviour is unchanged.
- `AddTransaction.js` - wires it in for Spend/Income entries (not Transfers, which move money
  between your own accounts rather than represent a purchase). Adding a photo mid-edit and then
  leaving without saving cleans the file up automatically, the same bookkeeping `HealthRecords.js`
  already does - a photo only becomes permanent once the transaction is actually saved.
- `src/expenseAttachments.js` - the export/restore pack and unpack functions for a flat array of
  transactions, the simpler sibling of `healthRecordsCore.js`'s tree-shaped version.
- The main transaction list (Daily Expenses) shows a small 📎 next to any entry that has one.

### Tests
`tests/suites/expense-attachments.mjs` covers flattening for pruning, embedding file content as
base64 on export (including a file missing on disk being skipped rather than failing the whole
backup), and restore writing files back to local storage. `tests/suites/backup.mjs` adds a full
round trip through `buildFullBackup`/`unpackBackup` alongside the existing Health Records coverage.

## 32. v2.13.1 — a bug fix found on review

### Editing a SIP or Goal was saving computed fields into storage
`Investment.js`'s Plans tab builds its on-screen rows by spreading extra, derived fields onto the
stored object - `sipStatusRows()` adds `paid`/`dueDate`/`state` to each SIP for display, and
`goalProgress()` adds `current`/`target`/`pct`/`remaining` (plus `monthsLeft`/`monthly`) to each
goal. Tapping an active SIP or a goal to edit it passed that whole decorated row straight into the
edit sheet's draft state, so hitting Save wrote those computed fields into `investments.sips`/
`investments.goals` alongside the real ones - stale data (a frozen `dueDate`, a `paid` flag that
stops matching reality) that would only get fully overwritten on the next edit, if ever. Paused
SIPs were unaffected, since their list is built from the raw stored array rather than the decorated
one - only active SIPs and any goal tripped it. `editSip()`/`editGoal()` now explicitly pick out
only the fields the schema actually defines.

## 33. What changed in v2.14 — Working Dashboard

A new tool for tracking a work-item register the way the screenshots of a reference work-report app
showed it: a Dashboard of stat tiles and breakdowns, a filterable/sortable Register, Done/Bin lists,
company Holidays, and a Config section covering every setting underneath.

### Where it lives
- `src/workingDashboard.js` - the pure logic: the entry shape, dashboard stat tiles (Pending as on
  Today, Due Today, Overdue, Next 7 Days, This Month, No Due Date), the By Category/Status/Priority/
  Pending-With breakdowns, Register filtering and sorting, card actions (complete/reopen/bin/restore),
  continuous-range holidays with a `nextWorkingDay()` calculator that also skips marked leave days,
  CSV export/import (reusing `csv.js`), duplicate detection, time-slot conflict avoidance, and the
  Walk/Water reminder schedule.
- `src/workingDashboardNotify.js` - schedules each entry's due-time alert and the Walk/Water nudges
  through the existing `notify.js` plumbing (the same path the other reminders use), not the native
  full-screen-alarm system built for the since-removed Tasks tool.
- `src/screens/WorkingDashboard.js` - the six tabs (Dashboard/Register/Done/Holidays/Bin/Config) and
  the Config sub-screens (Lists, Fixed Daily Activities, Leave Days, Activity Log, Alarm Sound, Walk
  Reminder, Water Reminder, Time Slots, Data Backup), reusing `OptionPicker` for every editable list,
  `RingtonePicker`/`previewRingtone()` for the alarm sound, and `Swipeable` register cards (swipe
  right to complete, left to bin).
- New `workingDashboard` key in `storeCore.js`'s schema, its own high-volume `entries` slice (same
  pattern as `expenses.txns`), wired into the generic backup/restore and
  self-healing option-list systems (`backup.js`, `optionSources.js`).

### Locking it down
Working Dashboard carries the same kind of day-to-day sensitive detail (who's chasing what, mail
references, notes) as the rest of the app, so it needed no extra work here: `AppLockGate.js` already
mounts nothing in the whole navigator - this tool included - until the PIN or biometric check passes,
and already walks through PIN + optional fingerprint/face setup right after the name is entered on
first launch, before the dashboard is reachable at all.

### Deferred, not forgotten
A few things the reference screenshots showed were left out of this pass because they need
infrastructure this app doesn't have yet, rather than being silently dropped: Cloud Sync (Firebase/
Google Sign-in/Apps Script) and Gmail "Fetch Mail" both need live credentials only you can provision;
the AI Daily Activity Report and its report-style samples need an LLM API wired in; the five named
"glass" themes are skipped since the app already has its own theme system; and "Check Update"/"Clear
Cache" are PWA-only concepts that don't apply to a native app.

### Tests
`tests/suites/working-dashboard.mjs` covers the stat tiles, group counts, filters, sorting, card
actions, holiday/leave-day working-day calculation, the CSV round trip, duplicate detection,
time-slot conflicts, and the walk/water reminder schedule.

## 34. What changed in v2.15 — AI Daily Report, Gmail Fetch Mail, and a Cloud Sync connection

Two of the three items deferred in v2.14 are now in, ported from the user's own existing web app
(`buildReportModel`/the Gmail endpoints in its `app.js`, and the Apps Script backend it already
talks to). The third, Firestore + Google Sign-In realtime sync, needs a few credentials
(`google-services.json`, a Web client ID, an EAS keystore SHA-1) that only the user can provide and
is still pending.

### Where it lives
- `src/cloudSync.js` - the generic, fetch-injectable client for the Apps Script web app: URL
  validation, the POST/GET request helpers, and a plain-English translation of Google's HTML error
  pages (a stale deployment, a permission prompt, a temporary "busy" page) instead of a raw parse
  error. Cloud Sync, Gmail Fetch Mail and the AI Daily Report all go through this one module.
- `src/workingDashboardReport.js` - the Daily Activity Report builder, built entirely on-device from
  entries/fixed activities/the activity log (no network round trip needed for the report itself).
  Same structure as the web app: Payments / Other work completed / Followed up / Routine daily
  activities / Other activities, the same duplicate-line removal (payments are never dropped, since
  each is its own transaction), and the same strict check that rejects an AI rewrite outright if it
  drops an item or alters a payment line. Adapted to Working Dashboard's simpler entry shape (no
  Tally narration/payment-detail subsystem): a Payments-category entry's line leads with
  `pendingWith` as the vendor; every other line is Key Points (or Notes) under the task title. An
  entry counts toward the report only once completed-and-marked-DAR (or, for work still open,
  touched today) - the same per-entry control the Register's DAR toggle already gave.
- `src/workingDashboardReportCloud.js` - the two genuinely network-only pieces: saving/listing/
  deleting report style samples on the Apps Script sheet (so the Gemini prompt can match the user's
  own writing), and sending the on-device report as a draft for Gemini to restyle.
- `src/workingDashboardMail.js` - the Gmail Fetch/mark-read/body endpoints, plus the pure mapping
  from a fetched email into a new entry draft ("+ Add task": subject becomes the title and
  reference, the body becomes a note).
- `src/screens/WorkingDashboard.js` - a new Report tab (date picker, instant on-device report,
  Copy, Rewrite with AI), a Fetch Mail sheet (search, Ignore/Open in Gmail/Add task) reachable next
  to "+ New Entry", and three new Config rows: Cloud Sync (URL + Test connection, mirroring the web
  app's own test), Report Style Samples, and Payment Intro Lines (the two fixed lines shown above
  every Payments section).

### Tests
`tests/suites/cloud-sync.mjs`, `tests/suites/working-dashboard-report.mjs`,
`tests/suites/working-dashboard-mail.mjs` and `tests/suites/working-dashboard-report-cloud.mjs` cover
URL validation, HTML-error translation, the request helpers against an injected fake fetch, the
report model's bucketing/dedup/text rendering, AI-rewrite verification, email search, and the
email-to-entry mapping - all without a real network call.

## 35. What changed in v2.16 — Realtime Sync (Firestore + Google Sign-In)

The third and last item deferred in v2.14, now wired in: this Android app signs into the exact same
Firebase project the web app already uses (`working-dashboard-655ca`) and shares its
`users/{uid}/tasks` + `users/{uid}/meta/{lists,calendar}` data live - an edit on one device appears
on the other within a second, the same way the web app's own realtime layer behaves. The Apps Script
Cloud Sync from v2.15 is unaffected and keeps acting as the backup copy either way.

### Setup this needed (specific to this one app, not reusable elsewhere)
A native Google Sign-In has to be individually registered against the app's own signing
certificate, which took a short back-and-forth to gather:
- The Android app's keystore SHA-1/SHA-256 (from `eas credentials`, or the Expo website's
  **Credentials** tab if there's no local terminal)
- Registering `com.koteswara.personaltracker` as a new **Android** app inside the *same* existing
  Firebase project (not a new project - Firebase just needed telling that the one app now also has
  an Android build, alongside its existing Web app), with those fingerprints attached
- The generated `google-services.json`, committed at the repo root and wired in via
  `app.json`'s `android.googleServicesFile` (its API key is safe to commit - it is restricted to
  this package + certificate, not a secret, the same way Firebase always documents it)
- The Web client ID (the file's own `client_type: 3` OAuth client - no separate hunt needed)

### Where it lives
- `src/firebaseSyncCore.js` - pure merge/ack bookkeeping (which entries are dirty and need pushing,
  merging incoming Firestore docs with "newer `updatedAt` wins", applying removed ids, meta-dirty
  checks), ported from the web app's `rt` object and fully unit tested without Firestore or a signed
  -in device.
- `src/firebaseSync.js` - the actual wiring: `@react-native-google-signin/google-signin` for the
  sign-in flow, `@react-native-firebase/auth`'s modular API (`signInWithCredential`,
  `GoogleAuthProvider.credential`) to turn that into a Firebase session, and
  `@react-native-firebase/firestore`'s modular API for the live `onSnapshot` listeners and the
  batched `push()`. The ack map persists in AsyncStorage per uid.
- `src/screens/WorkingDashboard.js` - a new "Realtime Sync" Config row/sheet (Sign in with Google /
  status / Sign out), and the glue effects: a live listener while signed in, a debounced push after
  local edits, and `listsUpdatedAt`/`calendarUpdatedAt` bumped only on a real change to the option
  lists or holidays/leave days (new `workingDashboard.listsUpdatedAt`/`.calendarUpdatedAt` fields in
  `storeCore.js`), mirroring exactly what decides a meta push on the web app.

### Known gap in this first pass
Permanently deleting an entry (Bin > Delete forever) does not yet send a tombstone to Firestore -
Working Dashboard has no delete-tombstone list the way the Apps Script sync does. A locally
deleted-forever entry will currently keep reappearing from Firestore until it's also removed there.
Flagged here rather than silently left; closing this gap means adding a small tombstone list to
`workingDashboard`'s schema, the same shape `backup.js`/the CSV import already assume elsewhere.

### Tests
`tests/suites/firebase-sync-core.mjs` covers dirty-entry detection, the ack map after a push and
after a live snapshot, merging incoming docs (added/updated/newer-wins/tombstone-dropped), applying
removed ids, and the meta-dirty check. `firebaseSync.js` itself is Firestore/Google Sign-In wiring
with no pure logic of its own to test in isolation - the same reasoning `workingDashboardNotify.js`
already documents for expo-notifications calls.
