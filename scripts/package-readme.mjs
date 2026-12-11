// Writes packages/hacklet/README.md, the page npm shows for hacklet, from the repository's
// README.md. Relative links become GitHub links, because npm resolves them against the package
// folder. Runs before hacklet is packed (packages/hacklet/prepack.mjs); `--check` fails when the committed copy is stale.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'packages/hacklet/README.md');
const GITHUB = 'https://github.com/nirvanacp/hacklet';
const NOTE = '<!-- Written by scripts/package-readme.mjs from the repository README.md. Edit that file instead. -->\n';

function githubLink(link) {
  if (/^([a-z]+:|#)/i.test(link)) return link;
  const [file, anchor] = link.split('#');
  const kind = statSync(path.join(root, file), { throwIfNoEntry: false })?.isDirectory() ? 'tree' : 'blob';
  return `${GITHUB}/${kind}/main/${file.replace(/\/$/, '')}${anchor ? `#${anchor}` : ''}`;
}

const source = readFileSync(path.join(root, 'README.md'), 'utf8');
const readme = NOTE + source.replace(/\]\(([^)\s]+)\)/g, (_, link) => `](${githubLink(link)})`);

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== readme) {
    console.error('packages/hacklet/README.md is out of date. Run node scripts/package-readme.mjs.');
    process.exit(1);
  }
} else {
  writeFileSync(target, readme);
}
