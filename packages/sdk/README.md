# @nirvanacp/sdk

The SDK an applet's code uses inside Genesis. An applet is a phone app that runs in the Genesis Android app on top of a live website. Genesis loads the website in one or more contexts and shows the applet's own screens over it.

A context is one WebView, or GeckoView, with its own history; an applet has one to three. The SDK lets the applet's screens read those pages, act on them, and use what the phone offers: storage, services, notifications, files, downloads, sharing and links.

The package has four entry points:

| Import | Runs in | What it holds |
| --- | --- | --- |
| `@nirvanacp/sdk` | The applet UI | `connect`, the `genesis` object, context handles, locator builders, errors |
| `@nirvanacp/sdk/react` | The applet UI | `mount`, the provider and the React hooks |
| `@nirvanacp/sdk/router` | The applet UI | `createRouter`, which decides between the applet's screen and the website |
| `@nirvanacp/sdk/page` | The website page | `definePageModule` and the reader builders for the applet's page module |

## Install

```sh
npm install @nirvanacp/sdk@0.3.0 --save-exact
```

React is an optional peer dependency (`react` and `react-dom` 19.3.1 or a later 19.x). Only `@nirvanacp/sdk/react` needs it. The package is an ES module with TypeScript types and depends only on `@nirvanacp/let`.

Most applets start from `npx @nirvanacp/applet-tools create`, which installs the SDK and sets up the build. The SDK runs only inside Genesis: outside it, `connect()` has no bridge to talk to.

## Usage

### A page module

The page module runs inside the website page. Its readers turn the page into JSON records, and its commands decide inputs. `applet.json` names its source in `build.page`.

```ts
// src/page.ts
import { definePageModule, list } from "@nirvanacp/sdk/page";

export interface Story { title: string; url: string }

export default definePageModule({
  readers: {
    stories: list<Story>({
      root: "#hnmain",
      items: "tr.athing",
      key: row => row.id,
      read: row => {
        const link = row.querySelector(".titleline > a") as HTMLAnchorElement | null;
        return { title: link?.textContent ?? "", url: link?.href ?? "" };
      },
      more: "a.morelink",
    }),
  },
});
```

Readers must be synchronous and pure. They read only their element, its descendants and the nodes `extent` names.

### The applet UI with React

```tsx
// src/main.tsx
import { record } from "@nirvanacp/sdk";
import { mount, useGenesis, useRouter, useWatch } from "@nirvanacp/sdk/react";
import type { RouterRoute } from "@nirvanacp/sdk/router";
import type { Story } from "./page";

const ROUTES: RouterRoute[] = [{ id: "front", pattern: "/", screen: "front", context: "primary" }];

function Front() {
  const genesis = useGenesis();
  const stories = useWatch<never, Story>("front:stories", { reader: "stories" }, { context: "primary", when: [{ pattern: "/" }] });
  if (stories.status === "error") return <p role="alert">This page couldn't be read.</p>;
  if (stories.status === "loading") return <p role="status">Loading…</p>;
  return (
    <ul>
      {stories.order.map(key => (
        <li key={key}>
          <button onClick={() => genesis.context("primary").click(record("front:stories", key, ".titleline > a"), { navigates: true })}>
            {stories.records[key].title}
          </button>
        </li>
      ))}
    </ul>
  );
}

function App() {
  const { screen } = useRouter();
  return screen?.id === "front" ? <Front /> : null;
}

void mount(<App />, { router: { routes: ROUTES } });
```

A URL without a route shows the website itself, so `App` renders only the routed screens.

### Without React

```ts
import { connect, css } from "@nirvanacp/sdk";

const genesis = await connect();
const primary = genesis.context();
const title = await primary.read<{ text: string } | null>({ one: css("h1"), fields: { text: { take: "text" } } });
document.body.textContent = title?.text ?? "";
genesis.ready();
```

## API: `@nirvanacp/sdk`

### Connecting

| Export | Meaning |
| --- | --- |
| `connect(options?)` | Opens the session and resolves with the `Genesis` object. `options.transport` defaults to the WebView bridge, and `options.url` to `location.href` |
| `openSession(transport, url)` | The lower-level session that `connect` wraps |
| `webViewTransport()` | The default transport |
| `GenesisError` | An `Error` with a `code`, one of core's `ERROR_CODES` |
| `ServiceError` | A `GenesisError` from a service request the shell could not complete |
| `serviceMessage(error)` | A message fit to show the user for a service failure |

### The `Genesis` object

| Member | Meaning |
| --- | --- |
| `appletId`, `revision`, `manifest` | The installed applet and its revision |
| `limits` | The host's limits, below |
| `compat` | The host's compatibility table |
| `contextIds` | The context ids, in manifest order |
| `context(id?)` | A `ContextHandle`, the first context by default. An unknown id throws `NOT_FOUND` |
| `forgetCached(contextId?)` | Forgets the page values Genesis keeps to show before a page reads, for one context or all |
| `entities` | The `EntityStore` of records filed by watches with `entity: { kind, key? }`; the newest record of each entity, up to `ENTITIES_MAX` (2000), in memory only. `forget()` clears it |
| `setActiveContext(id)` | Tells Genesis the context the applet shows now, which it never discards; the router calls it, and an applet without the router calls it once at start and on each switch. Sent only where `limits.discard` is true. A discarded context becomes unbound and loading, and its watches keep their data, stale, until its page binds again |
| `website` | `state.shown` (the context whose website shows, or null), `show(contextId)`, `hide()`, `subscribe(listener)`, and `on(event, listener)` for `viewWebsite`, `done` and `showContext` |
| `onBack(handler)` | Handles Android Back. The latest handler runs first, and the first that returns true consumes Back. When none does, Genesis leaves the applet. Handlers must answer at once |
| `leave()` | Leaves the applet, after a Back the applet consumed to ask the user first |
| `saved` | The state saved before Genesis recreated this UI, or undefined |
| `save({ router?, app? })` | Saves UI state for the next recreation. Each key replaces its earlier value, and writes are debounced by 500 ms |
| `storage` | Document storage, below |
| `services` | Service requests, below |
| `notifications` | Notifications, below |
| `files`, `downloads`, `share(input)`, `links` | User actions, below |
| `ready()` | Reports the first layout; Genesis then shows the UI |
| `onResume(listener)`, `onSuspend(listener)`, `onRetired(listener)` | The applet came back, is going to the background, or this document was retired. Each returns an unsubscribe function |
| `retired` | True once the document is retired |
| `debug(event, data?)` | Writes `app.<event>` to the applet's debug log when the user turned it on. Put names, counts, durations and codes in `data`, never page text or user data |

`limits`:

| Limit | Default |
| --- | --- |
| `rpcDeadlineMs` | 15 000 |
| `messageMaxBytes` | 262 144 |
| `pageMaxBytes` | 196 608 |
| `patchMaxBytes` | 65 536 |
| `patchRecordsMax` | 200 |
| `storedDocumentMaxBytes` | 32 768 |
| `pendingRequestsMax` | 32 |
| `documentReadyMs` | 15 000 |
| `navigationJoinMs` | 1 000 |
| `publishQuietMs` | 150 |
| `publishMaxDelayMs` | 1 000 |
| `actionTimeoutMs` | 15 000 |
| `backAnswerMs` | 300 |
| `historyEntriesMax` | 16 |
| `watchesMax` | 32 |

A page watch publishes a batch once the page has been quiet for `publishQuietMs`, and at the latest `publishMaxDelayMs` after its first change. Until a watch's first completed read (one that finds the watch's root or fails, whatever its value, including an empty list, `null` or `false`), a change reads that watch alone at once, without the quiet window, so its first rows reach the client as soon as the page renders them; the wait lasts at most `documentReadyMs`. The other watches, and that watch once its read completed, keep the quiet window.

The host also sends `inputBurst` and `inputRefillMs`, which limit inputs per second, and the flags `trustedInput`, `userActions`, `grants` and `activity`. A call that the host has not answered after its deadline plus 2 seconds rejects with `DEADLINE`.

### Context handles

`genesis.context(id)` returns a `ContextHandle`.

| Member | Meaning |
| --- | --- |
| `id`, `state`, `subscribe(listener)` | `state` is `{ id, url, generation, view, bound, loading, index, canGoBack, canGoForward, error }` |
| `navigation`, `onNavigated(listener)` | The last navigation |
| `navigate(url, { mode?, sameDocument?, linkHint? })` | Loads a URL on a declared origin. `mode` is `push` (default) or `replace`. `linkHint: "absent"` tells Genesis the page shows no link to the URL, so it skips looking for one; `"present"` says it does; omitted, Genesis looks as before. An older Genesis ignores it |
| `back(steps?)`, `forward()`, `reload()` | History |
| `info()` | The page's `url`, `title`, `readyState`, `view`, `scroll` and `viewport` |
| `read(spec)` | Reads a `ReadSpec` once |
| `inspect(target)` | Describes the element a locator finds |
| `wait(condition, timeoutMs)` | Waits for `{ target, state }`, `{ url: UrlGuard }` or `{ read }` |
| `scroll(to, { target? })` | Scrolls the page or an element |
| `click(target, { gesture?, count?, at? })` | `gesture` is `click`, `tap` or `mouse`; `count` 1 or 2 |
| `longPress(target, { ms?, at? })`, `hover(target)`, `unhover()`, `focus(target)`, `blur(target)` | Pointer and focus inputs |
| `fill(target, value)`, `type(target, text)` | Sets a field's value, or types into it key by key |
| `press(key, { target?, modifiers? })` | Presses a key |
| `select(target, { values?, labels? })`, `check(target, checked)`, `submit(target)` | Form inputs |
| `attachFiles(target, files, { via? })` | Gives picked files to a file input, or drops or pastes them (`via`: `input`, `drop` or `paste`) |
| `run(steps, { until?, navigates?, expect?, deadlineMs?, timeoutMs? })` | Runs several steps in order |
| `invoke(command, args?, { target?, expect?, navigates?, deadlineMs?, onNavigate? })` | Runs a command of the page module, settled within `deadlineMs` |
| `command(command, args?, options?)` | As `invoke`, answering `done`, `failed` or `retry`; never rejects, never outlives its deadline |
| `call(op, args?, options?)` | Sends any page operation |
| `pending(target?)`, `subscribePending(listener)`, `cancel()` | Inputs still under way |
| `allow(kind)`, `onGrantEnded(listener)` | One-time grants, below |
| `hold(level?)` | Keeps the context `running` or `awake`; returns a release function. `awake` lasts at most 30 s |
| `watch(id, spec, { when?, persist? })` | Opens a watch, below |
| `resync()` | Asks every watch for a fresh snapshot |
| `forget({ current?, keepInputs? })` | Drops the state kept for earlier pages |

Every input takes `InputOptions`:

| Option | Meaning |
| --- | --- |
| `timeoutMs` | How long to wait for the target to be actionable; 0 by default |
| `force` | Skips the actionability checks |
| `input` | `synthetic` (default) or `trusted`. Trusted input works for `click`, `hover`, `unhover`, `type` and `press`, and answers `INPUT_UNAVAILABLE` where it cannot |
| `until` | Evidence that the input took effect: `{ target, state }` with `attached`, `visible`, `hidden` or `detached`, or `{ read }` |
| `expect` | `{ url?, notUrl?, read? }`, checked after the input |
| `navigates` | The input is expected to navigate |

An input resolves with an `ActionResult`: `outcome` is `observed`, `failed`, `cancelled` or `unknown`, with `code`, `message`, `completedSteps`, `partial`, `reason`, `noop` and `exhausted` where they apply. Inputs never fill password, one-time code or payment fields (`PROTECTED_FIELD`).

A `run` step is one of `click`, `longPress`, `hover`, `unhover`, `focus`, `blur`, `fill`, `type`, `press`, `select`, `check`, `attachFiles` and `scroll`. `navigate` and `submit` may only be the last step.

A grant lets the website do one thing it would otherwise be refused: `fullscreen`, `download`, `window`, `handoff` or `location`. It lasts 5 seconds unused. While the context's website is shown, `allow` answers with `expiresInMs: 0`, because the user acts on the page directly.

### Watches

A watch keeps a read up to date as the page changes. `context.watch(id, spec, options)` returns `{ id, get(), subscribe(listener), resync(), close() }`. `get()` returns a `WatchValue`:

| Field | Meaning |
| --- | --- |
| `status` | `loading`, `ready` or `error` |
| `value` | The value of a `one` or `value` read |
| `order`, `records` | The keys and records of a `list` read |
| `complete` | False while the list's `more` link is present |
| `truncated` | The read was cut at a limit |
| `stale` | The value comes from an earlier page or from the persisted copy |
| `idle` | The watch is not reading because the URL does not match `when` |
| `error`, `view`, `updatedAt` | The last error, the page view, and the time of the last update |
| `bound` | The value was read from the page the context is on or is going to; false for earlier copies, persisted values and before the first read. A watch opened while a navigation is under way never presents the page being left |

A navigation of the context (`navigate`, `back`, `forward`) makes every watch show what belongs to the page it goes to at once: that history entry's earlier copy, stale, or an empty `loading` value, until the new page's first read.

`when` is a list of URL guards (`{ pattern, query? }`); the watch reads only on matching pages. `persist: true` keeps the last value on the phone for up to 7 days and shows it, marked stale, when the applet starts again. `entity: { kind, key? }` files each record the watch presents in `genesis.entities`, under its record key or its field `key`; a `one` read is filed only with `key`. Opening the same id with another specification fails with `CONFLICT`. At most 32 watches may be open.

`watchStatus(value)` turns a `WatchValue` into a `DataStatus`: `empty`, `loading`, `fresh`, `stale` or `failed`. `createWatchStore` and `emptyWatchValue` are the store the hooks use.

### Locators and fields

| Builder | Result |
| --- | --- |
| `css(selector, options?)` | Elements matching a CSS selector |
| `role(role, accessibleName?, options?)` | Elements with an ARIA role and optional accessible name |
| `text(value, options?)` | Elements whose text contains `value`, or equals it with `exact` |
| `record(watchId, key, selector?)` | The element of one record of an open list watch, optionally a descendant |
| `field.text`, `field.ownText`, `field.exists`, `field.count`, `field.number`, `field.url`, `field.value`, `field.checked`, `field.visible`, `field.rect` (each `(at?, options?)`) | A field that takes that value from the element at the CSS selector `at` |
| `field.attr(name, at?, options?)` | A field that takes an attribute |

Locator options are `exact`, `within`, `has`, `nth`, `frame`, `pierce` and `strict`.

### Storage

`genesis.storage` is a small document store on the phone, separate for each applet. It needs `"capabilities": { "storage": true }`; without it every call fails with `CONFIGURATION_REQUIRED`.

| Method | Result |
| --- | --- |
| `get(collection, key)` | `{ document, namespaceRevision }`; `document` is `{ key, value, revision, updatedAtMs }` or null |
| `list(collection, { afterKey?, limit? })` | `{ entries, nextAfterKey, namespaceRevision }`; `limit` is 1 to 100, 100 by default |
| `commit({ checks?, puts?, deletes? })` | `{ namespaceRevision }`; the batch applies all or nothing |
| `onChanged(listener)` | `{ changes, namespaceRevision }` after each commit |

A check is `{ collection, key, expectedRevision }`, with `expectedRevision: null` for an absent document. A failed check fails the commit with `CONFLICT`.

| Limit | Value |
| --- | --- |
| Collection name | 1 to 64 of `a-z`, `0-9` and `-`, starting with a letter |
| Key | 1 to 512 bytes |
| Document value | 32 768 bytes of JSON, else `DOCUMENT_TOO_LARGE` |
| Puts and deletes per commit | 64, else `QUOTA_EXCEEDED` |
| Checks per commit | 128, else `QUOTA_EXCEEDED` |
| Commit message | 256 KiB |

```ts
const { document } = await genesis.storage.get<{ done: boolean }>("tasks", "milk");
await genesis.storage.commit({
  checks: [{ collection: "tasks", key: "milk", expectedRevision: document?.revision ?? null }],
  puts: [{ collection: "tasks", key: "milk", value: { done: true } }],
});
```

### Services and servelets

`genesis.services.request(serviceId, path, { method?, body? })` calls a service the manifest declares in `capabilities.services`. It resolves with `{ status, body }`. A service is either remote, a server of your own, or local: a servelet, a Go backend that Genesis runs on the phone. There is no separate servelet API; a servelet is reached as a local service.

| Rule | Value |
| --- | --- |
| Methods | `GET` (default), `POST`, `PUT`, `PATCH`, `DELETE` |
| Path | Starts with exactly one `/` |
| Body | Any JSON value; `null` by default |
| HTTP error statuses | Resolve as responses |
| Shell failures | Reject with `ServiceError` |

A `ServiceError` has one of these codes: `CONFIGURATION_REQUIRED` (the service is not declared or not set up), `AUTHENTICATION_FAILED`, `CERTIFICATE_FAILED`, `SERVICE_UNREACHABLE`, `DEADLINE`, `SERVICE_FAILURE` or `QUOTA_EXCEEDED`. For all of them, `serviceMessage(error)` returns "This feature is temporarily unavailable. Try again in a moment."

```ts
import { ServiceError, serviceMessage } from "@nirvanacp/sdk";

try {
  const { status, body } = await genesis.services.request<{ id: string }>("notes", "/v1/notes", { method: "POST", body: { text: "Hello" } });
  if (status === 201) console.log(body.id);
} catch (error) {
  if (error instanceof ServiceError) alert(serviceMessage(error));
}
```

### Notifications

Notifications need `capabilities.notifications`.

| Method | Meaning |
| --- | --- |
| `post({ id, title, body?, url? })` | Posts or replaces a notification; resolves with `{ posted }`. `id` is 1 to 64 of `A-Za-z0-9._-`, `title` at most 120 characters, `body` at most 500, and `url` an https URL on one of the applet's origins, opened on tap |
| `enable()` | Turns the applet's notifications on, asking Android for permission when needed; resolves with whether they are on. It is a user action |

A notification shows only when the user turned the applet's notifications on. A background poll, which posts while the applet is closed, needs a remote service.

### User actions

These calls run only within 3 seconds of a tap on the applet UI. Call them straight from the tap's handler, or they reject with `USER_ACTION_REQUIRED`.

| Call | Meaning |
| --- | --- |
| `files.pick({ accept?, multiple? })` | Opens Android's picker. Resolves with `{ id, name, type, size, previewUrl }[]`, empty when the user cancels. At most 16 `accept` entries and 16 files of 64 MiB each |
| `files.release(ids)` | Lets go of picked files |
| `previewUrl(id)` | `/genesis-files/<id>`, to show a picked image in the UI |
| `downloads.save({ context, url, filename? })` | Saves to Downloads: an https URL without credentials, fetched with the context's cookies, or a `data:` URL of at most 245 760 characters. `filename` is 1 to 128 characters with no slash or control character |
| `share({ title?, text?, url? })` | Opens Android's share sheet. At least one field; `title` at most 200 and `text` at most 4000 characters |
| `links.openExternal(url)` | Opens a `mailto`, `tel`, `sms`, `smsto`, `geo`, `intent` or `https` URL in another app |

One `attachFiles` call sends at most 128 MiB.

## API: `@nirvanacp/sdk/router`

The router keeps the applet's screens and the website in step. It reads which route each context's URL matches, opens the route's `ready` read on the page, and decides for each context whether the applet's screen or the website shows.

```ts
import { connect } from "@nirvanacp/sdk";
import { createRouter } from "@nirvanacp/sdk/router";

const genesis = await connect();
const router = createRouter(genesis, {
  routes: [
    { id: "front", pattern: "/", screen: "front", context: "primary" },
    { id: "item", pattern: "/item", query: ["id"], screen: "item", ready: { one: { css: ".fatitem" }, fields: { ok: { take: "exists" } } } },
    { id: "submit", pattern: "/submit", website: true },
  ],
  screens: ["settings"],
});
router.subscribe(() => console.log(router.screen()));
```

`createRouter(genesis, options)` takes:

| Option | Meaning |
| --- | --- |
| `routes` | `RouterRoute[]`, in match order |
| `screens` | Overlay screens: applet screens with no website page |
| `account` | `{ signedIn: ReadSpec, signInUrl?: (url) => string \| null }`. `signedIn` reads a value that names the account while signed in, a falsy value while signed out, and `null` when the page shows neither |
| `decide(context, route)` | Replaces the default presentation rule; returns `custom` or `website` |
| `navigation` | `"load"` (default) or `"inPage"`: the `navigation` of every route that sets none |
| `viewTransitions` | Cross-fades screen changes with View Transitions, where the engine has them and the user has not asked for reduced motion. Off by default |

A `RouterRoute`:

| Field | Meaning |
| --- | --- |
| `id`, `pattern`, `query?` | As in core's route matching: literal and `:name` segments, an optional trailing `*`, and required query keys |
| `screen?` | The screen that renders it; the route id by default |
| `context?` | The context `navigate({ url })` uses for this route from a tab's start page or an overlay screen |
| `ready?` | A read; the page is ready once its value is truthy. Without it, a bound page is ready |
| `requiresAccount?` | The page reports `auth` while `account.signedIn` is falsy, and the router opens `signInUrl` |
| `website?` | Always shows the website for this route |
| `onError?: "applet" \| "website"` | What an error, or a page loading past its deadline, shows: the applet screen (`"applet"`, the default) or the website |
| `navigation?: "load" \| "inPage"` | How `navigate({ url })` reaches a same-origin page of this route: `"inPage"` asks the website to route in its page, where `limits.inPageNavigation` is true, and reloads a page that then fails or misses its deadline once. `RouterOptions.navigation` is the default of every route; `"load"` when unset. `sameDocument` on the call wins |

The `Router`:

| Member | Meaning |
| --- | --- |
| `state`, `version`, `subscribe(listener)` | The coordinator state; `version` grows on every change |
| `screen()` | `{ key, id, params, context, overlay }` to render, or null when the active context shows a URL without a route |
| `status(contextId?)` | `{ status, routeId, params, stale, error, signedIn, url }`; `status` is `loading`, `ready`, `error`, `auth` or `unsupported` |
| `presentation(contextId?)` | `custom` or `website` |
| `revealed()` | The context whose website shows, or null |
| `navigate(target)` | Below |
| `select(contextId)` | Switches tabs. Selecting the shown tab first takes back an open push or replace of it, as Back does; then it returns the tab to its start page, or, when it is already there, calls the `onScrollToTop` listeners |
| `back()` | In-app Back, below |
| `reload(contextId?)` | Reloads a context |
| `viewWebsite(contextId?)`, `done(contextId?)` | Shows a context's website until `done` |
| `setLeaveGuard(message)` | Asks for confirmation before Back or a navigation leaves the current screen; `null` clears it |
| `onConfirmLeave(handler)` | Replaces the default `confirm()` prompt with `(message, leave) => void` |
| `onScrollToTop(listener)`, `onDone(listener)` | Each listener receives the context id |
| `visit()` | `{ key, startedAt, from }` of the shown screen's visit: `from` is `navigate`, `select`, `back`, `page` (the website moved) or `start` |
| `destroy()` | Closes the router's watches and handlers |

### Navigating

`navigate` takes one of two targets:

| Target | Meaning |
| --- | --- |
| `{ url, context?, mode?, sameDocument?, linkHint?, skipGuard? }` | Loads a URL, resolved against the active context's URL. `linkHint` is passed to `ContextHandle.navigate`. Without `context`, a route's `context` applies from a tab's start page or an overlay screen; elsewhere the active context keeps the navigation in its own history |
| `{ screen, params?, mode?, skipGuard? }` | Opens an overlay screen. `mode` is `push` (default), `replace` or `root` |

When the target context already shows that URL and `mode` is `push`, the router selects that context instead of adding a history entry.

`skipGuard: true` navigates without asking the leave guard, and clears the guard. Use it when the guard should catch only Back, such as a guard that clears a selection, and a tap should open the next screen at once:

```ts
router.setLeaveGuard("Discard your selection?");
// A tap on a row opens it without the prompt:
router.navigate({ screen: "detail", params: { id: "42" }, skipGuard: true });
```

`navigate` throws `NOT_FOUND` ("No screen X") for a screen not in `screens`, `INVALID_ARGUMENT` for a URL that does not parse, and `NOT_FOUND` for an unknown context.

### Back

Android Back and in-app `back()` follow the same order:

1. When a leave guard is set, ask for confirmation.
2. Close the top overlay screen.
3. Leave a sign-in page the router opened.
4. Go back in the active context's history.

When none of these applies, Android Back leaves the applet. In-app `back()` never leaves the applet. On the first history entry of a context that is off its start page, such as a page restored or opened from a link, it navigates to the start page, replacing the entry. When the context is already on its start page, it does nothing.

### Presentation

By default a context shows the applet's screen when its URL matches a route and its page is ready or still loading within its deadline. It shows the website when no route matches, when the route says `website`, when the user chose View website, or, for a route with `onError: "website"`, when the page fails or stays loading past its deadline. Otherwise the applet screen stays and draws its own loading and error states.

## API: `@nirvanacp/sdk/react`

| Export | Meaning |
| --- | --- |
| `mount(element, { container?, router?, transport?, url? })` | Connects, creates the router from `router` options when given, renders `element` into `container` (by default `#root`, or a new `div` in the body), reports ready after two animation frames, and unmounts on retire. Resolves with `{ genesis, router }` |
| `GenesisProvider({ genesis, router?, children })` | Provides both to the hooks when you do not use `mount` |
| `useGenesis()` | The `Genesis` object |
| `useContextState(contextId?)` | The context's `ContextState`, re-rendering on change |
| `useWatch(id, spec, { when?, persist?, context? })` | Opens a watch and returns its `WatchValue`. Until the watch opens it returns an empty `loading` value |
| `useWatchStatus(id, spec, options?)` | The watch's `DataStatus` |
| `useRecord(watchId, key, contextId?)` | One record of an open list watch; re-renders only when that record changes |
| `useEntity(kind, key)` | The newest record of an entity filed by a watch with `entity`, from any context; re-renders only when it changes |
| `useScreenData({ watches, select, emptyWhen?, waitWhen?, seed?, context? })` | Opens a screen's watches and returns `{ phase, data, refreshing, error }`: `phase` is `auth`, `fresh`, `empty`, `error`, `stale`, `seed` or `loading`, the first that applies. A visit of the screen that reached `fresh` stays `fresh` while the page reads again. While it is in front and a required watch has no bound data, and `emptyWhen` has not proven the page empty, or while `waitWhen(values)` returns true because the page still owes the screen something although every required watch is bound, the router holds the page (so a screen whose required watch is a list must pass `emptyWhen`; without it an empty list is `fresh` and stays held), also past the readiness deadline: awake for at most 30 s per visit, then `running` |
| `useCommand(name, contextId?)` | `(args, options) => Promise<ActionResult & { value? }>` that runs a page module command. It never rejects |
| `useBoundedCommand(name, contextId?)` | `(args, options) => Promise<CommandResult>` with `outcome` `done`, `failed` or `retry`, settled within `deadlineMs` (default and maximum `limits.actionTimeoutMs`). `onNavigate: "retry"` runs a command that did not reach the page again on the next bound page |
| `usePending(target?, contextId?)` | The inputs under way, for a target or all |
| `useRouter()` | A `RouterView`: `active`, `screen`, `revealed`, `status`, `presentation`, `state`, `navigate`, `back`, `select`, `reload`, `viewWebsite`, `done`, `setLeaveGuard` and `onConfirmLeave`. Throws without a router |
| `useRecords(collection, { storage? })` | `{ records, loading, error, put(key, value, expectedRevision?), remove(key), commit(batch) }` over `genesis.storage`. Writes are checked against revisions and run one at a time per key |
| `useService(serviceId)` | `request(path, { method?, body? })` for one service |
| `useGrant(contextId?)` | `{ grant, allow(kind) }`; `grant` is the kind currently granted, or null |
| `useHold(active, { context?, level? })` | Holds the context while `active` is true |
| `useNotifications()` | `genesis.notifications` |
| `useFilePicker()` | `{ files, pick(options), remove(id), clear() }`; releases the files on unmount |
| `useScrollMemory()` | A ref callback that saves an element's scroll position per screen and restores it, trying for up to 10 s. It keeps 64 positions |
| `ScrollMemory` | A `div` that uses `useScrollMemory` |
| `VirtualList({ keys, estimateHeight, renderItem, overscan?, className?, id?, columns?, gap?, recycle? })` | Renders only the rows near the viewport; `overscan` is 8 by default. `columns` above 1 lays the keys out as a grid whose rows are as tall as their tallest cell, `gap` pixels apart. `recycle` (off by default) reuses a scrolled-out row's elements and component instances for the row scrolled in; only for rows without state of their own, such as playing media or a `useState` |
| `useLoadMore(command, { deadlineMs?, context?, args?, isDone?, after? }?)` | `{ state, load }` for a command that loads a list's next page: `state` is `idle`, `loading`, `failed` or `done`; `load()` runs one bounded call at a time; with `after` (the list's last key, or `null` while it is empty or not `fresh`) it skips an empty list and does not repeat a `retry` until the last row changes; a navigation or the screen leaving resets it |
| `useAppResume(callback)` | Runs `callback` when the applet resumes and when the user leaves a website with Done |
| `createRouter`, `watchStatus` | Re-exported |

Hooks that take an optional `contextId` use the router's active context without one, or the first context when there is no router. Hooks used outside `mount` or `GenesisProvider` throw "Genesis hooks need mount or GenesisProvider".

## API: `@nirvanacp/sdk/page`

| Export | Meaning |
| --- | --- |
| `definePageModule({ readers?, commands? })` | Checks the module and returns it. The source file's default export must be its result. It throws `Page module <path> <message>` at the first bad field |
| `list({ root, items, key, read, extent?, more?, virtualized? })` | A list reader: `items` inside `root`, each keyed by `key(item)` and read by `read(item, args)` |
| `one({ root, read })` | A reader of one element; no match reads `null` |
| `value(read, { root? })` | A reader of any JSON value from `read(document, args)` |
| `textOf(element, { rendered? })` | The element's rendered text, `innerText`, as the `text` take reads it; it lays out the page on each call. `{ rendered: false }` reads it without layout instead: block elements and `<br>` break lines, white space collapses, and elements hidden by their own `hidden`, `aria-hidden="true"` or inline `display: none` are left out, but text a stylesheet hides is included |
| `startAgent` | Starts the page agent. The build injects it; applets do not call it |

Every reader also takes `dependsOn` (selectors outside the root that the read depends on), `fields` (read again on `input` and `change` events) and `measure` (read again when an element changes size). Once every open watch has found its root and its `dependsOn` nodes, attribute and text changes are observed only under those roots, the `dependsOn` nodes and the items' `extent` nodes, so a read must not depend on anything else; added and removed nodes are observed in the whole document. While a watch has no root yet, every change in the whole document is observed.

A command is `(ctx, args) => result`, where `ctx` is `{ document, url, element, args }` and `element` is the element of the call's `target`. It must be synchronous and change nothing itself. It returns one of:

- a JSON value;
- `{ satisfied: true }`, when the wanted state already holds;
- `{ steps, until?, navigates?, deadlineMs? }`, for the agent to run.

Reader and command names match `/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/`.

## Limits and errors

Calls reject with a `GenesisError` whose `code` is one of the codes listed in `@nirvanacp/let`. The codes an applet most often handles:

| Code | When |
| --- | --- |
| `NOT_READY`, `CONTEXT_REPLACED` | The page is loading or changed. The SDK retries the call on the next document until its deadline, and rejects only when none comes |
| `TARGET_NOT_FOUND`, `AMBIGUOUS_TARGET`, `NOT_ACTIONABLE` | The locator found nothing, too much, or an element that cannot take input |
| `USER_ACTION_REQUIRED` | A user action ran more than 3 s after a tap |
| `RATE_LIMITED` | Too many inputs in a burst |
| `QUOTA_EXCEEDED` | Too many open requests or watches |
| `RETIRED` | The document was retired |

## Compatibility

Version 0.3.0 works with Genesis 0.3.0. An applet must depend on exactly the version its tools check, and `let-applet check` fails with `APPLET_INCOMPATIBLE` when the installed SDK differs. Genesis refuses a bundle built for another protocol or page control API version.

## Licence

MIT. Source: [github.com/nirvanacp/let](https://github.com/nirvanacp/let), in `packages/sdk`.
