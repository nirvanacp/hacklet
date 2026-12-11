/**
 * The version of every serialized boundary. Only the developer changes these values;
 * the Hacklet runtime's `crates/contracts` holds the same constants and its `tools/check-packages.mjs`
 * compares the two.
 */
export const COMPAT = {
  manifestSchema: 6,     // applet.json shape
  bundleFormat: 3,       // bundle.json
  protocol: 2,           // document ↔ host messages (hello, bound, requests, events)
  adapterApi: 1,         // defineAdapter, regions, actions, patch stream
  sessionState: 1,       // session.save payload
  importEnvelope: 1,     // the import file around a bundle
  credentialEnvelope: 1, // service credential import file
  cookieEnvelope: 1,     // development cookie import file (debug builds)
  packagesIndex: 1,      // hacklet.packages.json
} as const;

export type Compat = typeof COMPAT;

/** The version of @nirvanacp/sdk, @nirvanacp/applet-tools, @nirvanacp/servelet-tools and the kit. @nirvanacp/let has its own version. */
export const FRAMEWORK_VERSION = "0.5.0";

/** The version of the Hacklet repository, in its root package.json; its release tag is `v<LET_VERSION>`. */
export const LET_VERSION = "0.1.0";
