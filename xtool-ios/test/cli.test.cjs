const assert = require('node:assert/strict');
const { spawnSync, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const tool = path.resolve(__dirname, '..');
const bin = path.join(tool, 'bin/xtool-ios');

test('npm package contains the standalone CLI and excludes test fixtures', () => {
  const result = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: tool, encoding: 'utf8',
  }));
  const files = result[0].files.map((file) => file.path);
  for (const file of ['package.json', 'README.md', 'bin/xtool-ios', 'lib/project.cjs', 'lib/prepare.cjs', 'lib/generate.cjs']) {
    assert.ok(files.includes(file), file);
  }
  assert.ok(files.every((file) => !file.startsWith('test/')));
});

test('CLI prepares a separate project, follows its paths, and discovers plugins', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xtool-ios-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const modules = path.join(root, 'node_modules');
  fs.mkdirSync(modules);
  for (const name of fs.readdirSync(path.join(tool, 'node_modules'))) {
    if (name !== '.bin') fs.symlinkSync(path.join(tool, 'node_modules', name), path.join(modules, name));
  }
  fs.mkdirSync(path.join(modules, '.bin'));
  fs.symlinkSync(bin, path.join(modules, '.bin/xtool-ios'));
  fs.symlinkSync(path.join(tool, 'node_modules/@capacitor/cli/bin/capacitor'), path.join(modules, '.bin/cap'));
  const appPackage = {
    name: 'independent-app', version: '1.0.0', private: true,
    scripts: { build: 'node build.cjs' },
    dependencies: { '@capacitor/core': '9.2.0', '@capacitor/ios': '9.2.0', '@capacitor/app': '9.0.2' },
    devDependencies: { '@capacitor/cli': '9.2.0' },
  };
  const writePackage = () => fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify(appPackage));
  writePackage();
  fs.writeFileSync(path.join(root, 'capacitor.config.json'), JSON.stringify({
    appId: 'com.example.independent', appName: 'Independent', webDir: 'dist/web',
    ios: { path: 'native ios' },
  }));
  fs.writeFileSync(path.join(root, 'build.cjs'),
    "const fs=require('node:fs');fs.mkdirSync('dist/web',{recursive:true});fs.writeFileSync('dist/web/index.html','<html>independent</html>');\n");
  execFileSync(path.join(modules, '.bin/cap'), ['add', 'ios', '--packagemanager', 'SPM'], { cwd: root });
  const native = path.join(root, 'native ios/App');
  const nativeSource = path.join(native, 'App/App.swift');
  const originalNative = fs.readFileSync(nativeSource);
  const pluginManifest = path.join(tool, 'node_modules/@capacitor/app/Package.swift');
  const originalPlugin = fs.readFileSync(pluginManifest);
  const iconDir = path.join(native, 'App/Assets.xcassets/AppIcon.appiconset');
  const catalogPath = path.join(iconDir, 'Contents.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const icon = catalog.images.find((item) => item.size === '1024x1024' && item.filename);
  assert.ok(icon);
  fs.renameSync(path.join(iconDir, icon.filename), path.join(iconDir, 'custom-icon.png'));
  icon.filename = 'custom-icon.png';
  fs.writeFileSync(catalogPath, JSON.stringify(catalog));

  const fakeBin = path.join(root, 'fake-bin');
  fs.mkdirSync(fakeBin);
  fs.writeFileSync(path.join(fakeBin, 'swift'), '#!/bin/sh\necho "Swift fixture"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(fakeBin, 'xtool'), `#!/bin/sh
if [ "$1" = "--version" ]; then echo "xtool 2.0.0-beta.4"; exit; fi
printf '%s\\n' "$@" > xtool-arguments.txt
name=$(node -p "require('./.generated-files.json').productName")
mkdir -p xtool
printf 'fixture' > "xtool/$name.ipa"
`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${fakeBin}${path.delimiter}${process.env.PATH}` };
  const run = (...args) => spawnSync(path.join(modules, '.bin/xtool-ios'), args, {
    cwd: root, env, encoding: 'utf8',
  });
  let result = run('debug', '--ipa');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(fs.existsSync(path.join(root, 'xtool-ios/xtool/App-debug.ipa')));
  const yaml = fs.readFileSync(path.join(root, 'xtool-ios/xtool.yml'), 'utf8');
  assert.match(yaml, /native ios\/App\/App\/Assets\.xcassets\/AppIcon\.appiconset\/custom-icon\.png/);
  assert.match(yaml, /native ios\/App\/App\/public/);
  assert.equal(fs.realpathSync(path.join(root, 'xtool-ios/Sources/App/App.swift')), path.join(native, 'App/App.swift'));
  const nativeManifest = path.join(native, 'CapApp-SPM/Package.swift');
  assert.match(fs.readFileSync(nativeManifest, 'utf8'), /name: "CapacitorApp", package: "CapacitorApp"/);

  const plugin = path.join(modules, 'independent-plugin');
  fs.mkdirSync(path.join(plugin, 'ios'), { recursive: true });
  fs.writeFileSync(path.join(plugin, 'package.json'), JSON.stringify({
    name: 'independent-plugin', version: '1.0.0', capacitor: { ios: { src: 'ios' } },
  }));
  fs.writeFileSync(path.join(plugin, 'ios/IndependentPlugin.swift'), '@objc(IndependentPlugin) class IndependentPlugin {}\n');
  fs.writeFileSync(path.join(plugin, 'Package.swift'), `// swift-tools-version: 5.9
import PackageDescription
let package = Package(name: "IndependentPlugin", dependencies: [
    .package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")
], targets: [.target(name: "IndependentPlugin", dependencies: [
    .product(name: "Capacitor", package: "capacitor")
], path: "ios")])
`);
  appPackage.dependencies['independent-plugin'] = '1.0.0';
  writePackage();
  fs.writeFileSync(path.join(root, 'build.cjs'), "throw new Error('web build should have been skipped');\n");
  result = run('release', '--ipa', '--sign', '--skip-web-build');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(fs.readFileSync(nativeManifest, 'utf8'), /name: "IndependentPlugin", package: "IndependentPlugin"/);
  const capConfig = JSON.parse(fs.readFileSync(path.join(native, 'App/capacitor.config.json'), 'utf8'));
  assert.ok(capConfig.packageClassList.includes('IndependentPlugin'));
  assert.ok(fs.existsSync(path.join(root, 'xtool-ios/xtool/App-release.ipa')));
  assert.match(fs.readFileSync(path.join(root, 'xtool-ios/xtool-arguments.txt'), 'utf8'), /--sign/);

  delete appPackage.dependencies['independent-plugin'];
  writePackage();
  result = run('debug', '--skip-web-build');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.doesNotMatch(fs.readFileSync(nativeManifest, 'utf8'), /IndependentPlugin/);
  assert.deepEqual(fs.readFileSync(nativeSource), originalNative);
  assert.deepEqual(fs.readFileSync(pluginManifest), originalPlugin);

  const noSpm = path.join(modules, 'no-spm-plugin');
  fs.mkdirSync(path.join(noSpm, 'ios'), { recursive: true });
  fs.writeFileSync(path.join(noSpm, 'package.json'), JSON.stringify({
    name: 'no-spm-plugin', version: '1.0.0', capacitor: { ios: { src: 'ios' } },
  }));
  appPackage.dependencies['no-spm-plugin'] = '1.0.0';
  writePackage();
  result = run('debug', '--skip-web-build');
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /no-spm-plugin has no Swift Package\.swift/);
  delete appPackage.dependencies['no-spm-plugin'];
  writePackage();

  const generatedInfo = path.join(root, 'xtool-ios/Info.plist');
  fs.appendFileSync(generatedInfo, '\n<!-- user change -->\n');
  result = run('debug', '--skip-web-build');
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, /Refusing to overwrite modified or unrecognized file/);
  assert.match(fs.readFileSync(generatedInfo, 'utf8'), /user change/);
});
