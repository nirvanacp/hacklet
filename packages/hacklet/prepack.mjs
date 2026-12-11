// Runs before npm packs `hacklet`. A published package has no Hacklet repository around it, so it
// carries its own copies of what the tools read from the repository: the kit (the root AGENTS.md
// plus the whole factory/ tree, so the links between the applet and servelet guidance resolve the
// same way in the kit and in the repository; the kit's README is the package README), the Go
// servelet library and the servelet templates. The tools use these copies only when they do not run from a checkout.
import { cp, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPackage } from './build.mjs';

const own = fileURLToPath(new URL('./', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));

await buildPackage();

const readme = spawnSync(process.execPath, [path.join(root, 'scripts', 'package-readme.mjs')], { stdio: 'inherit' });
if (readme.error || readme.status !== 0) throw new Error('scripts/package-readme.mjs failed');

const kit = path.join(own, 'kit');
await rm(kit, { recursive: true, force: true });
await mkdir(kit);
for (const name of ['AGENTS.md', 'factory']) await cp(path.join(root, name), path.join(kit, name), { recursive: true });

for (const [from, to] of [['go/servelet', 'go/servelet'], ['factory/servelets/templates', 'templates']]) {
  await rm(path.join(own, to), { recursive: true, force: true });
  await cp(path.join(root, from), path.join(own, to), { recursive: true });
}
