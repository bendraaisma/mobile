# Showcase Mobile — Product Demo

An Ionic and Angular product catalogue for mobile devices. Select a backend API, browse and filter products, and manage a shopping cart. The app can also be run in a browser for development.

## Table of Contents

- [Architecture](#architecture)
- [Features](#features)
- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [Running Locally](#running-locally)
- [Running Tests](#running-tests)
- [Building for Production](#building-for-production)
- [Linux iOS build with xtool](#linux-ios-build-with-xtool)
- [Environment Configuration](#environment-configuration)
- [Android APK](#android-apk)
- [Docker Debug APK Download](#docker-debug-apk-download)
- [Kubernetes Deployment](#kubernetes-deployment)

## Architecture

The home page uses Angular signals for catalogue, filter, and cart state. Angular `HttpClient` loads products from the selected backend. Cart contents and selected categories are stored locally rather than sent to the backend.

During browser development, the Angular dev server proxies API and image requests:

```text
Ionic app
  ├── /api/{springboot|quarkus|micronaut|django|fast|aspnet|nestjs}/products
  │     └── development proxy → selected API → PostgreSQL
  ├── /api/{backend}/ai/{status|chat} → selected API's product assistant
  └── /image/ → development proxy → Garage
```

Production builds use the public Showcase server for these routes; the development proxy is not included in an APK.

## Features

- Select Spring Boot, Quarkus, Micronaut, Django, FastAPI, ASP.NET Core, or NestJS and refresh the catalogue.
- Browse product images, prices, ratings, review counts, and descriptions that can be expanded beyond three lines.
- Search by title and filter by category.
- Add products to the cart, adjust quantities, remove items, and undo the most recent removal.
- See loading, empty, and error states.
- Ask the Product Assistant about the selected backend's catalogue. Spring Boot currently supports AI; backends without a working status endpoint appear offline.
- Keep the conversation when switching backends and open suggested products from the backend that returned them. Pending messages are canceled when the backend changes.

## Project Structure

```text
src/
├── app/
│   ├── app.routes.ts          # Home route
│   ├── home/                  # Catalogue, backend selection, and cart
│   └── product-assistant/     # Backend-aware assistant and product suggestions
├── environments/              # API and image URLs for each build
├── global.scss                # Global Ionic styles
└── theme/variables.scss       # Showcase colors and Ionic theme
e2e/                           # Playwright browser tests
angular.json                   # Build, serve, and test configuration
capacitor.config.ts            # Capacitor app identity and web output directory
proxy.conf.json                # Development API and image proxy
```

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI | Ionic 9, Angular 22, SCSS |
| Language | TypeScript 6 |
| State and HTTP | Angular signals and `HttpClient` |
| Native runtime | Capacitor 9 |
| Testing | Vitest and Playwright |

## Running Locally

**Prerequisites:** Node.js 24, npm 11, and at least one running backend API. Spring Boot is selected by default. Compose backends use PostgreSQL; Django and FastAPI also support SQLite standalone. Garage and its importer are needed for product images.

From the Showcase repository root, start the services for all backend options and images:

```bash
docker compose -f infrastructure/development/docker/docker-compose.yml up --build postgres garage garage-import springboot quarkus micronaut django fast aspnet nestjs
```

From `mobile/ionic/`, install dependencies and start the development server:

```bash
npm ci
npm start
```

Open <http://localhost:4200>. If that port is in use, choose another with `npm start -- --port 4300`.

The development proxy forwards the seven backend paths to the Compose host ports `8080` through `8086` respectively, and `/image/` to Garage on port `3902`. Standalone backend processes can use different ports; update [proxy.conf.json](proxy.conf.json) when necessary.

## Running Tests

Run these commands from `mobile/ionic/`:

```bash
npm run test:unit
npm run test:unit:coverage
npm run test:android-version
npm run test:e2e
npm run lint
```

`npm test` runs the Angular unit and end-to-end tests. The Android version test runs separately and is also run in CI. Playwright starts its own development server on port `4311`; install its Chromium browser with `npx playwright install chromium` if it is missing. The end-to-end configuration is in [playwright.config.ts](playwright.config.ts).

Unit coverage includes TypeScript source files, including untested files, but excludes specs, the test setup, and HTML templates. Reports are written to `coverage/app/`: open `index.html` for the HTML report, or use `lcov.info` and `cobertura-coverage.xml` for SonarQube and GitLab respectively. To reproduce the CI unit report, run `npm run test:unit:coverage -- --configuration=ci`; this also writes `test-results/unit.xml` for GitLab. The CI Android version test writes a separate JUnit report using `npm run test:android-version:ci`. End-to-end tests are not run by the pipeline.

## Building for Production

```bash
npm run build
```

The web build is written to `www/`. This command does **not** produce an APK.

## Linux iOS build with xtool

The experimental [xtool](https://xtool.sh/) path is separate from the existing
Capacitor/Xcode project and uses the local [xtool-ios package](../xtool-ios/README.md).
**xtool 2.0.0-beta.4, Capacitor CLI 9.2.0, and @capacitor/ios 9.2.0 are
mandatory**; the CLI rejects other versions. It has been tested with Swift
6.4.2 and the iOS 27.3 SDK configured through xtool; other Swift and SDK
versions are not verified. Install Node.js 24 or newer and npm, and complete
xtool's Linux setup first. The normal Xcode path is unchanged.

The package is not yet published. From `mobile/ionic/`, install the app
dependencies, pack the local tool, and install it temporarily:

```bash
npm ci
(cd ../xtool-ios && npm pack)
npm install --no-save ../xtool-ios/xtool-ios-0.1.0.tgz
```

Use the tarball name printed by `npm pack` if the package version changes.
The `--no-save` installation does not add the tool to `package.json`; repeat it
after `npm ci`, which removes packages not in the lockfile.

The native `ios/` directory is Git-ignored. Create the iOS SwiftPM project and
assets manually:

```bash
npx cap add ios --packagemanager SPM
npx @capacitor/assets generate --ios --assetPath src/assets
```

Run `cap add` only when `ios/` does not already exist. Capacitor may synchronize
dependencies during `cap add` and rewrite plugin manifests in `node_modules`.
Changes made only inside the ignored native project, such as customized Xcode
settings or assets, cannot be recovered by regenerating it; preserve those
separately. The xtool target links to the native Swift files, so the checkout
must support symlinks.

Then build:

```bash
npx --no-install xtool-ios debug
npx --no-install xtool-ios debug --ipa
npx --no-install xtool-ios release --ipa
```

If an AppImage cannot mount because FUSE is unavailable, prefix the command with
`APPIMAGE_EXTRACT_AND_RUN=1`. The CLI creates the Git-ignored `xtool-ios/`
project when needed, including its Swift package, configuration, metadata and
links to the native Swift sources. It runs `npm run build` (which uses this
app's production configuration by default),
uses `cap copy ios` to update the existing native `public` directory and
Capacitor configuration, checks discovered iOS plugin packages and classes,
and runs xtool. Use `--skip-web-build` if the web assets are already built.
It does not create the native project or run `cap sync`. Instead,
it uses Capacitor's package-generation helpers to update the generated
`CapApp-SPM/Package.swift` and create plugin manifests with links to installed
plugin package files; it does not change `node_modules` or copy native plugin
source. Adding or removing an installed Capacitor iOS plugin updates the Swift
package on the next build.
Before changing the package manifest it saves a backup under
`xtool-ios/xtool/capapp-spm-backup-*`. The Xcode project, Swift sources and
asset catalog are not replaced. The setup uses Capacitor CLI 9.2.0 internals and
must be reviewed when upgrading the CLI. Cordova plugins, plugins without a
compatible Swift package, and conflicting generated wrappers are rejected
rather than silently omitted or overwritten. A discovered plugin may still
depend on frameworks, build tools, resources, or capabilities unsupported by
xtool; compilation and device behavior must be verified for each plugin. If an
updated plugin leaves stale files in its generated wrapper, the CLI stops
and identifies the wrapper for review.
Generated project inputs are checked against `xtool-ios/.generated-files.json`
before they are updated; custom or unrecognized files are not overwritten. Make
native changes in the Capacitor project rather than editing generated xtool
files. You can delete `xtool-ios/` and regenerate it, but doing so also removes
its build outputs, logs and manifest backups.

To run the tool's regression tests, use `npm ci && npm test` in
`mobile/xtool-ios/`.

Output and the per-configuration build log are under `xtool-ios/xtool/`.
IPA builds also save `<product-name>-debug.ipa` or `<product-name>-release.ipa`;
xtool's `<product-name>.ipa` is overwritten by the next IPA build. The product
name comes from the selected Xcode configuration's `PRODUCT_NAME`; the display
name is taken separately from the native Info.plist.
xtool copies `public`, `capacitor.config.json`, and `config.xml` into the app
bundle root, where Capacitor expects them. Capacitor's own resources remain in
its Swift package resource bundle. xtool also copies the generated
app icon PNG directly into the app bundle and sets `CFBundleIconFile`,
without compiling the asset catalog. Icon display on an iOS device has not
been verified. No storyboard is compiled: the Linux target uses an empty launch
screen, and the generated splash assets remain available to Xcode but are not
included in the xtool IPA. The generated xtool metadata uses the selected
Debug or Release Xcode settings and the native Info.plist, including its
permissions and URL schemes. It replaces the launch storyboard with an empty
launch screen and lets xtool supply bundle and executable identifiers. The
CLI rejects unsupported xcconfig-based settings, `INFOPLIST_KEY_*` settings,
entitlements, unresolved build variables, and a mismatch between the Xcode
bundle ID and Capacitor app ID. Additional capabilities, including universal
links, require separate xtool support and device validation.

The four Capacitor plugins currently declared in this project contain Swift and
Objective-C source rather than third-party binary targets. They still require
Apple iOS SDK frameworks such as UIKit and WebKit; a Linux Swift compiler alone
is not enough. Additional plugins may have different requirements.

### Testing on an iPhone

An unsigned IPA cannot be installed directly. xtool documents signing with a
free Apple Account for personal-device testing, but **signing and installation
have not been verified for this app**. A paid Apple Developer Program account
is needed for distribution through services such as TestFlight.

1. Connect and unlock the iPhone over USB, and tap **Trust** if prompted. Linux
   needs `usbmuxd`; see [xtool's Linux setup guide](https://github.com/xtool-org/xtool/blob/2.0.0-beta.4/Documentation/xtool.docc/Installation-Linux.md).
   Check detection with:

   ```bash
   APPIMAGE_EXTRACT_AND_RUN=1 xtool devices --usb --no-wait
   ```

2. Check the existing login with `APPIMAGE_EXTRACT_AND_RUN=1 xtool auth status`.
   If needed, log in and select your personal team:

   ```bash
   APPIMAGE_EXTRACT_AND_RUN=1 xtool auth login --mode password
   ```

   Enter your Apple Account password and two-factor code only at xtool's
   interactive prompts, not as command-line arguments. Password authentication
   uses private Apple APIs; xtool reports using a third-party service for
   device-identification data. Review its documentation and account-security
   implications before proceeding. Login replaces any existing xtool session.

3. From `mobile/ionic/`, build and install:

   ```bash
   APPIMAGE_EXTRACT_AND_RUN=1 npx --no-install xtool-ios debug --ipa
   APPIMAGE_EXTRACT_AND_RUN=1 xtool install --usb xtool-ios/xtool/App-debug.ipa
   ```

   Use the IPA path printed by the build if the Xcode product name differs.
   xtool attempts to register the device, provision and sign a temporary copy,
   then install it; the input IPA remains unchanged. Review any request to
   revoke existing certificates carefully.

4. If prompted, enable **Developer Mode** in the iPhone's **Settings → Privacy
   & Security**, and trust the developer under **Settings → General → VPN &
   Device Management**.

Free-account provisioning profiles [expire after seven days](https://developer.apple.com/help/account/basics/about-your-developer-account);
rebuild and reinstall after expiration. To request a separately signed IPA,
use `npx --no-install xtool-ios debug --ipa --sign` after configuring xtool;
verify signing and provisioning before relying on it.

The original local script produced debug and release IPAs for this app. The
standalone package also produced debug and release IPAs for a separate
Capacitor test app. No iOS device was
available: launching the web view, URL and universal
link delivery, HTTP, App, Haptics, Keyboard, and StatusBar behavior remain
untested. Compilation or class-symbol presence does not establish runtime
compatibility. The Angular build also warns that iOS Safari 16.1–16.7 is outside
its supported browser range despite the native iOS 16 deployment target.

## Environment Configuration

[environment.ts](src/environments/environment.ts) is used for development; production builds replace it with [environment.prod.ts](src/environments/environment.prod.ts). Both configure an AI base URL for each backend; the assistant appends `/status` and `/chat`. Development uses relative `/api/...` and `/image` paths through the dev-server proxy. Production uses `https://showcase.draaisma.tech` for product APIs, AI, and images.

On Android, the bundled Capacitor HTTP plugin is enabled in [capacitor.config.ts](capacitor.config.ts) so API requests use native networking rather than depending on WebView CORS access. Sync the Capacitor project after changing this configuration and test on a device. A production web build running in a browser still requires cross-origin access to be allowed by the server.

## Android APK

The Angular storefront provides a download link for the debug APK; see [Docker Debug APK Download](#docker-debug-apk-download) and [Kubernetes Deployment](#kubernetes-deployment). [capacitor.config.ts](capacitor.config.ts) still contains the starter app identity; choose the final app ID and name before preparing a release.

Install Android Studio and its required Android SDK and Java tooling. If Android support has not yet been added to the checkout, run these commands from `mobile/ionic/`:

```bash
npx cap add android
```

The icon and splash source images are in [src/assets/](src/assets/). After adding the Android project, and whenever these images change, generate the native resources:

```bash
npx capacitor-assets generate --android --assetPath src/assets
```

The generator normally looks in the project-root `assets/` or `resources/` directory, not `src/assets/`. It replaces the generated Android icon and splash resources in `android/app/src/main/res/`.

Build and sync the Android project:

```bash
npm run build
npx cap sync android
npm run android:version
npx cap open android
```

The version command copies `version` and `androidVersionCode` from `package.json` into the generated Android project. Run it after adding or regenerating the project and after changing either value; increment the Android version code for each distributed update. The Docker APK build runs it automatically.

After initial setup, rebuild the web app and run `npx cap sync android` whenever the web assets or native dependencies change. Rebuild and reinstall the APK after changing native resources. Android 12 and later use a system splash screen, which may briefly show the app icon instead of the full splash image.

Once the production endpoints and app identity are tested on Android, use Android Studio to generate a signed release APK. Keep the signing key and credentials outside the repository and securely backed up; the same signing identity is needed for app updates. Release distribution is separate from the debug download below.

## Docker Debug APK Download

The [Dockerfile](Dockerfile) generates an Android project, builds the production web assets and a debug APK, and serves the APK from an Nginx container. The generated APK uses the production API and image URLs. From the Showcase repository root:

```bash
docker compose -f infrastructure/development/docker/docker-compose.yml up --build ionic-apk
```

The service is available locally at <http://localhost:8087/download/showcase-debug.apk>. With the Angular container running, its download link goes through <http://localhost:4200/download/showcase-debug.apk>. The Angular development server also proxies `/download/` to port `8087`. Set `IONIC_APK_PORT` to change the Compose host port; update Angular's development proxy accordingly if it is changed.

This is a **debug** build, not a signed release suitable for production distribution. A new container build may use a different debug signing key, so installing an update over an earlier APK may fail. Uninstalling the earlier app removes its local data. Use a securely managed release signing key for distributable releases.

### Installing on an Android device

The debug APK is signed automatically with a debug key; no developer account is
needed for personal testing.

1. Download the APK on the Android device using a deployed storefront link or
   an available deployment URL below. The local Docker service listens only on
   the computer's localhost; to use it, download the APK on the computer and
   transfer it to the device, or install it over USB as described below.
2. Open the downloaded APK from the browser or Downloads app. If prompted, allow
   that app to install unknown apps in Android settings, then confirm the
   installation. You can turn that permission off afterward. Settings and
   prompts vary by device; review any Play Protect warning before proceeding.
3. Open the installed app. It uses the production API and image URLs.

Alternatively, install from a computer with Android SDK Platform Tools:

1. Enable Developer options and USB debugging on the device, connect it via
   USB, unlock it, and approve the computer's debugging authorization.
2. Download the APK to the computer, then run:

   ```bash
   adb devices
   adb install -r ~/Downloads/showcase-debug.apk
   ```

   Confirm the device appears as `device` in the first command and adjust the
   APK path if needed. The `-r` option updates an existing installation when
   its signing key is compatible. If the keys differ, uninstalling the old app
   permits installation but deletes its local data.

## Kubernetes Deployment

The [mobile GitLab pipeline](../.gitlab-ci.yml) includes Auto DevOps, runs unit tests and lint, builds the APK image, and deploys an internal `ionic-apk` Service on port `80`. Custom build and deployment jobs replace the template's default build and deployment jobs; container scanning targets the APK service image. The default branch deploys to `staging-showcase` automatically; `production_ionic_apk` manually promotes the same image to `showcase` after staging succeeds. The existing frontend Nginx proxy forwards `/download/` to this Service. Deploy the frontend as well; the download link returns an error until the APK Service is available.

Enable the mobile project's GitLab Container Registry and Kubernetes agent access. The pipeline uses GitLab's `CI_REGISTRY_USER` and `CI_REGISTRY_PASSWORD` to push and pull the image.

**Image-pull limitation:** `CI_REGISTRY_PASSWORD` expires when its job ends, but Kubernetes retains it in the `ionic-apk-registry` Secret. Replacement pods may fail to pull the private image after that, for example on a new node. Reliable pulls require changing the deployment job to use a long-lived registry deploy token with `read_registry` access; the current job recreates the Secret with its short-lived credentials on every deployment.

Both deployments serve the **debug** APK described above; a production deployment here does not turn it into a release-signed APK.

The download paths are <https://staging-showcase.draaisma.tech/download/showcase-debug.apk> and <https://showcase.draaisma.tech/download/showcase-debug.apk>, provided the frontend and APK Service are deployed and available.
