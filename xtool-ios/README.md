# xtool-ios

Experimental Linux CLI for building a Capacitor iOS SwiftPM project with
[xtool](https://xtool.sh/). The existing Capacitor/Xcode project remains the
source of native app code and assets.

## Requirements

- Linux, Node.js 24 or newer, npm, Bash, `realpath` and `tee`.
- **xtool 2.0.0-beta.4**, configured with a Swift toolchain and iOS SDK.
  Swift 6.4.2 and iOS SDK 27.3 were tested; other versions are unverified.
- **@capacitor/cli 9.2.0 and @capacitor/ios 9.2.0**, installed in the app.
- A Capacitor iOS SwiftPM project based on the Capacitor 9 SwiftUI template
  (`App.swift`, `AppDelegate.swift`, `SceneDelegate.swift`, `CapacitorView.swift`).
- A generated 1024x1024 universal iOS PNG in the app's
  `Assets.xcassets/<app-icon-name>.appiconset/Contents.json`.

The app's `build` npm script should produce production web assets at the
configured `webDir`. Alternatively, build them yourself and pass
`--skip-web-build`. Native project creation and asset generation are manual.

## Use

Install this package in the app after it is published, or install a locally
packed tarball as described below:

```bash
npm install --save-dev xtool-ios
npx cap add ios --packagemanager SPM  # only when iOS has not been added
npx @capacitor/assets generate --ios # use your app's asset options
npx xtool-ios debug --ipa
npx xtool-ios release --ipa
```

Run commands from the app's root. The CLI respects Capacitor's `ios.path` and
`webDir`. It runs `npm run build`, then `cap copy ios`; it does not run
`cap sync`, create the native project, or generate icons.

```text
xtool-ios [debug|release] [--ipa] [--sign] [--adhoc] [--skip-web-build]
```

If FUSE is unavailable for an AppImage, set `APPIMAGE_EXTRACT_AND_RUN=1`.
The generated project, logs, backups and IPAs are under `xtool-ios/` in the
app root; add that directory to the app's `.gitignore`. Deleting it also
deletes those outputs and backups. IPA names use the Xcode `PRODUCT_NAME`.
An unsigned IPA is not installable on an iPhone without appropriate signing
and provisioning. Signing and device installation have not been verified.

### Personal-device testing

xtool documents signing with a free Apple Account for testing on a personal
iPhone. A paid Apple Developer Program membership is needed for distribution
through services such as TestFlight. On Linux, install `usbmuxd` as described
in [xtool's setup guide](https://github.com/xtool-org/xtool/blob/2.0.0-beta.4/Documentation/xtool.docc/Installation-Linux.md).

1. Connect and unlock the iPhone over USB, trust the computer if prompted, and
   check detection with `xtool devices --usb --no-wait`.
2. Check `xtool auth status`; if needed, run
   `xtool auth login --mode password` and select your personal team. Enter
   credentials and two-factor codes only at interactive prompts. Password
   authentication uses private Apple APIs and xtool reports using a
   third-party service for device-identification data; review its documentation
   and account-security implications. Login replaces the existing xtool session.
3. Build with `npx xtool-ios debug --ipa`, then install the IPA path printed
   by the build using `xtool install --usb <path-to-ipa>`. xtool attempts to
   register the device, provision and sign a temporary copy, and install it;
   the original IPA is unchanged. Review any certificate revocation request.
4. If prompted, enable Developer Mode and trust the developer in iPhone
   settings. Free Personal Team provisioning profiles
   [expire after seven days](https://developer.apple.com/help/account/basics/about-your-developer-account);
   rebuild and reinstall after expiration.

As noted above, set `APPIMAGE_EXTRACT_AND_RUN=1` for each command if the xtool
AppImage cannot use FUSE. To request a separately signed IPA, configure xtool
signing and pass `--sign`; verify the resulting signing and provisioning.

## Behavior and limitations

The tool dynamically discovers iOS plugins through the application's
Capacitor CLI. It prepares source-linked Swift package wrappers and updates
the generated `CapApp-SPM/Package.swift`, saving its previous contents under
`xtool-ios/xtool/capapp-spm-backup-*`. It does not edit `node_modules` or copy
plugin source. Generated files and wrappers are checked before replacement.

Not every plugin is compatible: Cordova plugins, missing Swift packages and
custom Capacitor SwiftPM options are rejected. Plugins may require Apple-only
binary frameworks, tools, resources or capabilities that xtool cannot build.
Test each plugin on a device; a successful build or an included class does not
prove runtime compatibility.

The tool requires the Capacitor `App` target and standard
`Assets.xcassets` location. Different icon catalogs per configuration,
xcconfig-based settings, `INFOPLIST_KEY_*` settings, entitlements, unresolved
Xcode settings and mismatched Capacitor/Xcode bundle identifiers are rejected.
The catalog is not compiled: its selected PNG is copied into the IPA, and icon
display has not been tested on a device. Storyboards are not compiled; the
launch screen is empty and splash assets are not included. Native app behavior,
deep links, permissions and plugin behavior require device validation.

## Development and publishing

```bash
npm ci
npm test
npm pack --dry-run
npm pack
```

Install the resulting tarball into a separate app with
`npm install --save-dev /path/to/xtool-ios-0.1.0.tgz`. No registry URL or
credentials are hardcoded. Check that the name is available and choose a
license before publishing; the initial package is marked `UNLICENSED`.

For npmjs, authenticate and run `npm publish` when ready. GitLab's npm registry
requires a package scoped to the project's root namespace: change `name` in
`package.json` to `@<root-namespace>/xtool-ios`, configure that scope's registry
and authentication using GitLab's npm registry instructions, then publish to
that registry. The executable remains `xtool-ios`. Do not commit credentials.
