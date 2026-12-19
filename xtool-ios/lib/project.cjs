const fs = require('node:fs/promises');
const { createRequire } = require('node:module');
const path = require('node:path');

const root = process.cwd();
const projectRequire = createRequire(path.join(root, 'package.json'));

function packagePath(name) {
  try {
    return projectRequire.resolve(`${name}/package.json`);
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') {
      throw new Error(`Missing ${name}; install the application's npm dependencies first.`);
    }
    throw error;
  }
}

function cliRequire() {
  const file = packagePath('@capacitor/cli');
  const metadata = projectRequire(file);
  if (metadata.version !== '9.2.0') throw new Error('Capacitor CLI 9.2.0 is required.');
  return createRequire(file);
}

async function loadProject() {
  const cli = cliRequire();
  const iosPackage = packagePath('@capacitor/ios');
  if (projectRequire(iosPackage).version !== '9.2.0') throw new Error('@capacitor/ios 9.2.0 is required.');
  const { loadConfig } = cli('./dist/config.js');
  const config = await loadConfig();
  return { root, cli, config, iosPackage };
}

async function findIcon(config) {
  const xcode = cliRequire()('xcode');
  const project = xcode.project(path.join(config.ios.nativeXcodeProjDirAbs, 'project.pbxproj'));
  project.parseSync();
  const targets = Object.values(project.hash.project.objects.PBXNativeTarget)
    .filter((target) => typeof target === 'object' && target.name === 'App');
  if (targets.length !== 1) throw new Error('Expected one App target in the Capacitor Xcode project.');
  const list = project.hash.project.objects.XCConfigurationList[targets[0].buildConfigurationList];
  const configs = list.buildConfigurations.map((item) => project.hash.project.objects.XCBuildConfiguration[item.value]);
  const names = new Set(configs.map((item) => item.buildSettings.ASSETCATALOG_COMPILER_APPICON_NAME || 'AppIcon'));
  if (names.size !== 1) throw new Error('Different Xcode app icon catalogs per configuration are not supported.');
  const name = [...names][0].replace(/^"|"$/g, '');
  if (!/^[\w.-]+$/.test(name) || name === '.' || name === '..') throw new Error('Invalid Xcode app icon name.');
  const iconDir = path.join(config.ios.nativeTargetDirAbs, 'Assets.xcassets', `${name}.appiconset`);
  let catalog;
  try {
    catalog = JSON.parse(await fs.readFile(path.join(iconDir, 'Contents.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Missing icon catalog ${iconDir}; generate the iOS app assets first.`);
    throw error;
  }
  const icon = catalog.images?.find((image) =>
    image.idiom === 'universal' && image.size === '1024x1024' && (!image.platform || image.platform === 'ios') &&
    typeof image.filename === 'string' && path.basename(image.filename) === image.filename && image.filename.endsWith('.png'));
  if (!icon) throw new Error(`No 1024x1024 universal iOS PNG in ${iconDir}/Contents.json.`);
  const file = path.join(iconDir, icon.filename);
  await fs.access(file);
  return file;
}

async function preflight(config) {
  const files = [
    path.join(config.ios.nativeProjectDirAbs, 'CapApp-SPM/Package.swift'),
    path.join(config.ios.nativeXcodeProjDirAbs, 'project.pbxproj'),
    ...['App.swift', 'AppDelegate.swift', 'SceneDelegate.swift', 'CapacitorView.swift']
      .map((file) => path.join(config.ios.nativeTargetDirAbs, file)),
  ];
  for (const file of files) {
    try {
      await fs.access(file);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(`Missing ${file}; create a compatible Capacitor iOS SwiftPM project first.`);
      }
      throw error;
    }
  }
  await findIcon(config);
}

async function checkWeb(config) {
  const nativeWebDir = await config.ios.webDirAbs;
  const source = await fs.readFile(path.join(config.app.webDirAbs, 'index.html'));
  const copied = await fs.readFile(path.join(nativeWebDir, 'index.html'));
  if (!source.equals(copied)) throw new Error('Capacitor iOS web assets do not match the configured web output.');
  await fs.access(path.join(config.ios.nativeTargetDirAbs, 'config.xml'));
}

if (require.main === module) {
  (async () => {
    const { cli, config } = await loadProject();
    switch (process.argv[2]) {
      case 'cli': process.stdout.write(cli.resolve('./bin/capacitor')); break;
      case 'preflight': await preflight(config); break;
      case 'check-web': await checkWeb(config); break;
      default: throw new Error('Invalid project validation command.');
    }
  })().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { loadProject, findIcon };
