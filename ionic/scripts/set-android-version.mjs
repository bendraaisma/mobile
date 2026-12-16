import { readFileSync, writeFileSync } from 'node:fs';

const { version, androidVersionCode } = JSON.parse(readFileSync('package.json', 'utf8'));
if (
  typeof version !== 'string' ||
  !/^[0-9A-Za-z.+-]+$/.test(version) ||
  !Number.isSafeInteger(androidVersionCode) ||
  androidVersionCode < 1
) {
  throw new Error('Set a valid version and positive integer androidVersionCode in package.json.');
}

const path = 'android/app/build.gradle';
let gradle = readFileSync(path, 'utf8');

function updateSetting(name, value) {
  const pattern = new RegExp(`^([ \\t]*${name}[ \\t]+)(?:"[^"\\r\\n]*"|\\d+)([ \\t]*)$`, 'gm');
  let matches = 0;
  const updated = gradle.replace(pattern, (_, prefix, suffix) => {
    matches += 1;
    return `${prefix}${value}${suffix}`;
  });
  if (matches !== 1) {
    throw new Error(`Expected exactly one ${name} setting in ${path}; found ${matches}.`);
  }
  gradle = updated;
}

updateSetting('versionCode', androidVersionCode);
updateSetting('versionName', `"${version}"`);
writeFileSync(path, gradle);
