# Updates: over the air (OTA) or a new APK

Monthly Expenses gets updates over the air from Expo's update service (EAS Update). The app checks when it opens, downloads a new
update in the background and uses it from the next start. No new APK is needed for that.

## Which one?

| Change | How it goes out |
| --- | --- |
| Only JavaScript (`src/`, `App.js`, `assets/`, tests) | **Publish OTA update** |
| Anything under `modules/`, `plugins/`, `app.json`, or a new native library in `package.json` | **Build APK** (ask the owner first) |
| `expo.version` or `extra.otaVersion` in `app.json` | Nothing by itself: these two numbers are labels (the runtime is separate, see below) |

## Version numbers

| What | Numbers | Where it is set | Bump it |
| --- | --- | --- | --- |
| **Over-the-air update** | 1.0.1, 1.0.2, 1.0.3 ... | `app.json` > `expo.extra.otaVersion` | before every "Publish OTA update" |
| **APK build** | 1.1.0, 1.1.1, 1.1.2 ... | `app.json` > `expo.version` | before every "Build APK" |
| **Update runtime** | `1.0.0` (a fixed string) | `app.json` > `expo.runtimeVersion` | only when native code changes (`modules/`, `plugins/`, a new native library) |

The runtime is what joins an APK to its updates: an update reaches only APKs with the same runtime. It is a fixed string, not the APK
version, so a new APK (1.1.0) keeps receiving the 1.0.x updates. When native code changes, bump the runtime (for example to `1.1.0`)
in the same commit as the APK: older APKs then stop receiving updates, which is right, because the new JavaScript may need the new native code.

The workflow puts the update number in front of its message (`1.0.2: what changed`), and Settings > App updates shows
`App 1.1.0 · update 1.0.2 · date`.

## Releasing (one run per release)

1. Merge everything that is ready together, with `extra.otaVersion` raised by one.
2. Actions > **Publish OTA update** > Run workflow, on the default branch, with a short message.
   It runs `npm run verify` and `npm run compile:native`, then publishes to the `production` channel.
3. On the phone: open the app, close it, open it again.

Neither workflow starts by itself: merging or pushing starts nothing.

## One-time setup (done)

- `app.json`: `updates.enabled`, `updates.url` (`https://u.expo.dev/<projectId>`), the `expo-channel-name: production` header,
  `extra.eas.projectId` and `owner`. The APK carries these; an APK built before they were added never receives updates.
- Repository secret `EXPO_TOKEN`: an Expo access token (expo.dev > Account settings > Access tokens).
