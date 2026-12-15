# hacklet/contracts reference

The shared rules of the Hacklet framework, with no DOM and no Node APIs: the `hacklet/contracts` export of the `hacklet` package. Applets are phone apps that run in the Hacklet Android app on top of live websites.

This package holds what every other part must agree on:

- the compatibility table;
- the error codes;
- manifest, servelet and service config validation;
- route matching and the presentation coordinator;
- read specifications and locators;
- the bundle and release record formats;
- the protocol types;
- the tree of implemented choices.

The SDK, the tools and the Hacklet app follow these rules. The app's Rust host holds the same constants.

Most applets never import it directly. `hacklet/sdk` and the `hacklet` command are built on it. Import it yourself to validate a manifest, match routes or check a release record in your own code.

## Install

```sh
npm install hacklet/contracts@0.1.0 --save-exact
```

It is an ES module with TypeScript types and needs Node 24.15.0 or later, or any modern browser.

## Usage

Validate a source `applet.json` before building:

```ts
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parseSourceManifest } from "hacklet/contracts";

const dir = "my-applet";
const json = JSON.parse(readFileSync(path.join(dir, "applet.json"), "utf8"));
const result = parseSourceManifest(json, file => existsSync(path.join(dir, file)));
if ("errors" in result) {
  for (const error of result.errors) console.error(`${error.path}: ${error.message}`);
  process.exit(1);
}
console.log(`applet ${result.manifest.id}, ${result.manifest.contexts.length} context(s)`);
```

Match a URL against a route table:

```ts
import { matchRoute } from "hacklet/contracts";

const table = {
  origins: ["https://news.ycombinator.com"],
  routes: [
    { id: "item", pattern: "/item", query: ["id"], screen: "item" },
    { id: "user", pattern: "/user/:name", screen: "profile" },
  ],
};
console.log(matchRoute(table, "https://news.ycombinator.com/item?id=1"));
// { kind: "route", routeId: "item", screen: "item", params: { id: "1" } }
console.log(matchRoute(table, "https://example.com/"));
// { kind: "external", url: "https://example.com/" }
```

Check a servelet declaration:

```ts
import { validateServelet } from "hacklet/contracts";

const result = validateServelet({
  servelet: 1, id: "notes", name: "Notes", language: "go", framework: "default",
  runtime: "local", engine: "wasm", healthPath: "/health",
});
console.log("errors" in result ? result.errors : result.value.id);
```

## API reference

### Versions and compatibility

| Export | Value | Meaning |
| --- | --- | --- |
| `COMPAT` | object, below | The version of every serialized boundary |
| `MANIFEST_SCHEMA_VERSION` | `6` | `COMPAT.manifestSchema` |
| `BUNDLE_FORMAT` | `3` | `COMPAT.bundleFormat` |
| `RELEASE_FORMAT` | `1` | The format of a release record |
| `SERVELET_FORMAT` | `1` | The `servelet` field of `servelet.json` |
| `SERVELET_ABI` | `1` | The interface between a servelet module and the host |

`COMPAT`:

| Key | Value | What it versions |
| --- | --- | --- |
| `manifestSchema` | 6 | The shape of `applet.json` |
| `bundleFormat` | 3 | The built `bundle.json` |
| `protocol` | 3 | Messages between a document and the host |
| `adapterApi` | 1 | The page control API: readers, inputs, the patch stream |
| `sessionState` | 1 | The payload of `session.save` |
| `importEnvelope` | 1 | The import file around a bundle |
| `credentialEnvelope` | 1 | The service credential import file |
| `cookieEnvelope` | 1 | The development cookie import file |
| `packagesIndex` | 1 | Hacklet's `hacklet.packages.json` |

Hacklet compares a bundle's bundle format, manifest schema, protocol and page control API with its own. When any of them differs, it refuses the bundle and marks the applet as needing an update.

### Errors

| Export | Kind | Meaning |
| --- | --- | --- |
| `ERROR_CODES` | `readonly string[]` | The 37 codes the host and the SDK report |
| `ErrorCode` | type | One of `ERROR_CODES` |
| `isErrorCode(value)` | function | True when `value` is one of the codes |
| `ErrorBody` | type | `{ code, message }`, as errors travel in messages |

| Code | Meaning |
| --- | --- |
| `RETIRED` | The document was retired, for example because the applet closed or reloaded |
| `CONFLICT` | A storage check failed, or a watch id was reused with another specification |
| `NOT_FOUND` | An unknown context, screen or document |
| `DOCUMENT_TOO_LARGE` | A stored document is over 32 768 bytes |
| `STORAGE_FAILURE` | The storage database failed |
| `ORIGIN_NOT_DECLARED` | A URL is outside the manifest's origins |
| `MESSAGE_TOO_LARGE` | A message is over 262 144 bytes |
| `PAGE_TOO_LARGE` | A page read is over 196 608 bytes |
| `PATCH_TOO_LARGE` | A watch patch is over its limit |
| `DEADLINE` | A request ran out of time |
| `INVALID_STEPS` | A `run` list is not valid |
| `SERVICE_UNREACHABLE` | A remote service did not answer |
| `SERVICE_FAILURE` | A service or servelet failed |
| `AUTHENTICATION_FAILED` | A service refused its credential |
| `CERTIFICATE_FAILED` | A service's certificate did not match its pin |
| `CONFIGURATION_REQUIRED` | A capability or service is not declared or not set up |
| `NOT_READY` | The document or page agent is not ready yet |
| `UNKNOWN_METHOD` | The host does not know the method |
| `INVALID_ARGUMENT` | A parameter is not valid |
| `QUOTA_EXCEEDED` | Too many open requests, watches or queued servelet requests |
| `PROTOCOL_MISMATCH` | The document and the host speak different protocol versions |
| `APPLET_INCOMPATIBLE` | The applet was built for other versions |
| `ENVELOPE_INVALID` | An import file is not valid |
| `CONTEXT_REPLACED` | The page changed while a call was running |
| `TARGET_NOT_FOUND` | No element matches the locator |
| `PRECONDITION_FAILED` | An expected state did not hold |
| `ASYNC_READ` | A reader returned a promise; readers must be synchronous |
| `AUTH_REQUIRED` | The page needs a signed-in account |
| `REJECTED` | The website refused an input |
| `NOT_ACTIONABLE` | The target is hidden, covered or disabled |
| `AMBIGUOUS_TARGET` | A strict locator matches more than one element |
| `PROTECTED_FIELD` | The target is a password, one-time code or payment field |
| `INPUT_UNAVAILABLE` | Trusted input cannot be sent here |
| `UNKNOWN_OPERATION` | The page agent does not know the operation or command |
| `USER_ACTION_REQUIRED` | The call needs a fresh tap from the user |
| `FILE_UNAVAILABLE` | A picked file id is unknown or released |
| `RATE_LIMITED` | Too many inputs at once |

### Manifest

| Export | Kind | Meaning |
| --- | --- | --- |
| `parseSourceManifest(json, exists)` | function | Validates a source `applet.json`, with its `build` section. Returns `{ manifest, build }` or `{ errors }` |
| `parseManifest(json, exists)` | function | Validates a bundled manifest, without `build`. Returns `{ manifest }` or `{ errors }` |
| `Manifest`, `SourceManifest`, `ManifestError`, `ParseResult`, `SourceParseResult` | types | |

`exists(relativePath)` tells the parser whether a file named in the manifest exists. Each error is `{ path, message }`.

Schema 6 rules:

| Field | Rule |
| --- | --- |
| `schemaVersion` | `6` |
| `id` | 1 to 64 characters of `a-z`, `0-9` and `-` |
| `name` | A non-empty string |
| `origins` | At least one exact `https://host` origin, with no path and no default port |
| `foreground` | `{ "kind": "web", "entry": "<file>.html" }` |
| `contexts` | At least one `{ id, startUrl, start? }`, with unique ids; `startUrl` on a declared origin; `start` is `eager` or `lazy`. The first is active at launch and cannot be lazy |
| `capabilities.storage` | Boolean |
| `capabilities.services` | `[{ id, config }]`; `config` is the path of an existing service config |
| `capabilities.notifications` | `{}` to post from the UI; add `service` and `path` for a background poll every `intervalMinutes` (15 to 1440, default 60) |
| `shell.accent` | `#rrggbb` |
| `shell.icon` | A PNG under `assets/` |
| `build.foreground` | `{ entry }`, a file the tools bundle with esbuild, or `{ command, dir }`, any framework's build |
| `build.page` | The page module source |
| `build.check` | A type check command for a project without `tsconfig.json` |

An unknown key fails with "is not a schema 6 field". The older keys `routes`, `adapter` and `foreground.screens` are refused: routes now live in code.

### Routes

| Export | Kind | Meaning |
| --- | --- | --- |
| `matchRoute(table, url)` | function | `{ kind: "route", routeId, screen, context?, params }`, `{ kind: "website", url }` for a declared origin without a route, or `{ kind: "external", url }` |
| `compilePattern(pattern)` | function | The compiled pattern, or null when it is not valid |
| `normalizeUrl(value)` | function | The `URL` without its fragment, or null for anything but an https URL without credentials |
| `entryKey(url)` | function | The full URL, with query and fragment, that identifies one view, or null when `value` is not a URL |
| `unreachableRoutes(table)` | function | The ids of routes that an earlier route always shadows |
| `RouteSet`, `RouteMatch`, `TableRoute` | types | |

A pattern starts with `/` and is at most 256 characters. It has literal segments, `:name` segments and an optional trailing `*`, whose match becomes `params.rest`. A route's `query` keys must be present, and their values become params. The first matching route wins.

### Read specifications and locators

| Export | Kind | Meaning |
| --- | --- | --- |
| `validateReadSpec(value, path?)` | function | Throws `InvalidSpecError` unless `value` is a `ReadSpec` |
| `validateLocator(value, path?)` | function | Throws unless `value` is a `Locator` |
| `validateSelector(selector, path)` | function | Throws for a selector that is not valid or that reads the `value` attribute |
| `validateGuards(value, path?)` | function | Throws unless `value` is a `UrlGuard[]` |
| `matchesGuard(url, guards)` | function | True when the URL matches one guard |
| `InvalidSpecError` | class | An `Error` with `code: "INVALID_ARGUMENT"` |
| `LOCATOR_DEPTH_MAX` | `4` | How deep `within` and `has` nest |
| `FIELDS_DEPTH_MAX` | `4` | How deep fields nest |
| `TEXT_MAX` | `2000` | The default and largest `max` of a text field |

A `ReadSpec` is one of:

| Form | Reads |
| --- | --- |
| `{ one, fields, measure? }` | One element, `one` being a locator, into an object of fields |
| `{ list, key, fields, within?, virtualized?, limit? }` | Every element `list` matches, keyed by the `key` field |
| `{ reader, args?, key? }` | A reader of the applet's page module; `key` names one entity of a keyed feed reader |

A field is `{ at?, take? | fields?, all?, max? }`. `take` is one of `text`, `ownText`, `exists`, `count`, `number`, `url`, `value`, `checked`, `visible`, `rect` or `{ attr }`.

A `Locator` has these keys: `css`, `text`, `exact`, `role`, `name`, `record: { watch, key }`, `within`, `has`, `nth`, `frame`, `pierce` and `strict`.

A `UrlGuard` is `{ pattern, query? }`, using the same pattern syntax as routes.

### Presentation coordinator

The coordinator is the pure state machine behind the SDK's router. It decides, for each context, whether the applet shows its own screen or the website.

| Export | Meaning |
| --- | --- |
| `initialState(table)` | The state at launch |
| `reduce(state, event, table, present?)` | The next state and its effects |
| `presentation(context, table)` | The default rule: `"custom"` or `"website"` for one context |
| `revealed(state, table)` | The id of the context whose website shows, or null |
| `serialize(state)`, `restore(saved, table)` | Saves the state with `session.save` and restores it |
| `CoordinatorState`, `CoordinatorEvent`, `ContextState`, `Presentation`, `Screen`, `SavedSession` | types |

By default, a context shows the website when:

- it is pinned to the website or its route says `website`;
- its URL has no route;
- its page is `auth` or `unsupported`.

A route with `onError: "website"` also shows the website once its page loads past its deadline, and on an error unless a stale value is still within its deadline. In every other case a routed page shows the applet's screen.

### Protocol constants

| Export | Value | Meaning |
| --- | --- | --- |
| `USER_ACTION_DEADLINE_MS` | 600 000 | The deadline of a call that waits for the user, such as a file picker |
| `ACCEPT_MAX` | 16 | Entries in `files.pick({ accept })` |
| `FILES_MAX` | 16 | Files one pick returns |
| `FILE_BYTES_MAX` | 64 MiB | The largest picked file |
| `FILES_BYTES_MAX` | 128 MiB | One transfer of files to a page |
| `SAVE_DATA_URL_MAX` | 245 760 | The longest `data:` URL `downloads.save` takes |
| `GRANT_MS` | 5 000 | How long a one-time grant lasts unused |

The module also exports the message and operation types the SDK and the host use, among them `Limits`, `PageOp`, `Step`, `Evidence`, `InputOptions`, `ActionResult`, `WatchSnapshot` and `WatchPatch`.

### Bundles and releases

| Export | Meaning |
| --- | --- |
| `REQUIRED_BUNDLE_FILES` | `["page.js"]` |
| `isBundlePath(path)` | True for a relative path a bundle may hold |
| `parseVersion(text)` | A semantic version, or null |
| `compareVersions(a, b)` | Negative, 0 or positive |
| `validateReleaseRecord(value)` | Returns the `ReleaseRecord`, or throws naming the bad field |

### Servelets and services

| Export | Meaning |
| --- | --- |
| `validateServelet(json)` | `{ value }` or `{ errors }` for a `servelet.json` |
| `validateServiceConfig(json)` | `{ value }` or `{ errors }` for a service config |
| `ServeletDeclaration`, `ServiceConfig`, `Validation` | types |

`servelet.json` has exactly these keys:

```json
{ "servelet": 1, "id": "notes", "name": "Notes", "language": "go", "framework": "default",
  "runtime": "local", "engine": "wasm", "healthPath": "/health" }
```

`id` is 1 to 64 characters of `a-z`, `0-9` and `-`, and `name` is 1 to 80 characters.

A service config is one of:

| Kind | Shape |
| --- | --- |
| Local | `{ "serviceId", "runtime": "local", "servelet": "<servelet id>" }` |
| Remote | `{ "serviceId", "runtime"?: "remote", "entry", "healthPath", "port", "environment": { "token", "database", "port", "certificate", "key" } }`, with `port` from 1024 to 65535 and each environment value a variable name of `A-Z`, `0-9` and `_` |

### Choices

| Export | Meaning |
| --- | --- |
| `APPLET_CHOICES` | Web UI in TypeScript or JavaScript (implemented); React Native and native Java or Kotlin (not implemented) |
| `SERVELET_CHOICES` | Go with the `default`, `chi`, `gin` or `echo` router (implemented); JavaScript on Node.js (not implemented) |
| `RUNTIME_CHOICES` | `local`, on the phone (implemented); `cloud` (not implemented) |
| `ENGINE_CHOICES` | `wasm`, inside the host (implemented); `native` process (not implemented) |
| `requireImplemented(tree, path)` | Throws `ChoiceError` at the first id in `path` that is unknown or not implemented |
| `ChoiceError` | An `Error` with `code` `UNKNOWN_CHOICE` or `NOT_IMPLEMENTED`; its message names the implemented choices |

## Limits and errors

The validators never throw for bad input. `parseManifest`, `parseSourceManifest`, `validateServelet` and `validateServiceConfig` return a list of errors instead. The other validators throw: `validateReadSpec`, `validateLocator`, `validateSelector` and `validateGuards` throw `InvalidSpecError`, and `validateReleaseRecord` throws an `Error`.

## Compatibility

`hacklet/contracts` ships in the `hacklet` package and has no version of its own. `hacklet` follows semver. The app accepts a bundle by its contract numbers, the `COMPAT` values above, not by the `hacklet` version. Update `hacklet` when you want a fix or a feature. `hacklet/contracts` has no dependencies; `hacklet/sdk` exports the package version as `VERSION`.

## Licence

MIT. Source: [github.com/nirvanacp/hacklet](https://github.com/nirvanacp/hacklet), in `packages/hacklet/src/contracts`.

## Optional foreground capabilities

Check each flag on `hacklet.limits` before offering its control. `secrets`, `outbound`, `mediaSave`, `fileTransfer`, `clipboard`, `haptics`, `bars`, `browser` default to false, including when absent. These flags are reserved pending device verification. New optional wrappers return `{ ok: false, reason: "unavailable" }` for `UNKNOWN_METHOD` after launch. Older hosts reject unfamiliar manifest keys before launch.

### Native secret entry

Wait for `limits.secrets`. Declare `capabilities.secrets: { names: ["key"] }` with up to 16 unique names matching `[a-z][a-z0-9-]{0,31}`. A provider header must reference the name. Pass `{name, account, outbound}` to `hacklet.secrets.has` for `{present}` or `.delete` for `{deleted}`. Use the verified account partition, 1–64 ASCII letters, digits, underscores or hyphens. Call `hacklet.secrets.set` with that binding from a fresh tap, adding `origin` only for a custom provider. Native entry returns `{status: "saved" | "cancelled"}`. There is no read operation. Delete explicitly on account erase. Cache eviction preserves keys. Invalid bindings, unknown providers and storage errors reject with `INVALID_ARGUMENT`, `CONFIGURATION_REQUIRED` and `STORAGE_FAILURE` respectively.

### Provider requests

Wait for `limits.outbound`. Declare `capabilities.outbound: [{id:"provider", label:"Provider", origin:"https://api.example.org", methods:["POST"], paths:["/v1/"], headers:{Authorization:"Bearer {secret:key}"}, stream:true}]`. IDs follow secret naming rules. Use one declared placeholder per header at most. The provider receives the key, so choose one you trust. Replace origin with `userOrigin:true` for custom destinations. Confirm them through native key entry or, without keys, `hacklet.outbound.confirmOrigin({id, account, origin})` on a tap.

Subscribe with `hacklet.outbound.onChunk`, `.onDone` and `.onError` before `.request({id,account,method,path,contentType?,accept?,body?})`. Each listener returns an unsubscribe function. Send a string body with POST. Content types are application/json or text/plain. Accept also allows text/event-stream. The 256 KiB message budget includes JSON framing. Each applet can run five requests at once. Each response can contain up to 4 MiB of UTF-8 data. A request ends with `timeout` after 60 seconds without receiving bytes during a read or after 10 minutes total. A declared path such as `/v1` allows `/v1` and its descendants but excludes `/v1beta`. A trailing slash requires that slash in the request. Only public HTTPS outside site domains is allowed. No redirects, cookies or compressed bodies.

Match `{requestId}` to `outbound.chunk {requestId,seq,data}` starting at zero, then `outbound.done {requestId,status}` or `outbound.error {requestId,reason,status?}`. Reasons are unavailable, not-confirmed, refused-destination, too-large, timeout, cancelled, network or http. For a non-2xx response, `http` reports only the status. The host discards the response body. Invalid calls reject before a request starts. On account loss call `.cancel({requestId})` for each request and clear caches. Changing account on the next request also cancels prior work.

### Outside links

When `limits.browser` is true, call `hacklet.browser.open({url})` once from a tap. Pass an HTTP or HTTPS URL outside the declared site origins, without credentials. Prefer HTTPS. Invalid URLs reject with `INVALID_ARGUMENT` and a missing tap with `USER_ACTION_REQUIRED`. Android looks for a generic browser with Custom Tabs, preferring the default when available. Otherwise it tries a regular browser window. The browser uses its own sign-in. Expect `{opened:true}` or `{ok:false,reason:"unavailable"}`. Offer Copy Link or Share when no browser opens the link.

### Generated files

Check `limits.fileTransfer`. Prepare one file per applet with `hacklet.files.begin({name,mime,size})` for `{transferId}`. Use a plain filename and JSON, plain text, Markdown, CSV or PNG up to 16 MiB. Await each `files.chunk({transferId,seq,data})` in order from zero. Encode fewer than 192 KiB per chunk as base64, allowing for the 256 KiB message including JSON. Cancel with `files.cancel({transferId})`. Start delivery within five minutes. A pending delivery can finish after that deadline.

From a fresh tap call either `files.save({transferId})` for the system picker and `{saved}` or `files.share({transferId})` for `{opened:true}`. Opening the chooser does not prove delivery. The read grant lasts five minutes from sharing or until the applet retires, whichever comes first. A second transfer conflicts, invalid chunks reject with `INVALID_ARGUMENT` and incomplete or expired files with `FILE_UNAVAILABLE`.

### Gallery saves

On Android 10 or newer check `limits.mediaSave` and declare `capabilities.mediaSave: {origins:["https://media.example.org"]}` with up to eight distinct HTTPS origins. Verify that the selected URL works without credentials. Subscribe with `hacklet.media.onProgress`, `.onSaved` and `.onFailed` before calling `hacklet.media.save({url,kind,name})` from a tap. One image (JPEG, PNG, GIF, WebP up to 32 MiB) or video (MP4 up to 512 MiB) per tap. Use kind `image` or `video`. Undeclared origins reject with `ORIGIN_NOT_DECLARED`.

Match the returned `{saveId}` to `media.progress {saveId,received,total?}`, then `media.saved {saveId}` or `media.failed {saveId,reason}`. Reasons include network, http, type, too-large, storage, cancelled and timeout. A read times out after 60 seconds without bytes. Cancel via `hacklet.media.cancel({saveId})`. Only saved confirms publication. The older Downloads action confirms a start only.

### Haptic feedback

When `limits.haptics` is true, call `hacklet.haptics.tick({kind:"selection"})` on a selection, or choose `light` or `medium`. Never await it or depend on vibration to communicate an outcome. Android honors the system preference. The foreground RPC rejects other kinds with `INVALID_ARGUMENT`. The SDK treats feedback as best effort.

### System bars

With `limits.bars`, call `hacklet.shell.setBars({status:"#ffffff",navigation:"#ffffff",darkIcons:true})` when the theme changes. Use six hexadecimal digits after the hash. Invalid colors reject with `INVALID_ARGUMENT`. The shell restores its colors while a website or native page covers the applet and when the window leaves the foreground.
