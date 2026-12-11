import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { COMPAT } from '../../dist/contracts/index.js';
import { toolError } from './manifest.mjs';

const own = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
/** The `hacklet` version of these tools, written into every bundle's `compat` block. */
export const TOOLS_VERSION = own.version;

/**
 * The contract numbers these tools build against. The app accepts a bundle by these numbers, not by
 * the `hacklet` version, so an applet may depend on any `hacklet` version that builds them.
 */
export const TOOLS_TABLE = COMPAT;

const PACKAGE = 'hacklet';

async function readJson(file, { optional = false } = {}) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) {
    if (optional && error.code === 'ENOENT') return null;
    throw toolError('INVALID_PACKAGE', `Cannot read ${file}: ${error.message}`);
  }
}

/** The version of the `hacklet` package the applet resolves, or null when it is not installed. */
export async function installedSdk(base) {
  let file;
  try { file = createRequire(path.join(base, 'package.json')).resolve(`${PACKAGE}/package.json`); }
  catch { return null; }
  const json = await readJson(file, { optional: true });
  return json?.name === PACKAGE && typeof json.version === 'string' ? json.version : null;
}

/**
 * Compares the applet's `applet.json` schemaVersion with the one these tools read, and reports the
 * `hacklet` version the applet declares and the one it has installed, for people. Only the
 * schemaVersion can mismatch. Reads the files raw, so it runs before the manifest parse.
 */
export async function appletCompat(base) {
  const manifest = await readJson(path.join(base, 'applet.json'));
  const pkg = await readJson(path.join(base, 'package.json'), { optional: true });
  const applet = {
    manifestSchema: manifest?.schemaVersion ?? null,
    sdk: pkg?.dependencies?.[PACKAGE] ?? pkg?.devDependencies?.[PACKAGE] ?? null,
    installedSdk: await installedSdk(base),
  };
  const mismatches = [];
  if (applet.manifestSchema !== COMPAT.manifestSchema) {
    mismatches.push({ field: 'schemaVersion', applet: applet.manifestSchema === null ? 'missing' : String(applet.manifestSchema), current: String(COMPAT.manifestSchema) });
  }
  return { id: typeof manifest?.id === 'string' ? manifest.id : path.basename(base), applet, mismatches };
}

/** One line per mismatch, such as `schemaVersion 5 → 6`. */
export function formatMismatches(mismatches) {
  return mismatches.map(m => `  ${m.field} ${m.applet} → ${m.current}`).join('\n');
}

/** What to update when the applet's schemaVersion differs from the tools' one. */
function schemaAdvice(applet) {
  const tools = `hacklet ${TOOLS_VERSION} reads applet.json schemaVersion ${COMPAT.manifestSchema}`;
  if (typeof applet !== 'number') return `applet.json has no numeric schemaVersion; ${tools}. Set "schemaVersion": ${COMPAT.manifestSchema}.`;
  if (applet < COMPAT.manifestSchema) {
    return `applet.json has schemaVersion ${applet}; ${tools}. Update the applet: bring applet.json to schemaVersion ${COMPAT.manifestSchema}, with the fields REFERENCE.md in the hacklet package lists.`;
  }
  return `applet.json has schemaVersion ${applet}; ${tools}. Update hacklet: npm install hacklet@latest.`;
}

/** Fails with `APPLET_INCOMPATIBLE` when the applet's schemaVersion is not the one these tools read. */
export async function requireCompatible(base) {
  const result = await appletCompat(base);
  if (result.mismatches.length > 0) throw toolError('APPLET_INCOMPATIBLE', `${result.id}: ${schemaAdvice(result.applet.manifestSchema)}`);
  return result;
}

/** The `compat` block of `bundle.json`: what the bundle was built against. */
export function bundleCompat(sdk, builtAt = new Date()) {
  return {
    manifestSchema: COMPAT.manifestSchema,
    bundleFormat: COMPAT.bundleFormat,
    protocol: COMPAT.protocol,
    adapterApi: COMPAT.adapterApi,
    sdk,
    tools: TOOLS_VERSION,
    builtAt: builtAt.toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}
