# hacklet/sdk

The SDK an applet's code uses inside Hacklet. An applet is a phone app that runs in the Hacklet Android app on top of a live website. Hacklet loads the website in one or more contexts and shows the applet's own screens over it.

A context is one WebView, or GeckoView, with its own history; an applet has one or more. Every context is a live website in memory, so declare only the ones the applet needs and start every one after the first with `"start": "lazy"`. The SDK lets the applet turn the data those pages load into its own screens, act on the pages, and use what the phone offers: storage, services, notifications, files, downloads, sharing and links.

The `hacklet` package has five SDK entry points:

| Import | Runs in | What it holds |
| --- | --- | --- |
| `hacklet/sdk` | The applet UI | `connect`, the `hacklet` object, context handles, locator builders, errors |
| `hacklet/sdk/react` | The applet UI | `mount`, the provider and the React hooks |
| `hacklet/sdk/data` | The applet UI, any renderer | `feedStore`, `createScheduler`, `derived` and `createEntities`: the data layer, with no UI framework |
| `hacklet/sdk/router` | The applet UI | `createRouter`, which decides between the applet's screen and the website |
| `hacklet/sdk/page` | The website page | `definePageModule`, `feed` and the other reader builders for the applet's page module |

## Install

```sh
npm install hacklet@0.0.1 --save-exact
```

React is an optional peer dependency (`react` and `react-dom` 19.3.1 or a later 19.x). Only `hacklet/sdk/react` needs it. The SDK is an ES module with TypeScript types, built on `hacklet/contracts`, and its bundled code runs in the browser only.

Most applets start from `npx hacklet applet create`, which installs `hacklet` and sets up the build. The SDK runs only inside Hacklet: outside it, `connect()` has no bridge to talk to.

## Usage

### A page module

The page module runs inside the website page. It copies the responses the site's own page receives with `page.net.tap`, or reads each parsed document with `page.onDocument`, turns them into small keyed records and publishes them to feeds. It never sends a request of its own. `applet.json` names its source in `build.page`.

```ts
// src/page.ts
import { definePageModule, feed, type PageRecordInput } from "hacklet/sdk/page";

export interface Story { title: string; url: string }

/** The normalizer: a pure function from the site's JSON to records. */
function readStories(json: unknown): PageRecordInput[] {
  const items = (json as { items?: { id?: unknown; title?: unknown; url?: unknown }[] }).items ?? [];
  return items.flatMap(item =>
    typeof item.id === "string" && typeof item.title === "string" && typeof item.url === "string" && item.url.startsWith("https:")
      ? [{ key: item.id, value: { title: item.title, url: item.url } satisfies Story }]
      : [],
  );
}

export default definePageModule({
  readers: {
    stories: feed({ persist: true, max: 100 }),
  },
  start(page) {
    page.net.block({ types: ["image", "media", "font"] });
    page.net.tap(["/api/stories"], response => {
      if (response.status !== 200) return;
      try {
        page.feed("stories").publish(readStories(JSON.parse(response.body)), { complete: true });
      } catch {
        // A body that does not parse publishes nothing.
      }
    });
  },
});
```

Normalizers are synchronous and pure. A `value()` reader still reads the document for facts such as the signed-in account.

### The applet UI with React

The data layer opens a store on the feed, and screens render the store:

```tsx
// src/main.tsx
import { connect } from "hacklet/sdk";
import { createScheduler, feedStore } from "hacklet/sdk/data";
import { HackletProvider, useRouter, useStore } from "hacklet/sdk/react";
import { createRouter } from "hacklet/sdk/router";
import { createRoot } from "react-dom/client";
import type { Story } from "./page";

async function start() {
  const hacklet = await connect();
  const router = createRouter(hacklet, { routes: [{ id: "front", pattern: "/", screen: "front", context: "primary" }] });
  const stories = feedStore<Story>(hacklet.context("primary"), "stories", { persist: true, scheduler: createScheduler() });

  function Front() {
    const { items, keys, status } = useStore(stories);
    const { navigate } = useRouter();
    if (items.length === 0) {
      if (status === "error") return <p role="alert">This page couldn't be read.</p>;
      return <p role="status">{status === "ready" ? "No stories." : "Loading…"}</p>;
    }
    return (
      <ul>
        {items.map((story, i) => (
          <li key={keys[i]}>
            <button type="button" onClick={() => navigate({ url: story.url })}>{story.title}</button>
          </li>
        ))}
      </ul>
    );
  }

  function App() {
    const { screen } = useRouter();
    return screen?.id === "front" ? <Front /> : null;
  }

  createRoot(document.getElementById("root")!).render(<HackletProvider hacklet={hacklet} router={router}><App /></HackletProvider>);
  requestAnimationFrame(() => requestAnimationFrame(() => hacklet.ready()));
}

void start();
```

A URL without a route shows the website itself, so `App` renders only the routed screens. `hacklet applet create` scaffolds the full layout: the data layer in `src/data`, the presentation rule, and a renderer behind one seam.

### Without React

```ts
import { connect } from "hacklet/sdk";
import { feedStore } from "hacklet/sdk/data";

const hacklet = await connect();
const stories = feedStore<{ title: string }>(hacklet.context("primary"), "stories", { persist: true });
stories.subscribe(() => {
  document.body.textContent = stories.getSnapshot().items.map(story => story.title).join("\n");
});
hacklet.ready();
```

## API: `hacklet/sdk`

### Connecting

| Export | Meaning |
| --- | --- |
| `connect(options?)` | Opens the session and resolves with the `Hacklet` object. `options.transport` defaults to the WebView bridge, and `options.url` to `location.href` |
| `openSession(transport, url)` | The lower-level session that `connect` wraps |
| `webViewTransport()` | The default transport |
| `HackletError` | An `Error` with a `code`, one of core's `ERROR_CODES` |
| `ServiceError` | A `HackletError` from a service request the shell could not complete |
| `serviceMessage(error)` | A message fit to show the user for a service failure |

### The `Hacklet` object

| Member | Meaning |
| --- | --- |
| `appletId`, `revision`, `manifest` | The installed applet and its revision |
| `limits` | The host's limits, below |
| `compat` | The host's compatibility table |
| `contextIds` | The context ids, in manifest order |
| `context(id?)` | A `ContextHandle`, the first context by default. An unknown id throws `NOT_FOUND` |
| `forgetCached(contextId?)` | Forgets the page values Hacklet keeps to show before a page reads, for one context or all |
| `entities` | The `EntityStore` of records filed by watches with `entity: { kind, key? }`; the newest record of each entity, up to `ENTITIES_MAX` (2000), in memory only. `forget()` clears it |
| `setActiveContext(id)` | Tells Hacklet the context the applet shows now, which it never discards; the router calls it, and an applet without the router calls it once at start and on each switch. Sent only where `limits.discard` is true. A discarded context becomes unbound and loading, and its watches keep their data, stale, until its page binds again |
| `website` | `state.shown` (the context whose website shows, or null), `show(contextId)`, `hide()`, `subscribe(listener)`, and `on(event, listener)` for `viewWebsite`, `done` and `showContext` |
| `onBack(handler)` | Handles Android Back. The latest handler runs first, and the first that returns true consumes Back. When none does, Hacklet leaves the applet. Handlers must answer at once |
| `leave()` | Leaves the applet, after a Back the applet consumed to ask the user first |
| `saved` | The state saved before Hacklet recreated this UI, or undefined |
| `save({ router?, app? })` | Saves UI state for the next recreation. Each key replaces its earlier value, and writes are debounced by 500 ms |
| `storage` | Document storage, below |
| `services` | Service requests, below |
| `notifications` | Notifications, below |
| `files`, `downloads`, `share(input)`, `links` | User actions, below |
| `ready()` | Reports the first layout; Hacklet then shows the UI |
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

The host also sends `inputBurst` and `inputRefillMs`, which limit inputs per second, and the flags `trustedInput`, `userActions`, `grants` and `activity`. A call that the host has not answered after its deadline plus 2 seconds rejects with `DEADLINE`.

### Context handles

`hacklet.context(id)` returns a `ContextHandle`.

| Member | Meaning |
| --- | --- |
| `id`, `state`, `subscribe(listener)` | `state` is `{ id, url, generation, view, bound, loading, index, canGoBack, canGoForward, error }` |
| `navigation`, `onNavigated(listener)` | The last navigation |
| `navigate(url, { mode?, sameDocument?, linkHint? })` | Loads a URL on a declared origin. `mode` is `push` (default) or `replace`. `linkHint: "absent"` tells Hacklet the page shows no link to the URL, so it skips looking for one; `"present"` says it does; omitted, Hacklet looks as before. An older Hacklet ignores it |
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

`when` is a list of URL guards (`{ pattern, query? }`); the watch reads only on matching pages. `persist: true` keeps the last value on the phone for up to 7 days and shows it, marked stale, when the applet starts again. `entity: { kind, key? }` files each record the watch presents in `hacklet.entities`, under its record key or its field `key`; a `one` read is filed only with `key`. Opening the same id with another specification fails with `CONFLICT`. At most 32 watches may be open.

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

`hacklet.storage` is a small document store on the phone, separate for each applet. It needs `"capabilities": { "storage": true }`; without it every call fails with `CONFIGURATION_REQUIRED`.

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
const { document } = await hacklet.storage.get<{ done: boolean }>("tasks", "milk");
await hacklet.storage.commit({
  checks: [{ collection: "tasks", key: "milk", expectedRevision: document?.revision ?? null }],
  puts: [{ collection: "tasks", key: "milk", value: { done: true } }],
});
```

### Services and servelets

`hacklet.services.request(serviceId, path, { method?, body? })` calls a service the manifest declares in `capabilities.services`. It resolves with `{ status, body }`. A service is either remote, a server of your own, or local: a servelet, a Go backend that Hacklet runs on the phone. There is no separate servelet API; a servelet is reached as a local service.

| Rule | Value |
| --- | --- |
| Methods | `GET` (default), `POST`, `PUT`, `PATCH`, `DELETE` |
| Path | Starts with exactly one `/` |
| Body | Any JSON value; `null` by default |
| HTTP error statuses | Resolve as responses |
| Shell failures | Reject with `ServiceError` |

A `ServiceError` has one of these codes: `CONFIGURATION_REQUIRED` (the service is not declared or not set up), `AUTHENTICATION_FAILED`, `CERTIFICATE_FAILED`, `SERVICE_UNREACHABLE`, `DEADLINE`, `SERVICE_FAILURE` or `QUOTA_EXCEEDED`. For all of them, `serviceMessage(error)` returns "This feature is temporarily unavailable. Try again in a moment."

```ts
import { ServiceError, serviceMessage } from "hacklet/sdk";

try {
  const { status, body } = await hacklet.services.request<{ id: string }>("notes", "/v1/notes", { method: "POST", body: { text: "Hello" } });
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
| `previewUrl(id)` | `/hacklet-files/<id>`, to show a picked image in the UI |
| `downloads.save({ context, url, filename? })` | Saves to Downloads: an https URL without credentials, fetched with the context's cookies, or a `data:` URL of at most 245 760 characters. `filename` is 1 to 128 characters with no slash or control character |
| `share({ title?, text?, url? })` | Opens Android's share sheet. At least one field; `title` at most 200 and `text` at most 4000 characters |
| `links.openExternal(url)` | Opens a `mailto`, `tel`, `sms`, `smsto`, `geo`, `intent` or `https` URL in another app |

One `attachFiles` call sends at most 128 MiB.

## API: `hacklet/sdk/router`

The router keeps the applet's screens and the website in step. It reads which route each context's URL matches, opens the route's `ready` read on the page, and decides for each context whether the applet's screen or the website shows.

```ts
import { connect } from "hacklet/sdk";
import { createRouter } from "hacklet/sdk/router";

const hacklet = await connect();
const router = createRouter(hacklet, {
  routes: [
    { id: "front", pattern: "/", screen: "front", context: "primary" },
    { id: "item", pattern: "/item", query: ["id"], screen: "item" },
    { id: "submit", pattern: "/submit", website: true },
  ],
  screens: ["settings"],
});
router.subscribe(() => console.log(router.screen()));
```

`createRouter(hacklet, options)` takes:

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

Pass `decide(context, route)` to state when the website shows: when the person is signed out of a page that needs an account, when they chose View website, and for a URL with no applet screen. A slow or failed page keeps the applet screen, which draws its own loading and error states. `hacklet applet create` writes this rule in `src/data/presentation.ts`. Without `decide` the router applies a default table that also shows the website for a route with `onError: "website"` when its page fails or stays loading past its deadline.

## API: `hacklet/sdk/react`

| Export | Meaning |
| --- | --- |
| `mount(element, { container?, router?, transport?, url? })` | Connects, creates the router from `router` options when given, renders `element` into `container` (by default `#root`, or a new `div` in the body), reports ready after two animation frames, and unmounts on retire. Resolves with `{ hacklet, router }` |
| `HackletProvider({ hacklet, router?, children })` | Provides both to the hooks when you do not use `mount` |
| `useHacklet()` | The `Hacklet` object |
| `useContextState(contextId?)` | The context's `ContextState`, re-rendering on change |
| `useStore(store)` | The snapshot of a `hacklet/sdk/data` store, such as a feed store, re-rendering when it changes; a covered screen of a `ScreenStack` holds the update until it is in front, as `useWatch` does. Screens read feeds this way |
| `useWatch(id, spec, { when?, persist?, context? })` | Opens a watch and returns its `WatchValue`, for a `value()` reader. Until the watch opens it returns an empty `loading` value |
| `useWatchStatus(id, spec, options?)` | The watch's `DataStatus` |
| `useRecord(watchId, key, contextId?)` | One record of an open list watch opened with `useWatch`; re-renders only when that record changes |
| `useEntity(kind, key)` | The newest record of an entity filed by a watch with `entity`, from any context; re-renders only when it changes |
| `useScreenData({ watches, select, emptyWhen?, waitWhen?, seed?, context? })` | Opens a screen's watches and returns `{ phase, data, refreshing, error }`: `phase` is `auth`, `fresh`, `empty`, `error`, `stale`, `seed` or `loading`, the first that applies. A visit of the screen that reached `fresh` stays `fresh` while the page reads again. While it is in front and a required watch has no bound data, and `emptyWhen` has not proven the page empty, or while `waitWhen(values)` returns true because the page still owes the screen something although every required watch is bound, the router holds the page (so a screen whose required watch is a list must pass `emptyWhen`; without it an empty list is `fresh` and stays held), also past the readiness deadline: awake for at most 30 s per visit, then `running` |
| `useCommand(name, contextId?)` | `(args, options) => Promise<ActionResult & { value? }>` that runs a page module command. It never rejects |
| `useBoundedCommand(name, contextId?)` | `(args, options) => Promise<CommandResult>` with `outcome` `done`, `failed` or `retry`, settled within `deadlineMs` (default and maximum `limits.actionTimeoutMs`). `onNavigate: "retry"` runs a command that did not reach the page again on the next bound page |
| `usePending(target?, contextId?)` | The inputs under way, for a target or all |
| `useRouter()` | A `RouterView`: `active`, `screen`, `revealed`, `status`, `presentation`, `state`, `navigate`, `back`, `select`, `reload`, `viewWebsite`, `done`, `setLeaveGuard` and `onConfirmLeave`. Throws without a router |
| `useRecords(collection, { storage? })` | `{ records, loading, error, put(key, value, expectedRevision?), remove(key), commit(batch) }` over `hacklet.storage`. Writes are checked against revisions and run one at a time per key |
| `useService(serviceId)` | `request(path, { method?, body? })` for one service |
| `useGrant(contextId?)` | `{ grant, allow(kind) }`; `grant` is the kind currently granted, or null |
| `useHold(active, { context?, level? })` | Holds the context while `active` is true |
| `useNotifications()` | `hacklet.notifications` |
| `useFilePicker()` | `{ files, pick(options), remove(id), clear() }`; releases the files on unmount |
| `useScrollMemory()` | A ref callback that saves an element's scroll position per screen and restores it, trying for up to 10 s. It keeps 64 positions |
| `ScrollMemory` | A `div` that uses `useScrollMemory` |
| `VirtualList({ keys, estimateHeight, renderItem, overscan?, className?, id?, columns?, gap?, recycle? })` | Renders only the rows near the viewport: one and a half view heights beyond each edge and one more on the side last scrolled towards, plus `overscan` rows (2 by default). `columns` above 1 lays the keys out as a grid whose rows are as tall as their tallest cell, `gap` pixels apart. `recycle` (off by default) reuses a scrolled-out row's elements and component instances for the row scrolled in; only for rows without state of their own, such as playing media or a `useState` |
| `useLoadMore(command, { deadlineMs?, context?, args?, isDone?, after? }?)` | `{ state, load }` for a command that loads a list's next page: `state` is `idle`, `loading`, `failed` or `done`; `load()` runs one bounded call at a time; with `after` (the list's last key, or `null` while it is empty or not `fresh`) it skips an empty list and does not repeat a `retry` until the last row changes; a navigation or the screen leaving resets it |
| `useAppResume(callback)` | Runs `callback` when the applet resumes and when the user leaves a website with Done |
| `createRouter`, `watchStatus` | Re-exported |

Hooks that take an optional `contextId` use the router's active context without one, or the first context when there is no router. Hooks used outside `mount` or `HackletProvider` throw "Hacklet hooks need mount or HackletProvider".

## API: `hacklet/sdk/data`

The data layer between the client and a renderer. It imports no UI framework.

| Export | Meaning |
| --- | --- |
| `feedStore(context, name, { key?, persist?, scheduler?, id? })` | A store over a page feed: `subscribe`, `getSnapshot`, `watch` and `close()`. The snapshot is `{ status, keys, items, value, complete, truncated, updatedAt, error }`, with `status` `loading`, `stale`, `ready` or `error`. The last items stay while the next page loads. With `persist`, Hacklet shows the copy kept from the last run at once |
| `createScheduler()` | Collects changes and notifies once per animation frame, or after 100 ms without frames. Stores that share one change together |
| `derived(scheduler, compute(previous), equal?)` | A store computed at most once per flush, keeping its previous snapshot while `equal` holds |
| `sameItems(a, b)` | Two arrays hold the same items by reference |
| `createEntities({ id, max? })` | One object per entity id: `intern`, `get` and `size`, dropping the least recently interned past `max` |

## API: `hacklet/sdk/page`

| Export | Meaning |
| --- | --- |
| `definePageModule({ readers?, commands?, start? })` | Checks the module and returns it. The source file's default export must be its result. It throws `Page module <path> <message>` at the first bad field. `start(page)` runs once when the agent starts in a page |
| `feed({ shape?, keyed?, persist?, max? })` | A reader whose records the module publishes from `start` with `page.feed(name, key?).publish(records, { complete?, replace? })`, each record `{ key, value }`. `keyed` keeps one state per entity key; `max` caps a list feed's records |
| `value(read, { root? })` | A reader of any JSON value from `read(document, args)`, for facts such as the signed-in account |
| `list(...)`, `one(...)` | DOM list and single-element readers, deprecated for screen data; `check` warns on each |
| `FEED_RECORDS_MAX`, `FEED_PUBLISH_BYTES_MAX`, `FEED_RECORD_BYTES_MAX`, `FEED_KEYS_MAX`, `NET_BODY_MAX` | The most records a list feed keeps when it names no `max` (150), the most JSON one feed holds (200,000 bytes), the most JSON one record holds (48,000 bytes), the most keys a keyed feed keeps (50), and the largest response body a tap copies (4 MiB) |
| `startAgent` | Starts the page agent. The build injects it; applets do not call it |

`start` receives the page runtime: `feed(name, key?)`, `onDocument(handler)` with each parsed document, and `net`. `net.tap(patterns, handler)` copies the page's own `fetch` and `XMLHttpRequest` responses whose URL contains a pattern, as `{ url, method, status, body }`; `net.block({ types?, urls? })` cancels the images, media, fonts or URLs the covered page would load, and Hacklet lifts it while the website shows; `net.supported` says whether this engine taps. In WebView, requests from service workers and workers are not tapped, requests made before the block are not cancelled, and a page script can detect the wrap.

A `value()` reader also takes `dependsOn` (selectors the read depends on), `fields` (read again on `input` and `change` events) and `measure` (read again when an element changes size).

A command is `(ctx, args) => result`, where `ctx` is `{ document, url, element, args }` and `element` is the element of the call's `target`. It must be synchronous and change nothing itself. It returns one of:

- a JSON value;
- `{ satisfied: true }`, when the wanted state already holds;
- `{ steps, until?, navigates?, deadlineMs? }`, for the agent to run.

Reader and command names match `/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/`.

## Limits and errors

Calls reject with a `HackletError` whose `code` is one of the codes listed in `hacklet/contracts`. The codes an applet most often handles:

| Code | When |
| --- | --- |
| `NOT_READY`, `CONTEXT_REPLACED` | The page is loading or changed. The SDK retries the call on the next document until its deadline, and rejects only when none comes |
| `TARGET_NOT_FOUND`, `AMBIGUOUS_TARGET`, `NOT_ACTIONABLE` | The locator found nothing, too much, or an element that cannot take input |
| `USER_ACTION_REQUIRED` | A user action ran more than 3 s after a tap |
| `RATE_LIMITED` | Too many inputs in a burst |
| `QUOTA_EXCEEDED` | Too many open requests or watches |
| `RETIRED` | The document was retired |

## Compatibility

`hacklet` follows semver. The app accepts a bundle by its contract numbers, not by the `hacklet` version. Update `hacklet` when you want a fix or a feature. The app refuses a bundle built for another protocol or page control API version; `VERSION` from `hacklet/sdk` is the installed `hacklet` version.

## Licence

MIT. Source: [github.com/nirvanacp/hacklet](https://github.com/nirvanacp/hacklet), in `packages/hacklet/src/sdk`.
