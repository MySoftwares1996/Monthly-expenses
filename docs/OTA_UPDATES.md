# Updates: over the air (OTA) or a new APK

Monthly Expenses gets updates over the air from Expo's update service (EAS Update). The app checks when it opens, downloads a new
update in the background and uses it from the next start. No new APK is needed for that.

## Which one?

| Change | How it goes out |
| --- | --- |
| Only JavaScript (`src/`, `App.js`, `assets/`, tests) | **Publish OTA update** |
| Anything under `modules/`, `plugins/`, `app.json`, or a new native library in `package.json` | **Build APK** (ask the owner first) |
| The version in `app.json` goes up | **Build APK**: an update reaches only APKs with the same version (runtime) |

## Releasing (one run per release)

1. Merge everything that is ready together.
2. Actions > **Publish OTA update** > Run workflow, on the default branch, with a short message.
   It runs `npm run verify` and `npm run compile:native`, then publishes to the `production` channel.
3. On the phone: open the app, close it, open it again.

Neither workflow starts by itself: merging or pushing starts nothing.

## One-time setup (done)

- `app.json`: `updates.enabled`, `updates.url` (`https://u.expo.dev/<projectId>`), the `expo-channel-name: production` header,
  `extra.eas.projectId` and `owner`. The APK carries these; an APK built before they were added never receives updates.
- Repository secret `EXPO_TOKEN`: an Expo access token (expo.dev > Account settings > Access tokens).
