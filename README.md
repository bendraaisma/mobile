# Showcase Mobile

The Showcase mobile app is an Ionic and Angular product catalogue. Like the browser storefront, it lets users select a backend, browse and filter products, and manage a shopping cart.

The app's development, testing, and Android packaging information is in [ionic/README.md](ionic/README.md).

## Local development

The app can be run in a browser using the Ionic project's Angular development server. The backend APIs require PostgreSQL; Garage and its image importer are also needed to display product images. See the [Ionic README](ionic/README.md) for setup.

## Android distribution

The Compose stack builds a debug APK download service, linked from the Angular storefront. See the [Ionic README](ionic/README.md#docker-debug-apk-download) for local use and the limitations of debug builds; release distribution requires separate signing and deployment.

The [GitLab pipeline](.gitlab-ci.yml) deploys the debug APK service to staging automatically and to production manually. See [Kubernetes deployment](ionic/README.md#kubernetes-deployment) for registry and cluster prerequisites.
