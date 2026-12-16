# Hacklet servelet factory

A servelet is an app's own backend: a small CRUD service in Go with its own SQLite database. Hacklet runs it on the phone as a WebAssembly module, so the app's records stay on the device and need no server, address or token. The applet calls it like any declared service.

Example request to an agent:

> Read AGENTS.md. Build an app for https://example.com that keeps my reading list with tags, sorted by date added, and lets me search it.

## Read this first

| Need | Read |
| --- | --- |
| Give a coding agent its instructions | [AGENTS.md](AGENTS.md) |
| Build a servelet from a feature description | [hacklet-build-servelet](skills/hacklet-build-servelet/SKILL.md) |
| Routes, bodies, errors, ids, revisions and paging | [Principles](guides/principles.md) |
| Tables, migrations, indexes and transactions | [Data](guides/data.md) |
| Project layout, the Go library and frameworks | [Go](guides/go.md) |
| `servelet.json`, the applet's service config, the ABI and limits | [Contract](guides/contract.md) |
| Check a servelet and its journey | [Verification](guides/verification.md) |
| The files `hacklet servelet create` starts from | [Templates](templates/README.md) |

## Tools

You need Node 24.15.0 or later and Go 1.24 or later on `PATH`. The `hacklet servelet` command comes from the `hacklet` package on npm, which also carries the Go library, so you never `go get` it. You do not need the framework or app repositories.

```sh
npx hacklet servelet create servelets/notes --name "Notes store"
npx hacklet servelet check servelets/notes
npx hacklet servelet run servelets/notes --port 8790
```

`create` takes the servelet id from the directory name unless you pass `--id`. Inside an applet repository `npx hacklet servelet` runs the applet's installed copy of `hacklet`; elsewhere it fetches `hacklet` from npm. `build` and `check` need Go.

## Where servelets live

An applet names its servelet by id in its service config (see [contract](guides/contract.md#the-applets-service-config)). For each id, the tools use the first matching directory under the applet's own `servelets/`, then each `--servelets <directory>` in argument order, then each `HACKLET_SERVELETS_DIR` entry (separated by `:` on Unix or `;` on Windows), then each ancestor's `servelets/` from nearest to farthest.

So a servelet can sit in the applet's own repository, in a `servelets/` directory beside it, or in a separate repository you check out anywhere and name with `--servelets` or `HACKLET_SERVELETS_DIR`. `npm run build` does not pass `--servelets`, so for a separate checkout set `HACKLET_SERVELETS_DIR` or run `npx hacklet applet build . --servelets <directory>`. When the servelets live in another repository, the applet repository's check and release workflows need that repository, the commit and the Go version, as the applet guide [publishing](../applets/guides/publishing.md#set-up-a-repository) describes.
