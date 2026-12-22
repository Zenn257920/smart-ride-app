# SharedRide for Android and iPhone

This folder contains a React Native app built with Expo SDK 58. Android Studio opens [android](android), and Xcode opens the workspace created by CocoaPods in [ios](ios). Both projects render native screens. The existing Next.js app serves the API and handles authentication, pricing and settlement.

## Run locally

Keep the whole repository together. Metro imports the existing Yangon place list and fare calculations from [the shared features](../src/features). The mobile app has its own lockfile and installs separately from the web app. Use Node 24 LTS (24.3 or later) and npm.

```sh
cd mobile
npm ci
npm run check
```

The default API is the deployed service at `https://smart-ride-app-eight.vercel.app`. **Bookings, account creation, location updates and wallet operations affect that service.** For testing, copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_URL` to a reachable staging HTTPS origin, without `/api`. Use an origin configured in the server's Better Auth settings. Restart Metro after changing it. The value ships in the app. Never put database credentials or server keys in this file.

### Preview on an Android phone

Install [Expo Go](https://expo.dev/go) on the phone. From `mobile`, run `npm start -- --go` on the same Wi-Fi network and scan the current QR code. Keep the terminal open.

If your phone cannot reach the local server, stop it with Ctrl+C and run `npm run start:tunnel`. This selects ngrok explicitly because the default Expo tunnel requires Expo sign-in. Scan the new QR code. Keep the public tunnel URL private and close it with Ctrl+C when finished.

### Compile a native app

| Platform | Setup | Command from this folder |
| --- | --- | --- |
| Android | Install the Android SDK, a compatible JDK and Android Studio. Start an emulator or attach a debugging device. | `npm run android` |
| iPhone | On macOS install Xcode, its command-line tools and CocoaPods. Select a simulator or configure your team for a device. | `npm run ios` |

Run `npm start` for the Metro server after installing a development build. When using Xcode directly, run `npx pod-install` in this folder first, then open `ios/SharedRide.xcworkspace`. On macOS or Linux, if the checkout lost its executable bit, run `chmod +x android/gradlew`. See [Expo local development](https://docs.expo.dev/guides/local-app-development/).

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/app` | Expo Router entry, sign-in and four tabs |
| `src/rides` | Search, ride offers, location, route previews and trip actions |
| `src/api.ts` and `src/session.tsx` | JSON requests, the native cookie session, login and logout |
| `src/models.ts`, `src/hooks.ts` and `src/ui.tsx` | API types, focused refreshes, action guards and shared UI |
| `app.json`, `assets` and `plugins` | Identity, artwork, permissions and Android signing configuration |
| `android` and `ios` | Generated Gradle and Xcode projects |
| `tests` | Client contract tests with simulated requests |

### Passenger Explore

Explore lists upcoming driver offers and shared requests on opening the tab. Pull down to refresh, or use **Show more** to browse additional departures. Confirmed bookings and groups you already belong to appear in **Trips**.

**Choose seats** books the listed route with cash or wallet. **Join group** prepays a wallet share for the listed route while the group waits for a driver. Use **Find a ride** for a different pickup or destination. A price range means the number of separate bookings behind the occupied seats is unknown. The server calculates the final amount.

The native app supports phone/email login, email-code registration, passenger ride search, direct bookings, shared requests, driver registration and offers, trip management, ratings, wallet actions and a notification inbox. Password recovery opens the website. Administration and browser push remain web features. The native UI is in English and searches places in English and Burmese.

Location is optional. Drivers can enable sharing during a started ride. GPS updates pause outside the foreground Trips tab. Passengers can pull down to refresh after the driver starts. The blue marker appears only with a recent location. Street tiles load from Esri. A dotted line indicates that road geometry is unavailable. Fare previews are estimates and the server calculates the actual charge.

## Verification

```sh
npm run check
npx expo export --platform android --platform ios --output-dir dist
```

The first command runs TypeScript, Expo lint and mocked client tests. Export verifies the production JavaScript bundles. For native acceptance testing, use separate passenger and driver accounts on a staging backend with test balances.

1. Sign in, relaunch and sign out. Confirm another user cannot see the previous account's trips.
2. Register a driver and publish a future ride. As a passenger, search the same route, book a seat and check the price and passenger list on both devices.
3. Start the trip, grant and deny GPS permission in separate runs, check the live map and verify sharing pauses on backgrounding. Mark arrival, settle the ride and rate it.
4. Check group prepayment, joining, cancellation and refunds. Verify wallet history and the read state of notifications.

## Download an Android APK

Open [Android APK on GitHub Actions](https://github.com/Zenn257920/smart-ride-app/actions/workflows/android-apk.yml). Sign in, select a successful run, then download **SharedRide.apk** from **Artifacts**. Open the file on an Android phone to install it. The APK includes the app bundle and connects to the configured API without Expo Go or Metro.

The workflow runs on relevant pushes to `main`. To build on demand, choose **Run workflow**, select `main`, and run it. Each artifact is kept for 14 days. Builds target ARM64 and 32-bit ARM phones. Use the repository Actions variable `EXPO_PUBLIC_API_URL` for an alternative HTTPS server. By default the APK uses the live service.

Without signing secrets, each run generates a temporary test key. Android requires uninstalling an earlier build signed with a different key before installing this APK. Uninstalling clears local app data. For updates in place, configure all four repository Actions secrets before the first build you distribute.

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64-encoded Android signing keystore |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Signing key alias |
| `ANDROID_KEY_PASSWORD` | Signing key password |

Keep the original key backed up outside the repository. The workflow signs the APK and verifies its signature and embedded JavaScript bundle before upload.

## Native configuration and distribution

The provisional Android application ID and iOS bundle ID are both `com.innovix.sharedride`. Confirm ownership before release. Change app configuration in `app.json` or config plugins, then run `npx expo prebuild --platform android --no-install` or, on macOS, `npx expo prebuild --platform ios --no-install`. Review regenerated changes and reinstall pods. See [Expo native project generation](https://docs.expo.dev/workflow/continuous-native-generation/).

Android debug builds use the local Android debug key. Production signing requires your own credentials. The optional [EAS Build profiles](https://docs.expo.dev/build/setup/) in `eas.json` provide an internal APK, an iOS Simulator build and a production profile. From the full checkout, configure your own Expo project, make sure shared source files are included in the upload, then run `npx eas-cli@latest build --platform android --profile preview` or the equivalent with `--platform ios`. A simulator build cannot be installed on a physical iPhone.
