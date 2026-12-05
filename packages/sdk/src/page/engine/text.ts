/**
 * The text of an element without layout. `innerText` lays the page out (it must know what CSS
 * hides and where lines break), and a watch that reads text on every batch pays for that layout
 * on each read. This reader approximates `innerText` from the tree and attributes alone. It reads
 * nodes only through `nodeType`, `nodeValue`, `localName`, `childNodes` and `getAttribute`, so
 * tests can pass plain objects, and it touches no global when imported.
 */

/** The parts of a DOM node the reader uses. */
export interface TextSource {
  readonly nodeType: number;
  readonly nodeValue?: string | null;
  readonly localName?: string;
  readonly childNodes?: ArrayLike<TextSource>;
  getAttribute?(name: string): string | null;
}

const ELEMENT = 1;
const TEXT = 3;
const CDATA = 4;

/** Elements whose content is never rendered as text. */
const SKIPPED = new Set(["script", "style", "noscript", "template", "head", "title", "meta", "link", "iframe", "object", "embed", "img", "video", "audio", "canvas", "input"]);

/** Elements that are blocks by default: their text starts and ends a line. */
const BLOCKS = new Set([
  "address", "article", "aside", "blockquote", "body", "dd", "details", "dialog", "div", "dl", "dt", "fieldset", "figcaption", "figure",
  "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr", "html", "legend", "li", "main", "menu", "nav", "ol",
  "option", "p", "pre", "section", "summary", "table", "caption", "thead", "tbody", "tfoot", "tr", "ul",
]);

/** Elements whose white space is kept as written. */
const PREFORMATTED = new Set(["pre", "textarea", "listing", "plaintext", "xmp"]);

/** The `display` value of an inline `style` attribute. */
const DISPLAY = /(?:^|;)\s*display\s*:\s*([a-z-]+(?:\s+[a-z-]+)*)\s*(?:!\s*important\s*)?(?=;|$)/i;

/** The `display` the element's own `style` attribute sets, lower case; null when it sets none. */
function displayOf(element: TextSource): string | null {
  const style = element.getAttribute?.("style");
  if (!style) return null;
  return DISPLAY.exec(style)?.[1].toLowerCase() ?? null;
}

/** Inline `display` values that make an element a block: `block`, `flex`, `grid`, `list-item`, `table` or `flow-root`, alone or with an inner display. */
const BLOCK_DISPLAY = /^(?:block|flex|grid|list-item|table|flow-root)(?:\s|$)/;

/**
 * Whether the element's own attributes hide it: `hidden`, `aria-hidden="true"`, or
 * `display: none` in its `style` attribute. A stylesheet that hides it is not seen.
 */
export function hiddenByAttributes(element: TextSource): boolean {
  const attribute = (name: string) => element.getAttribute?.(name) ?? null;
  if (attribute("hidden") !== null) return true;
  if (attribute("aria-hidden")?.trim().toLowerCase() === "true") return true;
  return displayOf(element) === "none";
}

/**
 * The element's text as `innerText` would give it, read without layout: block elements start and
 * end a line (a paragraph leaves a blank line), by their tag or by a `display` in their own
 * `style` attribute, `<br>` breaks the line, table cells are separated
 * by a tab, and white space outside preformatted elements collapses to single spaces. It leaves
 * out the content of `script`, `style` and similar elements, and of elements hidden by their own
 * attributes (see `hiddenByAttributes`). It cannot see what a stylesheet hides or how CSS
 * changes an element's display. The element itself is read even when it is hidden, as
 * `innerText` reads an element that is not rendered.
 */
export function layoutFreeText(element: TextSource): string {
  let text = "";
  /** Line breaks owed before the next text: the larger of the requests since the last text. */
  let owed = 0;
  const append = (chunk: string, pre: boolean) => {
    if (chunk === "") return;
    if (owed > 0) {
      if (text !== "") text = text.replace(/ +$/, "") + "\n".repeat(owed);
      owed = 0;
    }
    if (!pre) {
      // A space after the start, a space or a line break is collapsed into it.
      if (text === "" || text.endsWith(" ") || text.endsWith("\n")) chunk = chunk.replace(/^ +/, "");
      if (chunk === "") return;
    }
    if (chunk.startsWith("\n")) text = text.replace(/ +$/, "");
    text += chunk;
  };
  const brk = (count: number) => { owed = Math.max(owed, count); };

  const walk = (node: TextSource, pre: boolean, root: boolean) => {
    if (node.nodeType === TEXT || node.nodeType === CDATA) {
      const value = node.nodeValue ?? "";
      append(pre ? value : value.replace(/[ \t\n\r\f]+/g, " "), pre);
      return;
    }
    if (node.nodeType !== ELEMENT) return;
    const name = (node.localName ?? "").toLowerCase();
    if (!root && (SKIPPED.has(name) || hiddenByAttributes(node))) return;
    if (name === "br") {
      // A break owed before it still comes first; the `<br>` adds its own line.
      append("\n", true);
      return;
    }
    // An inline `style` display wins over the element's default display.
    const display = displayOf(node);
    const block = display === null ? BLOCKS.has(name) : BLOCK_DISPLAY.test(display);
    const breaks = !block ? 0 : name === "p" ? 2 : 1;
    if (breaks) brk(breaks);
    if (name === "td" || name === "th") {
      if (text !== "" && !text.endsWith("\n") && owed === 0) append("\t", true);
    }
    const inner = pre || PREFORMATTED.has(name);
    const children = node.childNodes;
    if (children) for (let i = 0; i < children.length; i++) walk(children[i], inner, false);
    if (breaks) brk(breaks);
  };

  walk(element, false, true);
  return text.replace(/[ \t]+$/, "");
}

/**
 * The text of an element. By default it is the rendered text, `innerText`, which lays out the page
 * on each call; an element without layout support falls back to its `textContent`.
 * `{ rendered: false }` reads it without layout instead (see `layoutFreeText`): it costs the page
 * no layout, but includes text a stylesheet hides and breaks lines by element names and inline
 * styles only.
 */
export function textOf(element: Element, options: { rendered?: boolean } = {}): string {
  if (options.rendered === false) return layoutFreeText(element as unknown as TextSource);
  return (element as HTMLElement).innerText ?? element.textContent ?? "";
}
