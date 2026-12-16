# hacklet applet

The command-line tools for Hacklet applets, in the `hacklet` package. An applet is a phone app that runs in the Moksha Android app on top of a live website.

The tools do the whole cycle:

- create an applet;
- check and build it;
- install it on a phone with Moksha;
- copy sign-ins to the phone;
- run its remote backend for testing;
- publish and release it.

The command is `hacklet applet`.

## Install

Create a new applet without installing anything first:

```sh
npx hacklet@0.0.4 applet create hn-reader --origin https://news.ycombinator.com
```

A created applet lists `hacklet` as an exact dependency. Inside its folder, run them through npm:

```sh
cd hn-reader
npm install
npm run check      # hacklet applet check .
npm run build      # hacklet applet build .
npx hacklet applet dev install . --device <serial>
```

To add `hacklet` to an existing project:

```sh
npm install --save-exact hacklet@0.0.4
```

Requirements:

- Node 24.15.0 or later.
- For device commands: `adb` from the Android SDK platform tools, and a phone with a debuggable Moksha. That is the Moksha Dev build (`computer.nirvana.moksha.dev`, the `-developer.apk` on the app's releases page) or a debug build.
- For `service`: `openssl`.

## Quick start

```sh
npx hacklet@0.0.4 applet create hn-reader --origin https://news.ycombinator.com
cd hn-reader && npm install
npm run check
npm run build
adb devices                                   # find the serial
npx hacklet applet dev install . --device <serial> --application computer.nirvana.moksha.dev
npx hacklet applet dev status hn-reader --device <serial> --application computer.nirvana.moksha.dev
```

`dev install` writes the build into Moksha's private folder through `adb run-as`, then opens Moksha, which imports it and writes a receipt. The applet then shows in Moksha's applet list.

## Commands

Every command accepts `--json`, which prints the result as JSON. Device commands also accept:

| Flag | Meaning |
| --- | --- |
| `--device <serial>` | The adb serial, as `adb devices` prints it. Required |
| `--application <id>` | Moksha's Android package. Default: `$HACKLET_APPLICATION_ID`, or `computer.nirvana.moksha`. The Hacklet app up to 0.6.0 is `hacklet.nirvana.computer`. Use `computer.nirvana.moksha.dev` for Moksha Dev |
| `--adb <path>` | The adb program. Default: `$HACKLET_ADB`, then adb in `$ANDROID_HOME`, `$ANDROID_SDK_ROOT`, `~/Library/Android/sdk` or `~/Android/Sdk`, then `adb` on `PATH` |

### create

```
hacklet applet create <directory> --origin <https://host> [--id <id>] [--name <name>]
  [--template react|vanilla] [--kind web] [--language typescript|javascript] [--ci]
```

| Flag | Default | Meaning |
| --- | --- | --- |
| `--origin` | required | The website, an exact `https://host` origin |
| `--id` | the directory name | The applet id: `a-z`, `0-9` and `-` |
| `--name` | the host name | The name shown in Moksha |
| `--template` | `react` | `react` or `vanilla` (no UI framework) |
| `--kind` | `web` | The UI kind; only `web` is implemented |
| `--language` | `typescript` | `typescript` or `javascript` (the same sources without types and without `tsconfig.json`) |
| `--ci` | off | Also writes GitHub workflows that check every push and release tags, pinned to the Hacklet release these tools come from |

It writes:

| File | Content |
| --- | --- |
| `applet.json` | Schema 6: the id, name and origin, one context `primary` that starts at `<origin>/`, a web foreground `index.html`, no capabilities, and `build` pointing to `src/main.ts` and `src/page.ts` |
| `package.json` | Version 0.1.0, the `check` and `build` scripts, `hacklet/sdk` and React as exact dependencies, and these tools as an exact dev dependency |
| `src/page.ts` | A page module whose `start` publishes one persisted list feed, `links`, from each parsed document |
| `src/page/links.ts` | The feed's normalizer: a document in, keyed records out |
| `src/shared/types.ts` | The feed names and record types shared by the page module and the data layer |
| `src/data/index.ts`, `src/data/presentation.ts` | The data layer: a `feedStore` of `hacklet/sdk/data` for the feed, and the explicit presentation rule the router uses |
| `src/view/renderer.ts` | The renderer seam: what a UI receives from the data layer and the router |
| `src/routes.ts` | One route, `home` on `/` |
| `src/main.ts`, `src/ui/`, `src/screens/` | The entry, and the renderer with one screen that lists the links (React reads the store with `useStore`) and opens one with `navigate` |
| `src/theme.css`, `tsconfig.json`, `.gitignore` | Styles, the type check settings (TypeScript only) and ignored files |
| `AGENTS.md`, `README.md`, `.specs/`, `.changelog/` | Notes for people and coding agents |
| `hacklet/` | The guidance kit, as `kit export` writes it |

### check

```
hacklet applet check <directory> [--servelets <directory>]
```

Checks an applet without building it. In order, it:

1. Validates `applet.json` and every file it names.
2. Compares the applet with the tools (below), and fails with `APPLET_INCOMPATIBLE` on a difference.
3. Runs the type check: `build.check`, or `tsc` when `tsconfig.json` exists.
4. Bundles the page module named by `build.page` with esbuild and imports it in Node, which checks its readers and commands.
5. For each local service, runs `hacklet servelet check` on its servelet.

It fails with `DATA_LAYER_INVALID` when a file under `src/data`, `src/shared` or `src/page` imports a UI framework (React, Preact, Vue, Svelte, Solid, Lit, Angular and others, or `hacklet/sdk/react`) or is a component file (`.tsx`, `.jsx`, `.vue`, `.svelte`): these folders are the data layer every renderer reads.

It warns, without failing, when the page script is over 100 KiB gzip, or when the UI's JavaScript in the last build in `dist/` is over 350 KiB gzip. It also warns on each `list()` and `one()` reader, which read the website's DOM, and on a `.feed("name")` call in the page module's files whose literal name no `feed()` reader declares, and when `applet.json` declares more than 3 contexts, naming the ones after the first that are not `"lazy"`.

Check and build run the applet's own code in Node. This is not a sandbox: check only applets you trust.

### build

```
hacklet applet build <directory> [--out <directory>] [--debug] [--servelets <directory>]
```

Runs the same checks, then builds into `--out` (default `<directory>/dist`):

| Output | Content |
| --- | --- |
| `revision/` | `bundle.json`, `index.html`, `page.js` and the UI's other files |
| `revision/servelets/<serviceId>/` | `servelet.wasm` and `servelet.json` for each local service |
| `applet-<id>.bundle.json` | The import file that `dev install` sends and that Moksha can import |

The UI is built by `build.foreground.command` in `build.foreground.dir`, for any framework, or by esbuild from `build.foreground.entry`. `--debug` defines `__HACKLET_DEBUG__` in the esbuild outputs. The bundle records the compatibility versions it was built for.

A local service names a servelet by id. The tools look for it in `--servelets`, then `$HACKLET_SERVELETS_DIR`, then the `servelets/` folder of the nearest ancestor directory.

### dev install

```
hacklet applet dev install <directory> --device <serial>
```

Installs an applet folder (its `dist/`) or a build folder on the phone, and waits up to 15 seconds for Moksha's receipt. It prints the applet id, its status and its revision.

It fails with:

- `PACKAGE_REJECTED` when Moksha refuses the bundle;
- `APPLET_INCOMPATIBLE` when Moksha lists the applet as incompatible, with each mismatched version (applet → device);
- `UNKNOWN_STATUS` when no receipt comes. Open Moksha on the phone, then run `dev status`.

### dev status

```
hacklet applet dev status [<applet-id>] --device <serial>
```

Lists the installed applets with their name, revision and status. When the status is not `current`, it adds the direction (`newer`, `outdated` or `mixed`) and each mismatched version, applet against device. With an applet id, it also prints the last import receipt.

### dev cookies

```
hacklet applet dev cookies <directory> --device <serial> [--port 9222]
```

Copies the cookies of the applet's websites from a desktop Chrome to Moksha on the phone, so you test signed in without typing passwords on the phone.

1. Start Chrome with `--remote-debugging-port=9222`.
2. Sign in to the website there.
3. Run the command.

Only cookies of the applet's hosts and their parent domains are sent, and expired and partitioned cookies stay behind. The command prints counts per domain, never names or values. Websites already open in the applet need Reload from the Moksha menu.

The import goes into Android WebView's sign-ins. It needs a debuggable Moksha, and does not reach applets that use GeckoView.

### service

```
hacklet applet service start|status|stop <directory> --local [--service-file <path>]
hacklet applet service start|status|stop|provision <directory> --device <serial> [--service-file <path>]
```

Runs an applet's remote backend, a Node server, on your computer for testing.

| Action | What it does |
| --- | --- |
| `start` | Creates a private token and a self-signed certificate, starts the service's `entry` with Node, and waits up to 15 s for its health path to answer `{ "ready": true }`. With `--device`, it also forwards the port with `adb reverse` and gives Moksha the origin, token and certificate |
| `status` | Whether the started process is running |
| `stop` | Stops it. Its data stays |
| `provision` | Gives Moksha a remote service you run yourself: set `HACKLET_SERVICE_ORIGIN` and `HACKLET_SERVICE_TOKEN_FILE` |

The service config is `backend/service.json` by default, or `--service-file`. State lives in `$HACKLET_SERVICE_STATE_ROOT` or `~/.local/share/hacklet/services`, under the applet and service ids. The token must be 32 to 4096 printable ASCII characters.

A local service is a servelet, which Moksha runs on the phone. For it the command prints "This applet's services run on the phone; nothing to start."

### kit export

```
hacklet applet kit export --out <directory>
```

Writes the guidance kit for this tools version: the applet and servelet guides, their templates, and `kit.json` with the framework version and compatibility table.

### applets

```
hacklet applet applets [<repository>]
```

Lists the applets of a repository with their versions, published builds and release tags. An `applet.json` at the root makes a single-applet repository. Otherwise, each folder with an `applet.json`, at any depth up to 6 levels below the root, is one applet; the search never enters an applet's folder and skips dot-folders and `node_modules`, `dist`, `build`, `published`, `hacklet`, `let`, `legacy`, `servelets` and `target`.

### publish

```
hacklet applet publish <directory> [--verify] [--servelets <directory>]
```

Writes `published/applet-<id>.bundle.json` and its `.release.json`, a record of the version, the sources, the tools and the Node version. `--verify` rebuilds and fails with `PUBLISH_MISMATCH` when the result differs from what is published.

It needs:

- tools and SDK installed with npm (`npm ci`), run with `npx hacklet applet`;
- a committed `package-lock.json` at the repository root;
- a semantic version in `package.json`;
- exact dependency versions.

Raise the version with `npm version patch --no-git-tag-version`.

### release

```
hacklet applet release <directory> [--dry-run] [--servelets <directory>]
```

Tags the published version: `v<version>`, or `<id>/v<version>` in a multi-applet repository. It needs a clean repository and never pushes. The release workflow from the Hacklet templates creates the tag itself when the version reaches `main`, so in a repository that uses it, run `release --dry-run` to check a release before merging and push no tag.

### ci

```
hacklet applet ci plan [--source <repository>] [--tag <tag>]
hacklet applet ci verify --path <applet> [--source <repository>] [--servelets <directory>]
hacklet applet ci assets --path <applet> --out <directory> --repository-id <n> --repository <owner/name>
  --commit <sha> --tag <tag> --run <url> [--source <repository>]
```

The steps of the workflows that `create --ci` writes. `--source` defaults to the current directory.

| Command | What it does |
| --- | --- |
| `ci plan` | Prints the CI matrix: each applet's path and version, and the tools and Node its release record names. It also writes `matrix=<json>` to `$GITHUB_OUTPUT` when that is set |
| `ci verify` | Requires the recorded tools and Node, then runs `publish --verify` in place |
| `ci assets` | Writes the release assets: the bundle, and the release record with its source block |

## Versions and compatibility

`check` and `build` compare `applet.json`'s `schemaVersion` with the manifest schema the tools read. On a difference they fail with `APPLET_INCOMPATIBLE`, name both numbers and say which side to update: an older applet updates `applet.json`, a newer one updates `hacklet`. When the applet resolves another copy of `hacklet` than the tools' own (for example, tools run with a global `hacklet` on an applet that installs its own), they also compare that copy's protocol, bundle format, page control API and manifest schema with the tools' ones, and fail the same way on a difference, naming both `hacklet` versions and the side to update. Different `hacklet` versions with the same numbers build. Moksha makes its own check when it imports or loads a bundle. It compares the bundle's format, manifest schema, protocol and page control API versions with its own.

The tools, the SDK and the guidance kit ship together in `hacklet`, which follows semver. The app accepts a bundle by its contract numbers, not by the `hacklet` version. Update `hacklet` when you want a fix or a feature.

## Errors and exit codes

Errors print as `CODE: message`, or as JSON with `--json`. A usage error exits with 2, and every other error with 1.

| Code | Meaning |
| --- | --- |
| `USAGE` | Wrong command or flags |
| `INVALID_ARGUMENT` | A flag value is not valid |
| `INVALID_MANIFEST` | `applet.json` is not valid |
| `INVALID_PACKAGE` | `package.json` is missing or not valid |
| `APPLET_INCOMPATIBLE` | The applet and the tools, or the applet and Moksha, differ in version |
| `PAGE_MODULE_INVALID` | The page module failed to bundle, import or validate |
| `DATA_LAYER_INVALID` | A file under `src/data`, `src/shared` or `src/page` imports a UI framework or is a component file |
| `NOT_IMPLEMENTED` | A `create` choice that is not implemented |
| `DEVICE_REQUIRED` | No `--device` |
| `DEVICE_UNAVAILABLE` | The device is not connected and authorized, or adb failed |
| `ADB_NOT_FOUND` | adb was not found |
| `INVALID_APPLICATION` | `--application` is not a package name |
| `HOST_NOT_DEBUGGABLE` | Moksha on the device is not debuggable |
| `PACKAGE_REJECTED` | Moksha refused the bundle |
| `UNKNOWN_STATUS` | No receipt came; open Moksha, then run `dev status` |
| `BROWSER_UNAVAILABLE`, `BROWSER_TIMEOUT`, `BROWSER_FAILED` | Chrome's debugging port did not answer |
| `NO_COOKIES` | The browser has no cookies for the applet's hosts |
| `COOKIES_REJECTED` | Moksha refused the cookies |
| `SERVICE_DECLARATION_REQUIRED` | No service config |
| `SERVICE_PROCESS`, `PORT_OCCUPIED`, `PROCESS_IDENTITY_MISMATCH`, `SERVICE_STOP_TIMEOUT`, `SERVICE_HEALTH_FAILED` | Starting or stopping the backend failed |
| `INVALID_SERVICE_ORIGIN`, `INVALID_CREDENTIAL`, `CREDENTIAL_REQUIRED`, `SERVICE_REJECTED` | Provisioning failed |
| `NOTIFICATIONS_NEED_REMOTE` | A background notification poll names a service that is not remote |
| `INVALID_RELEASE`, `PUBLISH_MISMATCH`, `GIT_FAILED` | Publishing or releasing failed |

## JavaScript API

The package also exports the commands as functions from `hacklet/tools`, for scripts:

| Export | Meaning |
| --- | --- |
| `createApplet(directory, options)` | `create` |
| `checkApplet(directory, options?)` | `check` |
| `buildApplet(directory, output, { debug?, builtAt?, servelets? })` | `build`; `builtAt` fixes the build time so two builds are byte-identical |
| `readBuild(directory)` | `{ appletId, importFile, bundle }` of a build folder |
| `installApplet(directory, options)`, `deviceStatus(appletId, options)` | `dev install` and `dev status` |
| `importCookies(directory, options)` | `dev cookies` |
| `manageService(action, directory, options)` | `service` |
| `exportKit(directory)`, `VERSIONS` | `kit export`, and `{ hacklet, compat }` |
| `publishApplet`, `releaseRecord`, `releaseApplet`, `listRepository` | `publish`, the release record, `release` and `applets` |
| `listApplets(directory)`, `findRepository(directory)`, `tagFor(layout, id, version)`, `tagsFor(root, layout, id)` | Repository layout and tags |
| `appletCompat`, `bundleCompat`, `requireCompatible`, `TOOLS_TABLE`, `TOOLS_VERSION` | The version checks |
| `Device` | One debuggable Moksha on one adb device |
| `readApplet`, `requireValue`, `safePath`, `sha256` | Helpers |

## Licence

MIT. Source: [github.com/nirvanacp/hacklet](https://github.com/nirvanacp/hacklet), in `packages/hacklet/tools/applet`.
