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

## Architecture

The home page uses Angular signals for catalogue, filter, and cart state. Angular `HttpClient` loads products from the selected backend. Cart contents and selected categories are stored locally rather than sent to the backend.

During browser development, the Angular dev server proxies API and image requests:

```text
Ionic app
  ├── /api/{springboot|quarkus|micronaut|django|fast|aspnet|nestjs}/products
  │     └── development proxy → selected API → PostgreSQL
  └── /image/ → development proxy → Garage
```

The Android app will need a reachable server for these routes; the development proxy is not included in an APK.

## Features

- Select Spring Boot, Quarkus, Micronaut, Django, FastAPI, ASP.NET Core, or NestJS and refresh the catalogue.
- Browse product images, prices, ratings, review counts, and expandable descriptions.
- Search by title and filter by category.
- Add products to the cart, adjust quantities, remove items, and undo the most recent removal.
- See loading, empty, and error states.

## Project Structure

```text
src/
├── app/
│   ├── app.routes.ts          # Home route
│   └── home/                  # Catalogue, backend selection, and cart
├── environments/              # API and image paths for each build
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

**Prerequisites:** Node.js 24, npm 11, and at least one running backend API. Spring Boot is selected by default. The APIs require PostgreSQL; Garage and its importer are needed for product images.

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

The development proxy forwards the seven backend paths to ports `8080` through `8086` respectively, and `/image/` to Garage on port `3902`. See [proxy.conf.json](proxy.conf.json) for the mappings.

## Running Tests

Run these commands from `mobile/ionic/`:

```bash
npm run test:unit
npm run test:e2e
npm run lint
```

`npm test` runs both unit and end-to-end tests. Playwright starts its own development server on port `4311`; install its Chromium browser with `npx playwright install chromium` if it is missing. The end-to-end configuration is in [playwright.config.ts](playwright.config.ts).

## Building for Production

```bash
npm run build
```

The web build is written to `www/`. This command does **not** produce an APK.

## Environment Configuration

[environment.ts](src/environments/environment.ts) is used for development; production builds replace it with [environment.prod.ts](src/environments/environment.prod.ts). Both currently use relative `/api/...` product paths and `/image` for images. The dev-server proxy handles those paths only while serving the app locally.

For an Android build, configure the production product URLs and image base URL to point to a reachable HTTPS server that routes to the APIs and image service. Ensure that server permits requests from the Capacitor WebView origin and test on a device. A device's `localhost` is not the development computer, and the browser development proxy is not available in the packaged app.

## Android APK

APK distribution through a download link is planned, but no Android project, APK, or download link is currently provided. [capacitor.config.ts](capacitor.config.ts) still contains the starter app identity; choose the final app ID and name before preparing a release.

To prepare Android support, install Android Studio and its required Android SDK and Java tooling, then, from `mobile/ionic/`:

```bash
npm install @capacitor/android@^9
npx cap add android
npm run build
npx cap sync android
npx cap open android
```

These setup commands add an Android dependency and native project to the working tree. After initial setup, rebuild the web app and run `npx cap sync android` whenever the web assets or native dependencies change.

Once the production endpoints and app identity are configured and tested on Android, use Android Studio to generate a signed release APK. Keep the signing key and credentials outside the repository and securely backed up; the same signing identity is needed for app updates. Publishing the APK and adding its download link are separate future steps.
