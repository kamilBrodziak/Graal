// The rich editor's editable area (a contenteditable inside <g-forum-editor>'s shadow root): a RichSurface
// (core/ui/rich-surface.js: the selection kept while you use the toolbar, the browser's commands, an element put around
// the selection) with the forum's own parts – render.js's look for a tag, @mentions, a member's tag, smilies.
import { editorHtml } from "../render.js";
import { slashQuery } from "../slash.js";
import { RichSurface, element } from "../../../core/ui/rich-surface.js";

const s = new RichSurface();
// a click on their heading selects them whole: a quote, code, a spoiler, a tag of the forum's own
s.useBlocks("blockquote, pre, .bbtag");

/** The area, once drawn. @param {HTMLElement} el */
export const useSurface = (el) => s.attach(el);
export const surface = () => s.el;
/** The area itself, for what works on any rich text (<g-link-bubble>). */
export const richSurface = s;
export const caretRect = () => s.caretRect();
export const range = () => s.range();
export const restore = () => s.restore();
/** You had the caret in the text (it's kept while something else has the focus). */
export const hadCaret = () => !!s.saved && !!s.el?.contains(s.saved.commonAncestorContainer);
export const inList = () => s.inList();
/** A browser command (bold, insertUnorderedList…) on the selection. @param {string} cmd @param {string} [value] */
export const command = (cmd, value) => s.command(cmd, value);
export const wordAtCaret = () => s.wordAtCaret();
/** HTML at the caret (replacing the selection). @param {string} html */
export const insert = (html) => s.insert(html);
/** The same for what you paste: blocks (a quote, code, a spoiler) and pictures keep their tag. @param {string} html */
export function insertPasted(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  if (t.content.querySelector("blockquote, pre, .bbtag.block, img[data-bb]")) s.insertElement(t.content);
  else s.insert(html);
}
export const listMarkBeforeCaret = () => s.listMarkBeforeCaret();
export const selectedFragment = () => s.selectedFragment();
export const caretOffset = () => s.caretOffset();
/** Undo / redo (core/ui/rich-surface.js): how the editor reads its text and shows one. @param {{ read: () => string, show: (text: string) => void }} io */
export const useHistory = (io) => s.useHistory(io);
/** @param {string} text */
export const resetHistory = (text) => s.resetHistory(text);
/** A change made without an input event, kept for undo. */
export const record = () => s.record();
/** @param {number} offset */
export const placeCaret = (offset) => s.placeCaret(offset);
/** Replace a range (the typed @name) with HTML. @param {Range} over @param {string} html */
export const replaceRange = (over, html) => s.replaceRange(over, html);

/** Tags that style a few words (with only a caret, the word it's in), unlike a quote or a spoiler. */
const INLINE = new Set(["b", "i", "u", "s", "color", "size"]);

/**
 * A tag around the selection (or an empty one at the caret, the caret inside it).
 * @param {string} name @param {string} [arg] what follows the name ("=85", '="Jan"')
 */
export function wrap(name, arg = "") {
  const box = element(editorHtml([{ t: "tag", name, arg, kids: [] }]));
  if (box) s.wrapIn(box, { word: INLINE.has(name), plain: name === "code" });
}

/**
 * Backspace at the very start of a quote, code or spoiler: the block goes (word processors' way) – an empty one is
 * taken out, one with text leaves it as plain lines. -> true when it did
 */
export const unwrapBlockAtStart = () => s.unwrapAtStart('[data-bb="quote"], [data-bb="code"], [data-bb="spoiler"]');

/**
 * The word being typed before the caret, when it starts with @ (a mention), and a range over it.
 * @returns {{ query: string, range: Range, rect: DOMRect } | null}
 */
export function mentionAtCaret() {
  const r = s.range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return null;
  const before = String(r.startContainer.nodeValue || "").slice(0, r.startOffset);
  const m = /(?:^|[\s(])@([^\s@[\]]{0,40})$/u.exec(before);
  if (!m) return null;
  const over = document.createRange();
  over.setStart(r.startContainer, r.startOffset - m[1].length - 1);
  over.setEnd(r.startContainer, r.startOffset);
  return { query: m[1], range: over, rect: over.getBoundingClientRect() };
}

/** What starts a line of its own in the area. */
const LINES = "li, blockquote, pre, div, .bbtag.block, [data-ui]";

/** The text before a node on its line ("" when it starts the line). @param {Node} node */
function lineBefore(node) {
  let n = /** @type {Node | null} */ (node);
  let text = "";
  while (n && n !== s.el && !(n.nodeType === 1 && /** @type {Element} */ (n).matches(LINES))) {
    for (let p = n.previousSibling; p; p = p.previousSibling) {
      if (p.nodeName === "BR" || (p.nodeType === 1 && /** @type {Element} */ (p).matches(LINES))) return text;
      text = (p.textContent || (p.nodeType === 1 ? " " : "")) + text;
    }
    n = n.parentNode;
  }
  return text;
}

/** A "/" being typed for the list of commands (not in code or a link): its letters and a range over it all. */
export function slashAtCaret() {
  const r = s.range();
  if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return null;
  if (r.startContainer.parentElement?.closest("pre, a")) return null;
  const typed = String(r.startContainer.nodeValue || "").slice(0, r.startOffset);
  const query = slashQuery(lineBefore(r.startContainer) + typed);
  if (query === null || typed.length <= query.length) return null;
  const over = document.createRange();
  over.setStart(r.startContainer, r.startOffset - query.length - 1);
  over.setEnd(r.startContainer, r.startOffset);
  return { query, range: over };
}

/**
 * The caret inside a tag that names a member ([user]name[/user]): the name typed so far (the whole tag's text) and a
 * range over it. @param {string[]} names the tags @returns {{ query: string, range: Range, rect: DOMRect, member: true } | null}
 */
export function memberTagAtCaret(names) {
  const r = s.range();
  if (!r || !r.collapsed || !names.length) return null;
  const from =
    r.startContainer.nodeType === 1 ? /** @type {Element} */ (r.startContainer) : r.startContainer.parentElement;
  const tag = from?.closest(names.map((n) => `[data-bb="${n}"]`).join(", "));
  if (!tag || !s.el?.contains(tag)) return null;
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
  const r = s.range();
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
