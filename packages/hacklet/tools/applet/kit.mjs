import { mkdir, cp, readdir, writeFile, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { COMPAT } from '../../dist/contracts/index.js';
import { toolError as creatorError } from './manifest.mjs';
import { TOOLS_VERSION } from './compat.mjs';
import { CHECKOUT } from '../checkout.mjs';

/** `kit.json`: the `hacklet` version the kit comes from, with the SDK and the tools, and the contract numbers they build against. */
export const VERSIONS = Object.freeze({ hacklet: TOOLS_VERSION, compat: COMPAT });
export async function emptyDirectory(directory) {
  const target = path.resolve(directory);
  try {
    const info = await lstat(target);
    if (!info.isDirectory() || info.isSymbolicLink() || (await readdir(target)).length) throw creatorError('TARGET_NOT_EMPTY', 'Choose a new or empty ordinary directory');
  } catch (error) { if (error.code !== 'ENOENT') throw error; await mkdir(target, { recursive: true }); }
  return target;
}
export async function exportKit(directory) {
  const output = await emptyDirectory(directory);
  // In the Hacklet repository the kit comes from its root; an installed package carries a packed copy.
  const source = CHECKOUT ?? fileURLToPath(new URL('../../kit/', import.meta.url));
  for (const name of ['AGENTS.md', 'factory']) await cp(path.join(source, name), path.join(output, name), { recursive: true, errorOnExist: true, force: false });
  // The package README, whose links are absolute: the repository README links files outside the kit.
  await cp(fileURLToPath(new URL('../../README.md', import.meta.url)), path.join(output, 'README.md'), { errorOnExist: true, force: false });
  await writeFile(path.join(output, 'kit.json'), JSON.stringify(VERSIONS, null, 2) + '\n');
  return { output, ...VERSIONS };
}
