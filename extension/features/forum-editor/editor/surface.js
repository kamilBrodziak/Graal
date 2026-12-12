// The rich editor's editable area (a contenteditable inside <g-forum-editor>'s shadow root): the selection kept while
// you use the toolbar, and the changes the toolbar makes – the browser's own commands for bold, lists…, and a
// tag's element (render.js's look) put around what you selected for the rest.
import { editorHtml } from "../render.js";

/** @type {HTMLElement | null} */
let el = null;
/** @type {Range | null} the last selection inside the area (the toolbar's fields take the focus) */
let saved = null;

/** The area, once drawn. @param {HTMLElement} surface */
export function useSurface(surface) {
  if (el === surface) return;
  el = surface;
  document.addEventListener("selectionchange", () => {
    const r = range();
    if (r) saved = r.cloneRange();
  });
}
export const surface = () => el;

/** Where the caret was last in the area (a box opening there: the address field). @returns {{ left: number, bottom: number }} */
export function caretRect() {
  const r = range() || (saved && el?.contains(saved.commonAncestorContainer) ? saved : null);
  if (!r) {
    const box = el?.getBoundingClientRect();
    return { left: box?.left ?? 0, bottom: box ? box.top + 24 : 0 };
  }
  // the caret's own line: a marker put there for a moment (a caret on an empty line or before a <br> has no box)
  const at = r.cloneRange();
  at.collapse(true);
  const mark = document.createElement("span");
  mark.textContent = "\u200b";
  at.insertNode(mark);
  const rect = mark.getBoundingClientRect();
  const parent = mark.parentNode;
  mark.remove();
  parent?.normalize();
  return { left: rect.left, bottom: rect.bottom };
}

/** The selection's range when it's inside the area (shadow DOM: the root's own selection). */
export function range() {
  if (!el) return null;
  const root = /** @type {any} */ (el.getRootNode());
  const sel = root.getSelection ? root.getSelection() : document.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  return el.contains(r.commonAncestorContainer) ? r : null;
}

/** The focus and the selection back in the area (after a toolbar field had them). */
export function restore() {
  if (!el) return null;
  // taken before the focus comes back: focusing puts the caret at the start (and that's a selection change too)
  let r = range();
  const keep = saved;
  el.focus({ preventScroll: true });
  const root = /** @type {any} */ (el.getRootNode());
  const sel = root.getSelection ? root.getSelection() : document.getSelection();
  if (!r && keep && el.contains(keep.commonAncestorContainer)) {
    sel.removeAllRanges();
    sel.addRange(keep);
    r = keep;
  }
  if (!r) {
    // nothing selected yet: the end of the text
    r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return r;
}

/** The caret is in a list's item (Enter makes the next item there). */
export function inList() {
  let n = range()?.startContainer || null;
  for (; n && n !== el; n = n.parentNode) if (n.nodeName === "LI") return true;
  return false;
}

/** The browser's commands that style text (and so, with only a caret, style the word it's in). */
const STYLING = new Set(["bold", "italic", "underline", "strikeThrough"]);

/** A browser command (bold, insertUnorderedList…) on the selection. @param {string} cmd @param {string} [value] */
export function command(cmd, value) {
  restore();
  if (STYLING.has(cmd)) wordAtCaret();
  document.execCommand(cmd, false, value);
}

/**
 * The caret alone inside a word: the word selected (Ctrl+B there makes the word bold, as in a word processor). At a
 * word's edge or in a space nothing changes – what you type next gets the style.
 */
export function wordAtCaret() {
  const r = range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return;
  const text = String(r.startContainer.nodeValue || "");
  const at = r.startOffset;
  const WORD = /[\p{L}\p{N}_'-]/u;
  if (!WORD.test(text[at - 1] || "") || !WORD.test(text[at] || "")) return;
  let from = at;
  let to = at;
  while (from > 0 && WORD.test(text[from - 1])) from--;
  while (to < text.length && WORD.test(text[to])) to++;
  const word = document.createRange();
  word.setStart(r.startContainer, from);
  word.setEnd(r.startContainer, to);
  const root = /** @type {any} */ (el?.getRootNode());
  const sel = root?.getSelection ? root.getSelection() : document.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(word);
}

/** HTML at the caret (replacing the selection). @param {string} html */
export function insert(html) {
  restore();
  document.execCommand("insertHTML", false, html);
}

/** Tags that style a few words (with only a caret, the word it's in), unlike a quote or a spoiler. */
const INLINE = new Set(["b", "i", "u", "s", "color", "size"]);

/** An element from render.js's HTML. @param {string} html @returns {HTMLElement} */
function element(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  return /** @type {HTMLElement} */ (t.content.firstElementChild);
}

/**
 * A tag around the selection (or an empty one at the caret, the caret inside it).
 * @param {string} name @param {string} [arg] what follows the name ("=85", '="Jan"')
 */
export function wrap(name, arg = "") {
  if (!restore()) return;
  if (INLINE.has(name)) wordAtCaret();
  const r = range();
  if (!r) return;
  const box = element(editorHtml([{ t: "tag", name, arg, kids: [] }]));
  if (!box) return;
  box.replaceChildren();
  const picked = r.extractContents();
  if (name === "code") box.textContent = picked.textContent || "";
  else box.append(picked);
  const empty = !box.textContent;
  if (empty) box.append(document.createTextNode("\u200b"));
  r.insertNode(box);
  const root = /** @type {any} */ (el?.getRootNode());
  const sel = root?.getSelection ? root.getSelection() : document.getSelection();
  const at = document.createRange();
  at.selectNodeContents(box);
  at.collapse(false);
  sel?.removeAllRanges();
  sel?.addRange(at);
  el?.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * The word being typed before the caret, when it starts with @ (a mention), and a range over it.
 * @returns {{ query: string, range: Range, rect: DOMRect } | null}
 */
export function mentionAtCaret() {
  const r = range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return null;
  const before = String(r.startContainer.nodeValue || "").slice(0, r.startOffset);
  const m = /(?:^|[\s(])@([^\s@[\]]{0,40})$/u.exec(before);
  if (!m) return null;
  const over = document.createRange();
  over.setStart(r.startContainer, r.startOffset - m[1].length - 1);
  over.setEnd(r.startContainer, r.startOffset);
  return { query: m[1], range: over, rect: over.getBoundingClientRect() };
}

/**
 * The caret inside a tag that names a member ([user]name[/user]): the name typed so far (the whole tag's text) and a
 * range over it. @param {string[]} names the tags @returns {{ query: string, range: Range, rect: DOMRect, member: true } | null}
 */
export function memberTagAtCaret(names) {
  const r = range();
  if (!r || !r.collapsed || !names.length) return null;
  const from =
    r.startContainer.nodeType === 1 ? /** @type {Element} */ (r.startContainer) : r.startContainer.parentElement;
  const tag = from?.closest(names.map((n) => `[data-bb="${n}"]`).join(", "));
  if (!tag || !el?.contains(tag)) return null;
  const over = document.createRange();
  over.selectNodeContents(tag);
  const query = (tag.textContent || "").replace(/\u200b/g, "").trim();
  if (query.length > 40) return null;
  return { query, range: over, rect: tag.getBoundingClientRect(), member: true };
}

/**
 * A smiley's code just finished before the caret (":D" and then a space or a full stop, as phpBB counts them): a
 * range over the code. @param {string[]} codes @returns {Range | null}
 */
export function smileyBeforeCaret(codes) {
  const r = range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3 || !codes.length) return null;
  const before = String(r.startContainer.nodeValue || "").slice(0, r.startOffset);
  const edge = /[\s.,;!?()\u00a0]/;
  if (!edge.test(before.slice(-1))) return null;
  const head = before.slice(0, -1);
  const code = [...codes].sort((a, b) => b.length - a.length).find((c) => head.endsWith(c));
  if (!code) return null;
  const start = head.length - code.length;
  // a smiley starts the line or follows a space or punctuation (in this text node, or the node starts a line)
  if (start > 0 && !edge.test(head[start - 1])) return null;
  const over = document.createRange();
  over.setStart(r.startContainer, start);
  over.setEnd(r.startContainer, head.length);
  return over;
}

/**
 * "1. ", "- " or "* " just typed at a line's start (not in a list yet): a range over it and the list it starts, as
 * word processors do. @returns {{ range: Range, list: "ordered" | "bulleted" } | null}
 */
export function listMarkBeforeCaret() {
  const r = range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3 || inList()) return null;
  const node = r.startContainer;
  const before = String(node.nodeValue || "").slice(0, r.startOffset);
  const m = /^(1[.)]|[-*])[ \u00a0]$/.exec(before);
  if (!m) return null;
  // the line starts here: the text is the first thing in its block, or follows a line break or a block
  const prev = node.previousSibling;
  const parent = node.parentNode;
  const lineStart = prev
    ? prev.nodeName === "BR" || /^(DIV|P|UL|OL|BLOCKQUOTE|PRE)$/.test(prev.nodeName)
    : parent === el || /^(DIV|P)$/.test(parent?.nodeName || "");
  if (!lineStart) return null;
  const over = document.createRange();
  over.setStart(node, 0);
  over.setEnd(node, r.startOffset);
  return { range: over, list: m[1].startsWith("1") ? "ordered" : "bulleted" };
}

/**
 * Backspace at the very start of a quote, code or spoiler: the block goes (word processors' way) – an empty one is
 * taken out, one with text leaves it as plain lines. -> true when it did
 */
export function unwrapBlockAtStart() {
  const r = range();
  if (!r || !r.collapsed || !el) return false;
  let block =
    r.startContainer.nodeType === 1 ? /** @type {Element} */ (r.startContainer) : r.startContainer.parentElement;
  block = block?.closest('[data-bb="quote"], [data-bb="code"], [data-bb="spoiler"]') || null;
  if (!block || !el.contains(block)) return false;
  const head = document.createRange();
  head.setStart(block, 0);
  head.setEnd(r.startContainer, r.startOffset);
  const before = head.cloneContents();
  if (head.toString().replace(/[\u200b\s]/g, "") || before.querySelector?.("img, [data-raw]")) return false;
  const empty = !block.textContent?.replace(/[\u200b\s]/g, "") && !block.querySelector("img, [data-raw]");
  const at = document.createRange();
  if (empty) {
    const br = document.createElement("br");
    block.replaceWith(br);
    at.setStartBefore(br);
  } else {
    const first = block.firstChild;
    block.replaceWith(...block.childNodes);
    if (first) at.setStartBefore(first);
  }
  at.collapse(true);
  const root = /** @type {any} */ (el.getRootNode());
  const sel = root.getSelection ? root.getSelection() : document.getSelection();
  sel.removeAllRanges();
  sel.addRange(at);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

/** What's selected in the area, as a detached copy (copying it). @returns {DocumentFragment | null} */
export function selectedFragment() {
  const r = range();
  return r && !r.collapsed ? r.cloneContents() : null;
}

/** Replace a range (the typed @name) with HTML. @param {Range} over @param {string} html */
export function replaceRange(over, html) {
  const root = /** @type {any} */ (el?.getRootNode());
  const sel = root?.getSelection ? root.getSelection() : document.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(over);
  document.execCommand("insertHTML", false, html);
}
