# Contributing to Hacklet

This guide is for people who change the framework: the `hacklet` npm package, the Go servelet library or the guidance in `factory/`. If you want to build an app with Hacklet, the [quick start](README.md#quick-start) is all you need.

## Where Hacklet sits

Hacklet is half of a pair. The [Moksha repository](https://github.com/nirvanacp/moksha) holds the Android app that runs applets: the Java shell, the Rust host and the servelet runtime. Hacklet holds what applet authors use: the SDK their code imports, the commands that check and build an applet, and the instructions coding agents follow.

The two meet in the protocol. The TypeScript types in `packages/hacklet/src/contracts/` have Rust counterparts in Moksha's `crates/contracts/`, and the compatibility table in `contracts/compat.ts` decides which bundles a Moksha build accepts. A change to either side of the protocol needs both repositories.

## Set up

Most changes are easiest to make inside the Moksha workspace, where this repository is the `hacklet/` submodule and a debug build of the app uses your local copy:

```sh
git clone -b develop https://github.com/nirvanacp/moksha.git
cd moksha
npm run setup                  # checks out hacklet/ and installs its dependencies
git -C hacklet switch develop  # the submodule starts detached at Moksha's pin
```

Moksha's [CONTRIBUTING.md](https://github.com/nirvanacp/moksha/blob/develop/CONTRIBUTING.md) covers the rest of the workspace and the app build.

For a change that never touches the app, such as a guide or a command option, a plain clone works too:

```sh
git clone -b develop https://github.com/nirvanacp/hacklet.git
cd hacklet
npm ci
```

You need Node 24.15.0 and npm 11.14.1, and Go 1.24 or later for servelet work.

## The layout

| Path | What it is |
| --- | --- |
| `packages/hacklet/src/contracts/` | `hacklet/contracts`: manifest validation, route matching, protocol types, locators and read specifications, bundle format, error codes, the compatibility table. TypeScript with no DOM |
| `packages/hacklet/src/sdk/` | `hacklet/sdk`: the client (`client/`), the page agent and page modules (`page/`), the data layer (`data/`), the router (`router/`) and the React bindings |
| `packages/hacklet/tools/` | The `hacklet` command: `applet/` (create, check, build, dev install, publish, kit export) and `servelet/` (create, build, check, run) |
| `packages/hacklet/test/` | The package tests, run by `npm test` |
| `packages/hacklet/templates/` | The Go projects `hacklet servelet create` starts from. Applet projects are written by `tools/applet/create.mjs` |
| `go/servelet/` | The Go library servelets import |
| `factory/applets/`, `factory/servelets/` | Instructions, guides, skills and templates for building applets and servelets. Agents read these, so they must describe only what works |
| `scripts/` | `link-framework.mjs` installs this checkout into an applet; `package-readme.mjs` writes the npm README |

To try a change in a real applet, install your checkout into it: `node scripts/link-framework.mjs <applet directory>`. It packs `packages/hacklet` into the applet's `node_modules` without touching its lockfile.

## Checks

From the repository root, before every commit:

```sh
npm run check:names
npm run typecheck
npm test
node scripts/package-readme.mjs --check
```

CI runs the same commands on every pull request, plus `npm pack --dry-run`. `packages/hacklet/README.md` is the page npm shows and is written from this repository's `README.md`. After you edit `README.md`, run `node scripts/package-readme.mjs` and commit both files.

A change to what applet or servelet authors can do also updates the matching guide in `factory/` in the same pull request. An agent that reads a guide promising a feature that doesn't exist will build an app that breaks.

## Pull requests and releases

- Branch names are `<type>/<name>`, with the type `feat`, `fix`, `proto`, `chore`, `docs` or `backup`. Use the same name as the matching Moksha branch when a task spans both.
- Commit messages read `feat/(<area>): short message`, such as `feat/(sdk): add watch ranges`.
- Pull requests go to `develop`. A Moksha pull request that needs a Hacklet change says so ("Needs nirvanacp/hacklet#9"), and the Hacklet one is opened first.
- The maintainers choose versions and merge. A merge to `main` publishes `hacklet` to npm when its version is new, then tags the commit `hacklet-v<version>`. Moksha's `main` must pin such a tag.

The full workspace rules, including worktrees and the git hooks, are in `AGENTS.md` in the Moksha repository.
