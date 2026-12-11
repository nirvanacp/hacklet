import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, test } from "node:test";
import { COMPAT } from "../../dist/contracts/index.js";
import { requireCompatible, TOOLS_VERSION } from "../../tools/applet/compat.mjs";

const OWN = fileURLToPath(new URL("../../", import.meta.url));
const temporary = [];
after(() => Promise.all(temporary.map(directory => rm(directory, { recursive: true, force: true }))));

/** An applet directory that resolves `hacklet` from `node_modules/hacklet`, made by `install`. */
async function applet(install) {
  const base = await mkdtemp(path.join(os.tmpdir(), "hacklet-compat-"));
  temporary.push(base);
  await writeFile(path.join(base, "applet.json"), JSON.stringify({ schemaVersion: COMPAT.manifestSchema, id: "demo" }));
  await writeFile(path.join(base, "package.json"), JSON.stringify({ name: "demo", private: true, dependencies: { hacklet: "*" } }));
  await mkdir(path.join(base, "node_modules"));
  await install(path.join(base, "node_modules", "hacklet"));
  return base;
}

/** A separate copy of `hacklet` with version `version` and contract numbers `compat`. */
const copy = (version, compat) => async target => {
  await mkdir(path.join(target, "dist", "contracts"), { recursive: true });
  await writeFile(path.join(target, "package.json"), JSON.stringify({
    name: "hacklet", version, type: "module",
    exports: { "./contracts": "./dist/contracts/index.js", "./package.json": "./package.json" },
  }));
  await writeFile(path.join(target, "dist", "contracts", "index.js"), `export const COMPAT = ${JSON.stringify(compat)};\n`);
};

describe("requireCompatible", () => {
  test("accepts the tools' own copy of hacklet", async () => {
    const base = await applet(target => symlink(OWN, target, "dir"));
    const result = await requireCompatible(base);
    assert.equal(result.applet.installedSdk, TOOLS_VERSION);
    assert.deepEqual(result.mismatches, []);
  });

  test("accepts another hacklet version with the same contract numbers", async () => {
    const base = await applet(copy("99.0.0", COMPAT));
    const result = await requireCompatible(base);
    assert.equal(result.applet.installedSdk, "99.0.0");
    assert.deepEqual(result.mismatches, []);
  });

  test("refuses another hacklet copy with an older protocol and names both versions", async () => {
    const base = await applet(copy("0.0.0-old", { ...COMPAT, protocol: COMPAT.protocol - 1 }));
    await assert.rejects(requireCompatible(base), error => {
      assert.equal(error.code, "APPLET_INCOMPATIBLE");
      assert.match(error.message, /hacklet 0\.0\.0-old/);
      assert.match(error.message, new RegExp(`hacklet ${TOOLS_VERSION.replaceAll(".", "\\.")}`));
      assert.match(error.message, new RegExp(`protocol ${COMPAT.protocol - 1}`));
      assert.match(error.message, /Update the applet/);
      return true;
    });
  });

  test("refuses another hacklet copy with a newer bundle format and says to update the tools", async () => {
    const base = await applet(copy("99.0.0", { ...COMPAT, bundleFormat: COMPAT.bundleFormat + 1 }));
    await assert.rejects(requireCompatible(base), error => {
      assert.equal(error.code, "APPLET_INCOMPATIBLE");
      assert.match(error.message, /bundleFormat/);
      assert.match(error.message, /Update the tools to hacklet 99\.0\.0/);
      return true;
    });
  });
});
