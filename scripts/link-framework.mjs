import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The Hacklet checkout this script belongs to.
export const hackletRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// What the packed `hacklet` package is made of: the package itself, and the repository files its
// prepack step copies in (the kit, the Go library and the servelet templates).
const SOURCES = ['packages/hacklet', 'AGENTS.md', 'README.md', 'factory', 'go/servelet', 'scripts/package-readme.mjs'];
// Written into the target's node_modules: the fingerprint of the framework it installed. npm ci
// deletes node_modules, and with it this file.
const FRAMEWORK_STAMP = path.join('node_modules', '.hacklet-framework.json');
const help = `Usage: node <hacklet>/scripts/link-framework.mjs <directory> [--ensure | --unlink]

  <directory>  an applet repository, or any folder with a package.json that depends on the
               hacklet package
  (default)    install a copy of this checkout's hacklet package into <directory>/node_modules, so
               the applets there build against the local framework instead of the npm
               registry copy
  --ensure     the same, only when the copy there is missing or was installed from other
               framework files
  --unlink     run npm ci in <directory>, back to the registry copy`;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function npm(directory, args) {
  console.log(`${directory}: npm ${args.join(' ')}`);
  const result = spawnSync('npm', args, { cwd: directory, stdio: 'inherit', shell: false });
  requireValue(!result.error && result.status === 0, `npm ${args.join(' ')} failed in ${directory}`);
}

function requirePackage(directory) {
  requireValue(existsSync(path.join(directory, 'package.json')), `${directory} has no package.json`);
}

/**
 * Installs this checkout's `hacklet` package into `directory` the way the registry would: npm pack
 * runs its prepack step (the build, the kit, the Go library and the templates) and the target
 * installs the tarball. A copy, not a link: a linked SDK would resolve React from the Hacklet
 * checkout, a second copy beside the applet's own, and hooks would fail. --no-save keeps the
 * target's package.json and lockfile on the registry versions.
 */
export function linkFramework(directory) {
  requirePackage(directory);
  const fingerprint = frameworkFingerprint();
  const packed = mkdtempSync(path.join(tmpdir(), 'hacklet-framework-'));
  try {
    npm(path.join(hackletRoot, 'packages', 'hacklet'), ['pack', '--pack-destination', packed]);
    npm(directory, ['install', '--no-save', ...readdirSync(packed).map(file => path.join(packed, file))]);
  } finally {
    rmSync(packed, { recursive: true, force: true });
  }
  if (fingerprint) writeFileSync(path.join(directory, FRAMEWORK_STAMP), `${JSON.stringify({ fingerprint })}\n`);
  console.log(`${directory} uses the local hacklet package. --unlink restores the registry copy.`);
}

/**
 * A SHA-256 over the path and content of every file git lists in the package's sources, tracked
 * or untracked but not ignored, so build output and node_modules do not count. Null when Hacklet is
 * not a git checkout; the framework then counts as changed every time.
 */
export function frameworkFingerprint() {
  const result = spawnSync('git', ['-C', hackletRoot, 'ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SOURCES], { shell: false, maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) return null;
  const hash = createHash('sha256');
  for (const file of result.stdout.toString('utf8').split('\0').filter(Boolean).sort()) {
    const full = path.join(hackletRoot, file);
    if (!existsSync(full)) continue;
    hash.update(`${file}\0`).update(readFileSync(full)).update('\0');
  }
  return hash.digest('hex');
}

/** Links the framework into `directory` unless the copy there came from these framework files. */
export function ensureFramework(directory) {
  requirePackage(directory);
  const fingerprint = frameworkFingerprint();
  let installed = null;
  try { installed = JSON.parse(readFileSync(path.join(directory, FRAMEWORK_STAMP), 'utf8')).fingerprint; } catch {}
  if (fingerprint && installed === fingerprint) return;
  console.log(`${directory}: the hacklet package differs from ${hackletRoot}; installing this checkout's copy.`);
  linkFramework(directory);
}

export function unlinkFramework(directory) {
  requirePackage(directory);
  requireValue(existsSync(path.join(directory, 'package-lock.json')), `${directory} has no package-lock.json to install the registry copy from.`);
  npm(directory, ['ci']);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    const options = args.filter(arg => arg.startsWith('--'));
    const positional = args.filter(arg => !arg.startsWith('--'));
    if (options.includes('--help') || positional.length !== 1 || options.length > 1 || options.some(option => !['--ensure', '--unlink'].includes(option))) {
      console.log(help);
      if (!options.includes('--help')) process.exitCode = 1;
    } else {
      const directory = path.resolve(positional[0]);
      if (options[0] === '--ensure') ensureFramework(directory);
      else if (options[0] === '--unlink') unlinkFramework(directory);
      else linkFramework(directory);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
