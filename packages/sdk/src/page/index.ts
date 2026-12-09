/**
 * `@nirvanacp/sdk/page`: what an applet's page module imports. The module runs in the website page
 * next to the page agent; the generated page script calls `startAgent` with it. Importing this
 * entry does not touch the DOM.
 */
export { definePageModule, feed, list, one, value } from "./module.js";
export type {
  Command,
  CommandContext,
  CommandSteps,
  FeedHandle,
  FeedOptions,
  FeedReader,
  ListOptions,
  ListReader,
  NetResponse,
  OneOptions,
  OneReader,
  PageModule,
  PageModuleDefinition,
  PageRecordInput,
  PageRuntime,
  Reader,
  ValueOptions,
  ValueReader,
} from "./module.js";
export { startAgent } from "./agent.js";
export type { Evidence, Locator, Step, ReadSpec, UrlGuard } from "@nirvanacp/let";
