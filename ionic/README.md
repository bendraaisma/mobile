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

## Kubernetes Deployment

The [mobile GitLab pipeline](../.gitlab-ci.yml) includes Auto DevOps, runs unit tests and lint, builds the APK image, and deploys an internal `ionic-apk` Service on port `80`. Custom build and deployment jobs replace the template's default build and deployment jobs; container scanning targets the APK service image. The default branch deploys to `staging-showcase` automatically; `production_ionic_apk` manually promotes the same image to `showcase` after staging succeeds. The existing frontend Nginx proxy forwards `/download/` to this Service. Deploy the frontend as well; the download link returns an error until the APK Service is available.

Enable the mobile project's GitLab Container Registry and Kubernetes agent access. The pipeline uses GitLab's `CI_REGISTRY_USER` and `CI_REGISTRY_PASSWORD` to push and pull the image.

**Image-pull limitation:** `CI_REGISTRY_PASSWORD` expires when its job ends, but Kubernetes retains it in the `ionic-apk-registry` Secret. Replacement pods may fail to pull the private image after that, for example on a new node. Reliable pulls require changing the deployment job to use a long-lived registry deploy token with `read_registry` access; the current job recreates the Secret with its short-lived credentials on every deployment.

Both deployments serve the **debug** APK described above; a production deployment here does not turn it into a release-signed APK.

The download paths are <https://staging-showcase.draaisma.tech/download/showcase-debug.apk> and <https://showcase.draaisma.tech/download/showcase-debug.apk>, provided the frontend and APK Service are deployed and available.
