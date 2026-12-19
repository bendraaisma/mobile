const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const path = require('node:path');
const { loadProject } = require('./project.cjs');

const hash = (content) => createHash('sha256').update(content).digest('hex');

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

async function templateManifest(config) {
  const tar = createRequire(path.join(config.cli.rootDir, 'package.json'))('tar');
  let contents;
  await tar.t({
    file: config.cli.assets.ios.platformTemplateArchiveAbs,
    onentry(entry) {
      if (entry.path === 'App/CapApp-SPM/Package.swift') contents = entry.text();
    },
  });
  if (!contents) throw new Error('Capacitor iOS template has no CapApp-SPM/Package.swift.');
  return contents;
}

async function main() {
  const mode = process.argv[2];
  if (process.argv.length > 3 || (mode && !['--check', '--check-classes'].includes(mode))) {
    throw new Error('Invalid plugin preparation command.');
  }
  const { config, cli, iosPackage } = await loadProject();
  const { getIOSPlugins, getMajoriOSVersion } = cli('./dist/ios/common.js');
  const { getPlugins, getPluginType } = cli('./dist/plugin.js');
  const { generatePackageText } = cli('./dist/util/spm.js');
  const { getPluginFiles, findPluginClasses } = cli('./dist/util/iosplugin.js');
  const {
    resolveCapacitorPackagePath,
    rewriteCapacitorDependency,
    patchPackageSwiftDeploymentTarget,
  } = cli('./dist/util/capacitor-package.js');
  const plugins = await getIOSPlugins(await getPlugins(config, 'ios'));
  const unsupported = plugins.filter((plugin) => getPluginType(plugin, 'ios') !== 0);
  if (config.app.forceCordova || unsupported.length) {
    const reason = unsupported.map((plugin) => plugin.id).join(', ') || 'forceCordova is enabled';
    throw new Error(`Cordova iOS plugins are not supported: ${reason}.`);
  }
  if (Object.keys(config.app.extConfig.experimental?.ios?.spm ?? {}).length) {
    throw new Error('Custom iOS SwiftPM options require manual review before xtool preparation.');
  }
  if (new Set(plugins.map((plugin) => plugin.name.toLowerCase())).size !== plugins.length) {
    throw new Error('Multiple iOS plugins resolve to the same Swift package name.');
  }
  if (mode === '--check-classes') {
    const capConfig = JSON.parse(await fs.readFile(path.join(config.ios.nativeTargetDirAbs, 'capacitor.config.json'), 'utf8'));
    const expected = (await findPluginClasses(await getPluginFiles(plugins))).sort();
    const actual = capConfig.packageClassList;
    if (!Array.isArray(actual) || JSON.stringify([...actual].sort()) !== JSON.stringify(expected)) {
      throw new Error('Generated Capacitor iOS plugin classes do not match the discovered plugins.');
    }
    return;
  }

  const packageDir = path.join(config.ios.nativeProjectDirAbs, 'CapApp-SPM');
  const packageFile = path.join(packageDir, 'Package.swift');
  const wrapperDir = path.join(packageDir, 'xtool-plugins');
  const statePath = path.join(wrapperDir, '.generated-state.json');
  const originalPackage = await fs.readFile(packageFile, 'utf8');
  if (!originalPackage.includes('// DO NOT MODIFY THIS FILE - managed by Capacitor CLI commands')) {
    throw new Error('CapApp-SPM/Package.swift is not a Capacitor-managed manifest; refusing to replace it.');
  }
  const capacitorLink = path.join(packageDir, 'symlinks/capacitor-ios');
  const link = await optionalStat(capacitorLink);
  if (link && (!link.isSymbolicLink() ||
      await fs.realpath(capacitorLink) !== await fs.realpath(path.dirname(iosPackage)))) {
    throw new Error('Existing capacitor-ios dependency is not the installed package; refusing to replace it.');
  }
  if (mode === '--check' && !link) throw new Error('The Capacitor Swift package link is missing.');
  const capacitorPath = await resolveCapacitorPackagePath(config);
  const deploymentTarget = getMajoriOSVersion(config);
  const wrappers = plugins.map((plugin) => ({ ...plugin, rootPath: path.join(wrapperDir, plugin.name) }));
  const packageText = await generatePackageText(config, wrappers);
  const stateStat = await optionalStat(statePath);
  if (stateStat && !stateStat.isFile()) throw new Error(`Generated plugin state is not a regular file: ${statePath}`);
  const savedState = await optionalRead(statePath);
  const state = savedState === undefined ? { version: 1, wrappers: {} } : JSON.parse(savedState);
  if (state.version !== 1 || !state.wrappers || typeof state.wrappers !== 'object' || Array.isArray(state.wrappers)) {
    throw new Error(`Invalid generated plugin package state: ${statePath}`);
  }
  if (mode === '--check' && packageText !== originalPackage) {
    throw new Error('CapApp-SPM/Package.swift does not match the discovered iOS plugins.');
  }
  if (packageText !== originalPackage) {
    const syncedPackage = await generatePackageText(config, plugins);
    const previousWrappers = [...originalPackage.matchAll(
      /\.package\(name: "([^"]+)", path: "\.\.\/CapApp-SPM\/xtool-plugins\/([^"]+)"\)/g,
    )].map((match) => {
      if (match[1] !== match[2] || !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(match[1])) {
        throw new Error('Cannot safely identify a previously generated plugin package.');
      }
      return { id: match[1], name: match[1], rootPath: path.join(wrapperDir, match[1]), ios: { name: match[1], type: 0 } };
    });
    const previousPackage = await generatePackageText(config, previousWrappers);
    if (hash(originalPackage) !== state.manifest && originalPackage !== previousPackage &&
        originalPackage !== syncedPackage && originalPackage !== await templateManifest(config)) {
      throw new Error('CapApp-SPM/Package.swift differs from Capacitor-generated versions; refusing to replace it.');
    }
  }

  const plans = [];
  for (let i = 0; i < plugins.length; i++) {
    const plugin = plugins[i];
    const wrapper = wrappers[i].rootPath;
    let original;
    try {
      original = await fs.readFile(path.join(plugin.rootPath, 'Package.swift'), 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error(`${plugin.id} has no Swift Package.swift; cannot include it.`);
      throw error;
    }
    const rewritten = rewriteCapacitorDependency(original, capacitorPath, wrapper);
    if (!rewritten.includes('.package(name: "capacitor-ios"') || !rewritten.includes('package: "capacitor-ios"')) {
      throw new Error(`Cannot safely adapt ${plugin.id}'s Swift package.`);
    }
    const manifest = patchPackageSwiftDeploymentTarget(rewritten, deploymentTarget).content;
    const wrapperStat = await optionalStat(wrapper);
    const manifestStat = await optionalStat(path.join(wrapper, 'Package.swift'));
    if ((wrapperStat && !wrapperStat.isDirectory()) || (manifestStat && !manifestStat.isFile())) {
      throw new Error(`Existing package for ${plugin.id} is not a regular directory and manifest.`);
    }
    const existing = await optionalRead(path.join(wrapper, 'Package.swift'));
    if (wrapperStat && existing === undefined) throw new Error(`Existing package for ${plugin.id} has no manifest.`);
    if ((mode === '--check' && existing !== manifest) ||
        (existing !== undefined && existing !== manifest && hash(existing) !== state.wrappers[plugin.name])) {
      throw new Error(`Existing package for ${plugin.id} differs; refusing to overwrite it.`);
    }
    const sourceNames = (await fs.readdir(plugin.rootPath)).filter((name) => name !== 'Package.swift');
    if (wrapperStat && (await fs.readdir(wrapper))
      .some((name) => name !== 'Package.swift' && !sourceNames.includes(name))) {
      throw new Error(`Existing package for ${plugin.id} contains stale or unrecognized files; review it before proceeding.`);
    }
    const links = sourceNames
      .map((name) => ({ source: path.join(plugin.rootPath, name), target: path.join(wrapper, name) }));
    for (const { source, target } of links) {
      const stat = await optionalStat(target);
      if ((mode === '--check' && !stat) ||
          (stat && (!stat.isSymbolicLink() || await fs.realpath(target) !== await fs.realpath(source)))) {
        throw new Error(`Existing package for ${plugin.id} has a missing or conflicting link: ${target}.`);
      }
    }
    plans.push({ plugin, wrapper, manifest, links });
  }
  if (mode === '--check') return;

  await fs.mkdir(wrapperDir, { recursive: true });
  for (const { plugin, wrapper, manifest, links } of plans) {
    await fs.mkdir(wrapper, { recursive: true });
    for (const { source, target } of links) {
      try {
        await fs.symlink(path.relative(wrapper, source), target);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    await fs.writeFile(path.join(wrapper, 'Package.swift'), manifest);
    state.wrappers[plugin.name] = hash(manifest);
  }
  if (packageText !== originalPackage) {
    const backups = path.join(config.app.rootDir, 'xtool-ios/xtool');
    await fs.mkdir(backups, { recursive: true });
    const backup = await fs.mkdtemp(path.join(backups, 'capapp-spm-backup-'));
    await fs.writeFile(path.join(backup, 'Package.swift'), originalPackage, { flag: 'wx' });
    await fs.writeFile(packageFile, packageText);
    console.log(`Updated CapApp-SPM/Package.swift; previous manifest saved in ${backup}.`);
  }
  state.manifest = hash(packageText);
  await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`);
  console.log('Prepared source-linked plugin packages without modifying node_modules.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
