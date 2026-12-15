# hacklet servelet

The command-line tools for Hacklet servelets, in the `hacklet` package. A servelet is a small backend, written in Go, that the Hacklet app runs on the phone. The tools compile it to WebAssembly and gives it a SQLite database. An applet calls it as a local service, with `hacklet.services.request`, and no server or network is involved.

The command is `hacklet servelet`. It creates a servelet, builds it to `servelet.wasm`, checks it, and runs it on your computer over HTTP for testing.

## Install

```sh
npm install --save-exact hacklet@0.0.3
```

Or run it once with `npx hacklet@0.0.3 servelet <command>`.

You need Node 24.15.0 or later, and Go 1.24 or later on `PATH` for `build`, `check` and `run`. The package carries the Go library (`github.com/nirvanacp/hacklet/go/servelet`) and the templates. Applet repositories already have it, since the applet tools ship in the same package.

## Quick start

A servelet lives in its applet's repository under `servelets/<id>/`, and the folder name must equal the servelet id.

```sh
npx hacklet servelet create servelets/notes --name Notes
npx hacklet servelet check servelets/notes
npx hacklet servelet run servelets/notes
curl -s localhost:8790/health
curl -s -X POST localhost:8790/v1/notes -d '{"id":"n1","title":"First","body":"Hello"}'
```

To use it from an applet, add a local service config, for example `backend/notes.json`:

```json
{ "serviceId": "notes", "runtime": "local", "servelet": "notes" }
```

Then declare the service in `applet.json`:

```json
"capabilities": { "services": [{ "id": "notes", "config": "backend/notes.json" }] }
```

`hacklet applet check` then checks the servelet too, and `hacklet applet build` puts `servelet.wasm` and `servelet.json` in the bundle. The applet calls it like this:

```ts
const { status, body } = await hacklet.services.request("notes", "/v1/notes?limit=10");
```

## Commands

Every command accepts `--json`, which prints the result as JSON.

### create

```
hacklet servelet create <directory> [--id <id>] [--name <name>] [--language go]
  [--framework default|chi|gin|echo] [--runtime local] [--engine wasm]
```

| Flag | Default | Meaning |
| --- | --- | --- |
| `--id` | the directory name | 1 to 64 of `a-z`, `0-9` and `-`. It must equal the directory name |
| `--name` | the id | 1 to 80 characters |
| `--language` | `go` | Only Go is implemented |
| `--framework` | `default` | The router: `default` (the standard library's `http.ServeMux`), `chi`, `gin` or `echo` |
| `--runtime` | `local` | Only `local`, on the phone, is implemented |
| `--engine` | `wasm` | Only `wasm`, inside Hacklet, is implemented |

The directory must be empty or missing (`TARGET_EXISTS`). It writes:

- `servelet.json`;
- `go.mod`;
- `main.go` and `store.go`, a notes API with `GET /health`, `GET` and `POST /v1/notes`, and `GET`, `PUT` and `DELETE /v1/notes/{id}`;
- `checks.json`;
- `README.md` and `.gitignore`.

`servelet.json`:

```json
{ "servelet": 1, "id": "notes", "name": "Notes", "language": "go", "framework": "default",
  "runtime": "local", "engine": "wasm", "healthPath": "/health" }
```

### build

```
hacklet servelet build <directory>
```

Writes `<directory>/dist/servelet.wasm`. It writes `dist/go.work`, which adds the Hacklet Go library, so `go.mod` names only the servelet's own requirements. It then runs `go mod download`, `go vet` and `go build` with `GOOS=wasip1 GOARCH=wasm`. Finally it checks that the module imports only WASI and the host's functions, and exports the servelet interface (version 1).

`go.mod` must not require `github.com/nirvanacp/hacklet/go/servelet` itself (`INVALID_SERVELET`).

### check

```
hacklet servelet check <directory>
```

Builds the servelet, starts it over a throwaway in-memory database, and sends `GET <healthPath>`, which must answer 2xx. Then it sends each request in `checks.json` in order and compares the status:

```json
[
  { "method": "GET", "path": "/health", "expectStatus": 200 },
  { "method": "POST", "path": "/v1/notes", "body": { "id": "n1", "title": "First" }, "expectStatus": 201 },
  { "method": "GET", "path": "/v1/notes/n1", "expectStatus": 200 }
]
```

Without `checks.json` only the health request runs. SQL failures do not stop the tools: they reach the servelet's Go code as errors (see the Go library). It prints every failed check with the status and body it got.

### run

```
hacklet servelet run <directory> [--port 8790] [--database <file>]
```

Builds the servelet and serves it on `http://127.0.0.1:<port>`, until you stop the process. The database is `<directory>/dist/run.sqlite3` by default and persists between runs.

| Request | Answer |
| --- | --- |
| A body that is not JSON | 400 `INVALID_JSON` |
| A body over 256 KiB | 413 `MESSAGE_TOO_LARGE` |
| A servelet failure | 502 with the error code |

Log lines print to stderr as `servelet: <line>`.

`check` and `run` execute the servelet's code in Node, with no time limit. Run only servelets you trust.

## How the runner differs from Hacklet

The runner is the same interface as Hacklet's host, with the same message limits:

| Limit | Value |
| --- | --- |
| Request body | 256 KiB |
| Reply body | 256 KiB |
| SQL rows per query | 10 000 |
| SQL reply | 4 MiB |

The differences:

| | Runner | Hacklet |
| --- | --- | --- |
| Caller | None: `servelet.Caller(r)` is empty | The id of the applet that sent the request |
| Time | No limit | 5 s per request |
| Memory | Node's | 256 MiB per servelet |
| Database | `:memory:` for `check`; one file for `run` | One database per servelet id, shared by the applets that bundle the same build of it |
| Erase | Never sent | `ERASE` when the user clears or removes an applet that shares the servelet |

## Errors

Errors print as `CODE: message`. A usage error exits with 2, and every other error with 1.

| Code | Meaning |
| --- | --- |
| `USAGE` | Wrong command or flags, a bad id or name, or a directory name that differs from the id |
| `TARGET_EXISTS` | `create` was given a directory that is not empty |
| `INVALID_SERVELET` | `servelet.json` is missing or not valid, or `go.mod` requires the Hacklet library |
| `SERVELET_NOT_FOUND` | No servelet of that id where the applet tools looked |
| `GO_NOT_FOUND` | Go is not on `PATH` |
| `GO_TOO_OLD` | Go is older than 1.24 |
| `GO_FAILED` | A Go command failed; its output follows |
| `INVALID_MODULE` | The module imports something the host does not provide, or lacks the servelet exports |
| `INVALID_CHECKS` | `checks.json` is not a list of `{ method, path, body?, expectStatus }` |
| `CHECK_FAILED` | The health request or a check failed |
| `SERVELET_FAILED` | The module failed to start or to answer |
| `MESSAGE_TOO_LARGE` | A request or reply is over its limit |
| `UNKNOWN_CHOICE`, `NOT_IMPLEMENTED` | A `create` choice that is unknown or not implemented |
| `INVALID_JSON` | `run` answers 400 with this code for a request body that is not JSON |

## JavaScript API

These come from `hacklet/tools/servelet`.

| Export | Meaning |
| --- | --- |
| `createServelet(directory, options)` | `create` |
| `buildServelet(directory)` | `build`; resolves with the declaration, the `.wasm` path, its size and SHA-256 |
| `checkServelet(directory)` | `check` |
| `runServelet(directory, { port?, database? })` | `run`; resolves with `{ serveletId, url, database, sha256 }` once listening |
| `inspectModule(bytes)` | Checks a module's imports and exports |
| `ServeletRunner.open(bytes, database, { log? })` | One instance; `handle({ method, path, body })` returns `{ status, body }`; `close()` |
| `runSql(db, text)` | Answers one SQL request from a module, over a `node:sqlite` database |
| `LIMITS` | `{ requestBytes, responseBytes, sqlRows, sqlReplyBytes }` |
| `readServelet(directory)` | Reads and validates `servelet.json` |
| `serveletsRoot(appletDirectory, options?)`, `locateServelet(appletDirectory, id, options?)` | First root or first matching id, respectively. For each id, the tools use the first matching directory under the applet's own `servelets/`, then each `--servelets <directory>` in argument order, then each `HACKLET_SERVELETS_DIR` entry (separated by `:` on Unix or `;` on Windows), then each ancestor's `servelets/` from nearest to farthest. Pass `options.servelets` as a string or array. |
| `GO_LIBRARY`, `TEMPLATES`, `HACKLET_ROOT` | Paths of the Go library and the templates, and of the Hacklet repository checkout the tools run from (null in an installed package) |
| `toolError(code, message)` | An `Error` with a `code` |

## Compatibility

`hacklet` follows semver. The app accepts a servelet by its numbers, not by the `hacklet` version: the tools build format 1 `servelet.json` and the servelet interface version 1, which the app checks before it runs a module. Update `hacklet` when you want a fix or a feature. The Go library's reference is in the framework repository at `go/servelet/README.md`.

## Licence

MIT. Source: [github.com/nirvanacp/hacklet](https://github.com/nirvanacp/hacklet), in `packages/hacklet/tools/servelet`.
