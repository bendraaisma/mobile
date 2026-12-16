import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./set-android-version.mjs', import.meta.url));

function createProject(t, gradle) {
  const directory = mkdtempSync(join(tmpdir(), 'ionic-android-version-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'android', 'app'), { recursive: true });
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ version: '1.2.0', androidVersionCode: 2 }));
  writeFileSync(join(directory, 'android', 'app', 'build.gradle'), gradle);
  return directory;
}

test('updates generated Android version metadata without changing other settings', (t) => {
  const original = 'defaultConfig {\n    versionCode 1\n    versionName "1.0"\n    minSdkVersion 24\n}\n';
  const directory = createProject(t, original);

  execFileSync(process.execPath, [script], { cwd: directory });

  assert.equal(
    readFileSync(join(directory, 'android', 'app', 'build.gradle'), 'utf8'),
    'defaultConfig {\n    versionCode 2\n    versionName "1.2.0"\n    minSdkVersion 24\n}\n',
  );
});

test('fails without modifying Gradle when a version setting is missing', (t) => {
  const original = 'defaultConfig {\n    versionCode 1\n}\n';
  const directory = createProject(t, original);

  const result = spawnSync(process.execPath, [script], { cwd: directory, encoding: 'utf8' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Expected exactly one versionName setting/);
  assert.equal(readFileSync(join(directory, 'android', 'app', 'build.gradle'), 'utf8'), original);
});
