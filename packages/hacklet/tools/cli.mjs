#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const NOUNS = { applet: './applet/cli.mjs', servelet: './servelet/cli.mjs' };

const help = `hacklet ${version}
  hacklet applet <command>     create, check, build, publish and release applets
  hacklet servelet <command>   create, build, check and run servelets
  hacklet --version
Run hacklet applet --help or hacklet servelet --help for the commands of each.`;

const [noun, ...rest] = process.argv.slice(2);
const json = rest.includes('--json') || noun === '--json';
if (noun === '--version' || noun === 'version') {
  console.log(json ? JSON.stringify({ ok: true, command: 'version', result: { version } }) : version);
} else if (Object.hasOwn(NOUNS, noun ?? '')) {
  const { run } = await import(NOUNS[noun]);
  await run(rest);
} else if (noun === undefined || noun === '--help' || noun === 'help' || noun === '--json') {
  console.log(json ? JSON.stringify({ ok: true, command: 'help', result: { help } }) : help);
} else {
  const message = `Unknown command ${noun}\n${help}`;
  console.error(json ? JSON.stringify({ ok: false, command: noun, error: { code: 'USAGE', message } }) : message);
  process.exitCode = 2;
}
