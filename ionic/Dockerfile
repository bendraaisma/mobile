FROM node:24-trixie AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends openjdk-21-jdk-headless curl unzip \
    && rm -rf /var/lib/apt/lists/*

ENV ANDROID_HOME=/opt/android-sdk
ENV PATH="${ANDROID_HOME}/cmdline-tools/latest/bin:${ANDROID_HOME}/platform-tools:${PATH}"

RUN mkdir -p "${ANDROID_HOME}/cmdline-tools" \
    && curl -fsSL https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip -o /tmp/android-tools.zip \
    && unzip -q /tmp/android-tools.zip -d "${ANDROID_HOME}/cmdline-tools" \
    && mv "${ANDROID_HOME}/cmdline-tools/cmdline-tools" "${ANDROID_HOME}/cmdline-tools/latest" \
    && rm /tmp/android-tools.zip \
    && yes | sdkmanager --licenses > /dev/null \
    && sdkmanager "platforms;android-37.0" "build-tools;37.0.0" "platform-tools"

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build \
    && npx cap add android \
    && npx capacitor-assets generate --android --assetPath src/assets \
    && npx cap sync android \
    && npm run android:version \
    && cd android \
    && ./gradlew --no-daemon assembleDebug

FROM nginx:alpine AS runtime
COPY download-nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/android/app/build/outputs/apk/debug/app-debug.apk /usr/share/nginx/html/download/showcase-debug.apk
EXPOSE 80
