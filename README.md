# Showcase Mobile

The Showcase mobile app is an Ionic and Angular product catalogue. Like the browser storefront, it lets users select a backend, browse and filter products, manage a shopping cart, and use the Product Assistant when the selected backend supports it.

The app's development, testing, and mobile build information is in [ionic/README.md](ionic/README.md).

## Local development

The app can be run in a browser using the Ionic project's Angular development server. The Compose backend services require PostgreSQL; Django and FastAPI also support SQLite standalone. Garage and its image importer are needed to display product images. See the [Ionic README](ionic/README.md) for setup.

## CI registry

Kaniko pushes images and cache layers to `gitlab-registry.gitlab.svc.cluster.local:5000` by default. Override `PUSH_REGISTRY` with another HTTP registry address if needed. The runner must resolve and reach this Service, and it must use the same registry and storage as `CI_REGISTRY` because scans and deployments still pull via the public address.

The internal connection uses unencrypted HTTP, exposing registry traffic and authentication tokens to the cluster network; use a trusted network or configure TLS and remove `--insecure-registry`. The runner must also reach the registry's authentication endpoint. Verify that upload and storage redirects do not send large uploads through the public proxy; GitLab's registry chart supports `registry.relativeurls` for relative upload URLs.

## Android distribution

The Compose stack builds a debug APK download service, linked from the Angular storefront. See the [Ionic README](ionic/README.md#docker-debug-apk-download) for local use and the limitations of debug builds; release distribution requires separate signing and deployment.

The [GitLab pipeline](.gitlab-ci.yml) deploys the debug APK service to staging automatically and to production manually. See [Kubernetes deployment](ionic/README.md#kubernetes-deployment) for registry and cluster prerequisites.

## iOS builds

The existing Capacitor project supports standard Xcode builds. An
[experimental xtool build](ionic/README.md#linux-ios-build-with-xtool) can
also produce IPAs on Linux using the [xtool-ios package](xtool-ios/README.md).
Signing and installation on an iPhone have not been verified. Docker and CI
currently build the Android APK only.

## SonarQube analysis

The test job publishes JUnit reports for the pipeline's Tests tab, a line coverage percentage, a Cobertura report for merge request annotations, and HTML and LCOV reports as artifacts. The pipeline analyzes Ionic as `${CI_PROJECT_PATH_SLUG}-ionic` on the default branch when Ionic or the CI configuration changes. The SonarQube job downloads the test job's LCOV report and imports it into the analysis. Analysis is non-blocking and does not wait for the quality gate. Community Build does not analyze other branches or merge requests.

Configure `SONAR_HOST_URL` and a masked, protected `SONAR_TOKEN` in GitLab CI/CD variables, available to the default branch. The token must have permission to analyze the project and, if it does not already exist, to create it. The runner must reach SonarQube and the npm registry.

## Snyk monitoring

The default-branch pipeline monitors Ionic's npm production dependencies as
`${CI_PROJECT_PATH_SLUG}-ionic`, matching SonarQube, when
Ionic or the CI configuration changes. The job is non-blocking; inspect job warnings for
failures. Configure a masked, protected `SNYK_TOKEN` GitLab CI/CD variable and optionally
`SNYK_CFG_ORG` to select the Snyk organization. The runner needs access to Snyk and npm.
The named scan can create a new project rather than rename an existing CLI project.
