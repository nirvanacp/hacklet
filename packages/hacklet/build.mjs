// Builds dist/: the contracts (tsc) and the SDK (esbuild, then tsc for the declarations). Skips the
// work when nothing it reads changed since the last build. Runs before tests, typecheck and pack.
import { build } from 'esbuild';
import { mkdir, rm, readFile, writeFile, readdir, open, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import path from 'node:path';

const cwd = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const own = JSON.parse(await readFile(path.join(cwd, 'package.json'), 'utf8'));

/** The SDK entry points, by output name: `hacklet/sdk`, `/react`, `/router`, `/page` and `/data`. */
export const SDK_ENTRIES = { gestures: "src/sdk/gestures/index.ts", index: 'src/sdk/index.ts', react: 'src/sdk/react.tsx', router: 'src/sdk/router/index.ts', page: 'src/sdk/page/index.ts', data: 'src/sdk/data/index.ts' };
/** The esbuild options of the SDK build; the browser-only test builds with the same ones. */
export const SDK_OPTIONS = {
  absWorkingDir: cwd, entryPoints: SDK_ENTRIES, bundle: true, splitting: true, chunkNames: 'chunks/[name]-[hash]', format: 'esm',
  platform: 'browser', target: 'es2022', external: ['react', 'react-dom/client', 'react/jsx-runtime'], jsx: 'automatic',
  define: { __HACKLET_VERSION__: JSON.stringify(own.version) },
};

async function inputs(directory) {
  const result = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const name = path.join(directory, item.name);
    if (item.isDirectory()) result.push(...await inputs(name)); else result.push(name);
  }
  return result.sort();
}

function tsc(args, what) {
  const compiler = path.join(path.dirname(require.resolve('typescript/package.json')), 'lib/tsc.js');
  const result = spawnSync(process.execPath, [compiler, ...args], { cwd, stdio: 'inherit' });
  if (result.error || result.status !== 0) throw new Error(`${what} failed`);
}

export async function buildPackage() {
  const hash = createHash('sha256');
  for (const name of [...await inputs(path.join(cwd, 'src')), path.join(cwd, 'package.json'), fileURLToPath(import.meta.url), path.resolve(cwd, '../../tsconfig.base.json'), require.resolve('typescript/package.json'), require.resolve('esbuild/package.json')]) {
    hash.update(`${path.relative(cwd, name)}\0`).update(await readFile(name));
  }
  const signature = hash.digest('hex');
  const lock = path.join(cwd, '.build-lock');
  let handle;
  for (let attempt = 0; attempt < 300; attempt++) {
    try { handle = await open(lock, 'wx'); await handle.writeFile(String(process.pid)); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const pid = Number(await readFile(lock, 'utf8').catch(() => ''));
      if (pid > 0) {
        try { process.kill(pid, 0); }
        catch (alive) { if (alive.code === 'ESRCH') { await rm(lock, { force: true }); continue; } }
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  if (!handle) throw new Error('Timed out waiting for the hacklet package build');
  try {
    const dist = path.join(cwd, 'dist');
    // Beside dist/, not in it, so the packed package does not carry it.
    const stamp = path.join(cwd, '.build-stamp');
    const current = await readFile(stamp, 'utf8').catch(() => '');
    const outputs = ['contracts/index.js', 'contracts/index.d.ts', ...Object.keys(SDK_ENTRIES).map(name => `sdk/${name}.js`),
      'sdk/types/index.d.ts', 'sdk/types/react.d.ts', 'sdk/types/router/index.d.ts', 'sdk/types/page/index.d.ts', 'sdk/types/data/index.d.ts'];
    const present = await Promise.all(outputs.map(name => stat(path.join(dist, name)).then(s => s.isFile()).catch(() => false)));
    if (current === signature && present.every(Boolean)) return;
    await rm(dist, { recursive: true, force: true });
    await mkdir(dist, { recursive: true });
    tsc(['-p', 'src/contracts/tsconfig.json'], 'The contracts build');
    // The SDK imports the contracts as `hacklet/contracts`, a reference to this package itself, so
    // esbuild bundles dist/contracts and the declarations keep pointing at the one copy of its types.
    await build({ ...SDK_OPTIONS, outdir: 'dist/sdk' });
    tsc(['-p', 'src/sdk/tsconfig.json', '--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '--outDir', 'dist/sdk/types', '--rootDir', 'src/sdk'], 'The SDK declarations');
    await writeFile(stamp, signature);
  } finally { await handle.close(); await rm(lock, { force: true }); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildPackage();
