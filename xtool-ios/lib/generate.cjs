const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { loadProject, findIcon } = require('./project.cjs');

const sources = ['App.swift', 'AppDelegate.swift', 'SceneDelegate.swift', 'CapacitorView.swift'];
const legacyHashes = {
  'Package.swift': 'c6fcf00d50f9be967d1cedb30aab2f0bbdad7c21134c5c6b3fe1fe44c7675b3d',
  'xtool.yml': '1c7dde617f0bd3355f2a5e051f7da12e3320b551bbde6afcc1092c0021bccb58',
  'Info.plist': 'c40be8a7960a3c01f93bb429165309711999f6770e3072b4a4090951b84b772c',
};
const hash = (content) => createHash('sha256').update(content).digest('hex');
const unquote = (value) => typeof value === 'string' && value.startsWith('"') && value.endsWith('"')
  ? value.slice(1, -1) : value;

async function optionalRead(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function optionalStat(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function configurationSettings(project, configuration) {
  const objects = project.hash.project.objects;
  const app = Object.values(objects.PBXNativeTarget)
    .find((target) => typeof target === 'object' && target.name === 'App');
  const projectObject = Object.values(objects.PBXProject).find((item) => typeof item === 'object');
  if (!app || !projectObject) throw new Error('Cannot find the App target and project in the Xcode project.');
  const settingsFor = (id) => {
    const list = objects.XCConfigurationList[id];
    const config = list?.buildConfigurations
      .map((item) => objects.XCBuildConfiguration[item.value])
      .find((item) => item?.name.toLowerCase() === configuration);
    if (!config || config.baseConfigurationReference) {
      throw new Error(`Missing ${configuration} settings or unsupported xcconfig in the Xcode project.`);
    }
    return config.buildSettings;
  };
  return { ...settingsFor(projectObject.buildConfigurationList), ...settingsFor(app.buildConfigurationList), TARGET_NAME: 'App' };
}

function expand(value, settings, stack = []) {
  if (typeof value !== 'string') return value;
  return unquote(value).replace(/\$\(([^)]+)\)|\$\{([^}]+)\}/g, (_, paren, brace) => {
    const name = paren || brace;
    if (stack.includes(name) || settings[name] === undefined || typeof settings[name] === 'object') {
      throw new Error(`Cannot resolve Xcode build setting ${name}; configure it explicitly before building.`);
    }
    return String(expand(String(settings[name]), settings, [...stack, name]));
  });
}

function expandPlist(value, settings) {
  if (typeof value === 'string') return expand(value, settings);
  if (Array.isArray(value)) return value.map((item) => expandPlist(item, settings));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, expandPlist(item, settings)]));
  }
  return value;
}

async function main() {
  const configuration = process.argv[2];
  if (process.argv.length !== 3 || !['debug', 'release'].includes(configuration)) {
    throw new Error('Expected debug or release configuration.');
  }
  const { root, cli, config } = await loadProject();
  const xcode = cli('xcode');
  const plist = cli('plist');
  const native = config.ios.nativeProjectDirAbs;
  const target = config.ios.nativeTargetDirAbs;
  const output = path.join(root, 'xtool-ios');
  const statePath = path.join(output, '.generated-files.json');
  const project = xcode.project(path.join(config.ios.nativeXcodeProjDirAbs, 'project.pbxproj'));
  project.parseSync();
  const settings = configurationSettings(project, configuration);
  if (settings.CODE_SIGN_ENTITLEMENTS && expand(String(settings.CODE_SIGN_ENTITLEMENTS), settings)) {
    throw new Error('Xcode entitlements are not automatically supported; review signing and capabilities.');
  }
  if (Object.keys(settings).some((key) => key.startsWith('INFOPLIST_KEY_'))) {
    throw new Error('Xcode INFOPLIST_KEY_* settings require manual review; add metadata to Info.plist instead.');
  }
  const setting = (name) => {
    if (settings[name] === undefined) throw new Error(`Missing Xcode build setting ${name}.`);
    return String(expand(String(settings[name]), settings));
  };
  const bundleId = setting('PRODUCT_BUNDLE_IDENTIFIER');
  const deployment = setting('IPHONEOS_DEPLOYMENT_TARGET');
  const productName = setting('PRODUCT_NAME');
  if (!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(bundleId) || !/^\d+(?:\.\d+){0,2}$/.test(deployment)) {
    throw new Error('The Xcode bundle identifier or iOS deployment target is invalid.');
  }
  if (!/^[\p{L}\p{N}_][\p{L}\p{N} _.-]*$/u.test(productName)) {
    throw new Error('The Xcode product name contains characters unsupported by the xtool project.');
  }
  const capConfig = JSON.parse(await fs.readFile(path.join(target, 'capacitor.config.json'), 'utf8'));
  if (capConfig.appId !== bundleId) {
    throw new Error(`Capacitor appId ${capConfig.appId} differs from Xcode bundle ID ${bundleId}.`);
  }
  const nativeInfo = plist.parse(await fs.readFile(path.resolve(native, setting('INFOPLIST_FILE')), 'utf8'));
  for (const key of ['CFBundleExecutable', 'CFBundleIdentifier', 'CFBundleInfoDictionaryVersion',
    'CFBundleName', 'CFBundlePackageType', 'UILaunchStoryboardName']) {
    delete nativeInfo[key];
  }
  const info = expandPlist(nativeInfo, settings);
  if ('UIMainStoryboardFile' in info || 'NSMainStoryboardFile' in info) {
    throw new Error('A main storyboard is configured; this tool does not compile storyboards.');
  }
  info.UILaunchScreen = {};
  if (Array.isArray(info.UIRequiredDeviceCapabilities)) {
    info.UIRequiredDeviceCapabilities = info.UIRequiredDeviceCapabilities.filter((value) => value !== 'armv7');
    if (!info.UIRequiredDeviceCapabilities.length) delete info.UIRequiredDeviceCapabilities;
  }
  const relative = (file) => path.relative(output, file).split(path.sep).join('/');
  const swiftPath = JSON.stringify(relative(path.join(native, 'CapApp-SPM')));
  const iconPath = JSON.stringify(relative(await findIcon(config)));
  const webPath = JSON.stringify(relative(await config.ios.webDirAbs));
  const configPath = JSON.stringify(relative(path.join(target, 'capacitor.config.json')));
  const xmlPath = JSON.stringify(relative(path.join(target, 'config.xml')));
  const swiftName = JSON.stringify(productName);
  const files = {
    'Package.swift': `// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: ${swiftName},
    platforms: [.iOS("${deployment}")],
    products: [.library(name: ${swiftName}, targets: [${swiftName}])],
    dependencies: [.package(path: ${swiftPath})],
    targets: [
        .target(
            name: ${swiftName},
            dependencies: [.product(name: "CapApp-SPM", package: "CapApp-SPM")],
            swiftSettings: [.swiftLanguageMode(.v5)]
        )
    ]
)
`,
    'xtool.yml': `version: 1
bundleID: ${JSON.stringify(bundleId)}
infoPath: Info.plist
iconPath: ${iconPath}
resources:
- ${webPath}
- ${configPath}
- ${xmlPath}
`,
    'Info.plist': `${plist.build(info)}\n`,
  };
  const stateStat = await optionalStat(statePath);
  if (stateStat && !stateStat.isFile()) throw new Error(`Generated-file state is not a regular file: ${statePath}`);
  const previous = await optionalRead(statePath);
  const state = previous === undefined ? { version: 1, files: {} } : JSON.parse(previous);
  if (state.version !== 1 || !state.files || typeof state.files !== 'object' || Array.isArray(state.files)) {
    throw new Error(`Invalid generated-file state: ${statePath}`);
  }
  for (const name of Object.keys(files)) {
    const file = path.join(output, name);
    const stat = await optionalStat(file);
    if (!stat) continue;
    if (!stat.isFile()) throw new Error(`Refusing to overwrite ${file}: not a regular file.`);
    const actualHash = hash(await fs.readFile(file));
    if (actualHash !== state.files[name] && actualHash !== legacyHashes[name]) {
      throw new Error(`Refusing to overwrite modified or unrecognized file ${file}.`);
    }
  }
  const sourceDir = path.join(output, 'Sources', productName);
  for (const name of sources) {
    const file = path.join(sourceDir, name);
    const expected = path.relative(sourceDir, path.join(target, name));
    const stat = await optionalStat(file);
    if (stat && (!stat.isSymbolicLink() || await fs.readlink(file) !== expected)) {
      throw new Error(`Refusing to replace existing source ${file}.`);
    }
    await fs.access(path.join(target, name));
  }
  await fs.mkdir(sourceDir, { recursive: true });
  for (const [name, contents] of Object.entries(files)) {
    await fs.writeFile(path.join(output, name), contents);
    state.files[name] = hash(contents);
  }
  for (const name of sources) {
    const file = path.join(sourceDir, name);
    try {
      await fs.symlink(path.relative(sourceDir, path.join(target, name)), file);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  state.productName = productName;
  await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`);
  console.log(`Generated xtool project from the ${configuration} Capacitor/Xcode settings.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
