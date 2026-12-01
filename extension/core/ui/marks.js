// @ts-check
// Fields marked across a page built from components: `invalid` (what a publish still needs: red) and `untr` (shown in
// English while editing another language: yellow), by field key – the same keys the template checks give
// (features/models/template/translations.js: "title", "sec:intro:text", "item:glance:filament"…). A field reads
// `marks` to outline itself; `reveal(key)` scrolls to the field, flashes and focuses it, looking inside every
// component (shadow roots), where querySelector can't see.
import { reactive } from "../vendor/reactivity.js";
import { flash } from "./tabs.js";

export const marks = reactive({ invalid: new Set(), untr: new Set() });

/** Every element under root (and inside the shadow roots under it) matching the selector. */
export function deepAll(root, selector, out = []) {
  for (const el of root.querySelectorAll("*")) {
    if (el.matches(selector)) out.push(el);
    if (el.shadowRoot) deepAll(el.shadowRoot, selector, out);
  }
  return out;
}

/** The element with this field key (data-fkey), anywhere on the page. */
export const fieldOf = (key, root = document) => deepAll(root, `[data-fkey="${CSS.escape(key)}"]`)[0] || null;

/** Scroll to a field, flash it and focus it (or the first input in it). False when it isn't on the page. */
export function reveal(key, root = document) {
  const el = fieldOf(key, root);
  if (!el) return false;
  flash(el);
  const input = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ? el : deepAll(el, "input, textarea, select")[0];
  /** @type {HTMLElement | undefined} */ (input)?.focus({ preventScroll: true });
  return true;
}
