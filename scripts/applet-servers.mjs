import { realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { manageService, readApplet } from '../packages/hacklet/tools/applet/index.mjs';

const help = `Usage: node <hacklet>/scripts/applet-servers.mjs <applet directory> [--device <serial>] [--check | --stop]

Starts and health-checks the computer-side backends the applet declares in applet.json
(capabilities.services). Local services, which run on the phone as servelets, need nothing here.
With --device, also restores the adb tunnel and provisions the Hacklet service connection.
--check validates the declarations without starting anything.
--stop stops managed Node backends and preserves their data.
Node 24+ and OpenSSL are required to start a backend.`;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function parse(args) {
  let directory, device, check = false, stop = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help') return { help: true };
    if (args[i] === '--check' && !check) check = true;
    else if (args[i] === '--stop' && !stop) stop = true;
    else if (args[i] === '--device' && !device && /^[a-zA-Z0-9._:-]+$/.test(args[i + 1] ?? '')) device = args[++i];
    else if (!args[i].startsWith('--') && !directory) directory = args[i];
    else throw new Error(`Unknown, duplicate or incomplete option: ${args[i]}\n${help}`);
  }
  requireValue(directory, help);
  requireValue(!(check && stop), 'Choose --check or --stop');
  return { directory, device, check, stop };
}

async function main() {
  const options = parse(process.argv.slice(2));
  if (options.help) { console.log(help); return; }
  const { directory, device, check, stop } = options;
  requireValue(Number(process.versions.node.split('.')[0]) >= 24, 'Use Node 24 or later for built-in SQLite');
  const { manifest, services } = await readApplet(await realpath(directory));
  const ports = new Map();
  for (const service of services) {
    if (service.runtime === 'local') continue;
    requireValue(!ports.has(service.port), `${manifest.id}: ${ports.get(service.port)} and ${service.serviceId} both use port ${service.port}`);
    ports.set(service.port, service.serviceId);
  }
  const backends = services.filter(service => service.runtime !== 'local');
  for (const service of services.filter(s => s.runtime === 'local')) console.log(`${manifest.id}/${service.serviceId}: runs on the phone as servelet ${service.servelet}; nothing to start`);
  if (!backends.length) { console.log(`${manifest.id}: no backend required`); return; }
  if (check) {
    for (const service of backends) console.log(`${manifest.id}/${service.serviceId}: port ${service.port} (${service.config})`);
    console.log('Service declarations are valid. No servers started.');
    return;
  }
  let failures = 0;
  for (const service of stop ? [...backends].reverse() : backends) {
    const name = `${manifest.id}/${service.serviceId}`;
    try {
      const result = await manageService(stop ? 'stop' : 'start', directory, { local: !device || stop, device, 'service-file': service.config });
      console.log(`${name}: ${stop ? 'stopped; data preserved' : `ready on https://localhost:${service.port}${device ? `; connected to ${device}` : '; device connection unchanged'}`}`);
      requireValue(stop || result.ready, 'Service did not report readiness');
    } catch (error) {
      console.error(`${name}: ${error.message}`);
      failures++;
      if (!stop) break;
    }
  }
  requireValue(!failures, `${failures} backend startup or shutdown failure(s). ${stop ? 'Other managed services were stopped; data preserved.' : 'Successful services remain running.'} Inspect the private server.log files under ~/.local/share/hacklet/services/${manifest.id}/<service-id>/.`);
  if (!stop && !device) console.log('Local backends are ready. To restore the Android tunnel and connection, rerun with --device <adb-serial>.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
