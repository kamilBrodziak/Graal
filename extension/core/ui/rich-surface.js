// An editable rich text area (a contenteditable, often inside a component's shadow root) and what an editor's toolbar
// does to it: the selection kept while a toolbar field has the focus, the browser's own commands (bold, lists…),
// HTML put in at the caret, an element put around what you selected, and the word processor's habits (Ctrl+B with
// only a caret makes the word bold, "- " at a line's start makes a list, Backspace at a block's start takes the block
// away), whole blocks (rich-blocks.js: a quote selected by its heading, the caret beside it), and undo / redo (Ctrl+Z,
// Ctrl+Y / Ctrl+Shift+Z, the right-click menu: edit-history.js – the browser's own misses what an editor does itself). The forum's rich editor and the template editor each hold one; what an element
// means is theirs, and so is their text: useHistory says how to read it and how to show one again.

import { EditHistory, inputKind } from "./edit-history.js";
import { RichBlocks } from "./rich-blocks.js";

/** The browser's commands that style text (and so, with only a caret, style the word it's in). */
const STYLING = new Set(["bold", "italic", "underline", "strikeThrough"]);

/**
 * A selection holding all of a link: the link too. The browser keeps the selection inside it, so a linked picture
 * copied or cut would lose its link. @param {Range} r @param {HTMLElement | null} el the area @returns {Range}
 */
function withLink(r, el) {
  const at = r.commonAncestorContainer;
  const a = (at.nodeType === 1 ? /** @type {Element} */ (at) : at.parentElement)?.closest("a");
  if (!a || !el?.contains(a)) return r;
  const before = document.createRange();
  before.setStart(a, 0);
  before.setEnd(r.startContainer, r.startOffset);
  const after = document.createRange();
  after.setStart(r.endContainer, r.endOffset);
  after.setEnd(a, a.childNodes.length);
  const empty = (/** @type {Range} */ x) =>
    !x.toString().replace(/\u200b/g, "") && !x.cloneContents().querySelector("img, [data-raw]");
  if (!empty(before) || !empty(after)) return r;
  const whole = document.createRange();
  whole.selectNode(a);
  return whole;
}

export class RichSurface {
  /** @type {HTMLElement | null} */
  el = null;
  /** @type {Range | null} the last selection inside the area (a toolbar's field takes the focus) */
  saved = null;
  history = new EditHistory();
  /** the blocks in it (a quote, a spoiler): selected whole by their heading, the caret beside them */
  blocks = new RichBlocks(this);
  /** @type {{ read: () => string, show: (text: string) => void } | null} the editor's text: read, and shown again */
  io = null;

  /** The area, once drawn (again: nothing changes). @param {HTMLElement} el */
  attach(el) {
    if (this.el === el) return;
    const first = !this.el;
    this.el = el;
    this.listenHistory(el);
    this.blocks.listen(el);
    if (!first) return;
    document.addEventListener("selectionchange", () => {
      this.remember();
      this.blocks.show();
    });
  }

  /**
   * Where the caret is now, kept for when a field has had the focus. By itself this happens a moment after each change:
   * call it when a field opens right after the text was changed.
   */
  remember() {
    const r = this.range();
    if (r) this.saved = r.cloneRange();
  }

  /**
   * Which elements are blocks to select whole and to stand beside (rich-blocks.js). Their heading: a ::before, or the
   * editor's own header (data-ui). @param {string} selector
   */
  useBlocks(selector) {
    this.blocks.selector = selector;
  }

  /** The block selected by its heading, or null. */
  pickedBlock() {
    return this.blocks.pickedBlock();
  }

  /** The selection of the document the area is in (a shadow root's own selection). */
  selection() {
    const root = /** @type {any} */ (this.el?.getRootNode());
    return root?.getSelection ? root.getSelection() : document.getSelection();
  }

  /** The selection's range when it's inside the area. @returns {Range | null} */
  range() {
    if (!this.el) return null;
    const sel = this.selection();
    if (!sel || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    return this.el.contains(r.commonAncestorContainer) ? r : null;
  }

  /** Puts the caret or the selection at a range. @param {Range} r */
  select(r) {
    const sel = this.selection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  /** The focus and the selection back in the area (after a toolbar field had them). @returns {Range | null} */
  restore() {
    const el = this.el;
    if (!el) return null;
    // taken before the focus comes back: focusing puts the caret at the start (and that's a selection change too)
    let r = this.range();
    const keep = this.saved;
    el.focus({ preventScroll: true });
    if (!r && keep && el.contains(keep.commonAncestorContainer)) {
      this.select(keep);
      r = keep;
    }
    if (!r) {
      // nothing selected yet: the end of the text
      r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      this.select(r);
    }
    // beside a block: what comes next goes on a line there
    if (!this.blocks.gapNow()) return r;
    this.blocks.openLine();
    return this.range();
  }

  /** Where the caret was last (a box opening there). @returns {{ left: number, top: number, bottom: number }} */
  caretRect() {
    const r = this.range() || (this.saved && this.el?.contains(this.saved.commonAncestorContainer) ? this.saved : null);
    if (!r) {
      const box = this.el?.getBoundingClientRect();
      return { left: box?.left ?? 0, top: box?.top ?? 0, bottom: box ? box.top + 24 : 0 };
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
    return { left: rect.left, top: rect.top, bottom: rect.bottom };
  }

  /** The element the caret is in (or the area). @returns {Element | null} */
  caretElement() {
    const beside = this.blocks.gapNow();
    if (beside) return beside.block.parentElement;
    const r = this.range() || this.saved;
    if (!r || !this.el?.contains(r.startContainer)) return null;
    const n = r.startContainer;
    return n.nodeType === 1 ? /** @type {Element} */ (n) : n.parentElement;
  }

  /** The caret is in a list's item (Enter makes the next item there). */
  inList() {
    let n = this.range()?.startContainer || null;
    for (; n && n !== this.el; n = n.parentNode) if (n.nodeName === "LI") return true;
    return false;
  }

  /** A browser command (bold, insertUnorderedList…) on the selection. @param {string} cmd @param {string} [value] */
  command(cmd, value) {
    this.restore();
    // a whole block selected: deleting it, or putting something else in its place, takes all of it
    if (/^(delete|insert(?!.*List))/.test(cmd) && this.blocks.removeWhole() && cmd === "delete") return;
    this.blocks.openLine();
    if (!STYLING.has(cmd)) {
      document.execCommand(cmd, false, value);
      return;
    }
    this.wordAtCaret();
    // the browser styles text, not a locked piece (a pill): those in the selection are styled here
    const r = this.range();
    const pills = r && !r.collapsed ? this.lockedIn(r) : [];
    const on = document.queryCommandState(cmd);
    document.execCommand(cmd, false, value);
    for (const p of pills) stylePill(p, cmd, !on, this.el);
    if (pills.length) this.changed();
  }

  /** The locked pieces (pills) a range touches. @param {Range} r @returns {HTMLElement[]} */
  lockedIn(r) {
    const out = [];
    for (const el of this.el?.querySelectorAll('[contenteditable="false"]:not([data-ui])') || []) {
      if (r.intersectsNode(el) && !el.closest("[data-ui]")) out.push(/** @type {HTMLElement} */ (el));
    }
    return out;
  }

  /**
   * The caret alone inside a word: the word selected (Ctrl+B there makes the word bold, as in a word processor). At a
   * word's edge or in a space nothing changes – what you type next gets the style.
   */
  wordAtCaret() {
    const r = this.range();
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
    this.select(word);
  }

  /** HTML at the caret (replacing the selection). @param {string} html */
  insert(html) {
    this.restore();
    this.blocks.removeWhole();
    this.blocks.openLine();
    document.execCommand("insertHTML", false, html);
  }

  /**
   * An element, or several nodes, at the caret (replacing the selection), the caret after them – put in through the
   * DOM: the browser's insertHTML may turn a locked piece (contenteditable=false) into its text, and takes a lone
   * block (a quote, a spoiler) out of its tag. @param {HTMLElement | DocumentFragment} el
   */
  insertElement(el) {
    this.restore();
    this.blocks.removeWhole();
    this.blocks.openLine();
    const now = this.range();
    if (!now) return;
    // a whole link selected (a linked picture): the link goes too, not only what's in it
    const r = now.collapsed ? now : withLink(now, this.el);
    r.deleteContents();
    // a character after it gives the caret a place (the editor reading it back leaves it out)
    const after = document.createTextNode("\u200b");
    r.insertNode(after);
    r.insertNode(el);
    const at = document.createRange();
    at.setStart(after, 1);
    at.collapse(true);
    this.select(at);
    this.changed();
  }

  /**
   * An element around the selection (or empty at the caret, the caret inside it). `into`: the element inside `box`
   * that takes the selection (a box with a header: its body). `word`: with only a caret, the word it's in (bold,
   * a colour). `plain`: the selection goes in as its text (code).
   * @param {HTMLElement} box @param {{ into?: HTMLElement | null, word?: boolean, plain?: boolean }} [opts]
   */
  wrapIn(box, { into = null, word = false, plain = false } = {}) {
    if (!this.restore()) return;
    if (word) this.wordAtCaret();
    const r = this.blocks.widened() || this.range();
    if (!r) return;
    const target = into || box;
    target.replaceChildren();
    const picked = r.extractContents();
    for (const b of picked.querySelectorAll(".picked")) b.classList.remove("picked");
    if (plain) target.textContent = picked.textContent || "";
    else target.append(picked);
    if (!target.textContent) target.append(document.createTextNode("\u200b"));
    r.insertNode(box);
    const at = document.createRange();
    at.selectNodeContents(target);
    at.collapse(false);
    this.select(at);
    this.changed();
  }

  /**
   * Where the caret is, as a count of what's before it in the area: a character, a line break or a locked piece
   * (a pill) counts one; an editor's own controls (data-ui) don't count. -1 when it's elsewhere.
   */
  caretOffset() {
    const r = this.range();
    if (!r || !this.el) return -1;
    let n = 0;
    let found = -1;
    this.walk((node, size) => {
      if (found >= 0) return;
      if (node === r.startContainer && node.nodeType === 3) found = n + Math.min(r.startOffset, size);
      else if (node.nodeType === 1 && node.contains(r.startContainer)) found = n;
      n += size;
    }, r);
    return found >= 0 ? found : n;
  }

  /** The caret put back at a count from caretOffset (the end when there's less). @param {number} offset */
  placeCaret(offset) {
    if (!this.el || offset < 0) return;
    let left = offset;
    /** @type {Range | null} */
    let at = null;
    this.walk((node, size) => {
      if (at) return;
      if (left > size) {
        left -= size;
        return;
      }
      at = document.createRange();
      if (node.nodeType === 3) at.setStart(node, left);
      else if (left === 0) at.setStartBefore(node);
      else at.setStartAfter(node);
    });
    if (!at) {
      at = document.createRange();
      at.selectNodeContents(this.el);
      at.collapse(false);
    }
    at.collapse(true);
    this.el.focus({ preventScroll: true });
    this.select(at);
  }

  /**
   * The area's pieces in order, with how much each counts: text (its length), a line break or a locked piece (one).
   * @param {(node: Node, size: number) => void} fn @param {Range} [caret] its container is visited even when empty
   */
  walk(fn, caret) {
    const visit = (/** @type {Node} */ node) => {
      for (const k of Array.from(node.childNodes)) {
        if (k.nodeType === 3) fn(k, (k.nodeValue || "").length);
        else if (k.nodeType !== 1) continue;
        else if (/** @type {Element} */ (k).hasAttribute("data-ui")) continue;
        else if (k.nodeName === "BR" || /** @type {HTMLElement} */ (k).contentEditable === "false") {
          if (caret && k.contains(caret.startContainer)) fn(k, 0);
          else fn(k, 1);
        } else visit(k);
      }
    };
    if (this.el) visit(this.el);
  }

  /**
   * Undo / redo for the editor's text. read: the text as the editor reads the area; show: the editor draws a text in
   * the area (and tells whoever keeps it). @param {{ read: () => string, show: (text: string) => void }} io
   */
  useHistory(io) {
    this.io = io;
  }

  /** The history starts again from this text (another text opened). @param {string} text */
  resetHistory(text) {
    this.history.reset(text);
  }

  /**
   * A change to keep for undo: after every input event (typing, a command, an element put in) by itself; an editor
   * calls it for a change it makes without one (a box's setting). @param {Event} [e]
   */
  record(e) {
    if (!this.io || !this.el) return;
    this.history.record(this.io.read(), this.caretOffset(), inputKind(/** @type {any} */ (e)));
  }

  /** Undo or redo a step: the editor shows the text, the caret goes back. @param {"undo" | "redo"} way */
  step(way) {
    const entry = way === "undo" ? this.history.undo() : this.history.redo();
    if (!entry || !this.io) return;
    this.io.show(entry.text);
    this.placeCaret(entry.caret);
  }

  /** The keys, the right-click menu's Undo / Redo, and the caret moving (a typed step ends). @param {HTMLElement} el */
  listenHistory(el) {
    // after the editor's own handlers (registered when it drew the area): the text is the editor's by then
    el.addEventListener("input", (e) => {
      if (!(/** @type {Element} */ (e.target)?.closest?.("[data-ui]"))) this.record(e);
    });
    el.addEventListener("beforeinput", (e) => {
      if (!this.io || (e.inputType !== "historyUndo" && e.inputType !== "historyRedo")) return;
      e.preventDefault();
      this.step(e.inputType === "historyUndo" ? "undo" : "redo");
    });
    el.addEventListener("keydown", (e) => {
      if (!this.io || /** @type {Element} */ (e.target)?.closest?.("[data-ui]")) return;
      if (/^(Arrow|Home|End|Page)/.test(e.key)) this.history.close();
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const undo = e.code === "KeyZ" && !e.shiftKey;
      const redo = e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey);
      if (!undo && !redo) return;
      e.preventDefault();
      this.step(undo ? "undo" : "redo");
    });
    el.addEventListener("mousedown", () => this.history.close());
  }

  /** Tells whoever listens to the area that its content changed (as typing does). */
  changed() {
    this.el?.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /**
   * Backspace at the very start of a block matching `selector`: the block goes (word processors' way) – an empty one
   * is taken out, one with text leaves its content as plain lines. `body`: where a block keeps its content, when not
   * in itself (a box with a header). -> true when it did
   * @param {string} selector @param {(block: Element) => Element} [body]
   */
  unwrapAtStart(selector, body = (b) => b) {
    const r = this.range();
    const el = this.el;
    if (!r || !r.collapsed || !el) return false;
    let block =
      r.startContainer.nodeType === 1 ? /** @type {Element} */ (r.startContainer) : r.startContainer.parentElement;
    block = block?.closest(selector) || null;
    if (!block || !el.contains(block)) return false;
    const inner = body(block);
    if (!inner.contains(r.startContainer) && inner !== r.startContainer) return false;
    const head = document.createRange();
    head.setStart(inner, 0);
    head.setEnd(r.startContainer, r.startOffset);
    const before = head.cloneContents();
    // a line break before the caret: it's on a later line, Backspace works as usual there
    if (head.toString().replace(/[\u200b\s]/g, "") || before.querySelector?.("img, [data-raw], br")) return false;
    const empty = !inner.textContent?.replace(/[\u200b\s]/g, "") && !inner.querySelector("img, [data-raw]");
    // an empty first line in a block with something under it: that line goes, not the block
    const firstBr = firstLeaf(inner);
    if (!empty && firstBr?.nodeName === "BR") {
      const at = document.createRange();
      at.setStartAfter(firstBr);
      at.collapse(true);
      firstBr.remove();
      this.select(at);
      this.changed();
      return true;
    }
    const at = document.createRange();
    if (empty) {
      const br = document.createElement("br");
      block.replaceWith(br);
      at.setStartBefore(br);
    } else {
      const first = inner.firstChild;
      block.replaceWith(...inner.childNodes);
      if (first) at.setStartBefore(first);
    }
    at.collapse(true);
    this.select(at);
    this.changed();
    return true;
  }

  /**
   * "1. ", "- " or "* " just typed at a line's start (not in a list yet): a range over it and the list it starts, as
   * word processors do. @returns {{ range: Range, list: "ordered" | "bulleted" } | null}
   */
  listMarkBeforeCaret() {
    const r = this.range();
    if (!r || !r.collapsed || r.startContainer.nodeType !== 3 || this.inList()) return null;
    const node = r.startContainer;
    const before = String(node.nodeValue || "").slice(0, r.startOffset);
    const m = /^(1[.)]|[-*])[ \u00a0]$/.exec(before);
    if (!m) return null;
    // the line starts here: the text is the first thing in its block, or follows a line break or a block
    const prev = node.previousSibling;
    const parent = node.parentNode;
    const lineStart = prev
      ? prev.nodeName === "BR" || /^(DIV|P|UL|OL|BLOCKQUOTE|PRE|H3)$/.test(prev.nodeName)
      : parent === this.el || /^(DIV|P)$/.test(parent?.nodeName || "");
    if (!lineStart) return null;
    const over = document.createRange();
    over.setStart(node, 0);
    over.setEnd(node, r.startOffset);
    return { range: over, list: m[1].startsWith("1") ? "ordered" : "bulleted" };
  }

  /** What's selected in the area, as a detached copy (copying it). @returns {DocumentFragment | null} */
  selectedFragment() {
    const r = this.range();
    if (!r || r.collapsed) return null;
    const block = this.pickedBlock();
    if (!block) return withLink(r, this.el).cloneContents();
    const frag = document.createDocumentFragment();
    const copy = /** @type {HTMLElement} */ (block.cloneNode(true));
    copy.classList.remove("picked"); // (the outline isn't part of it)
    frag.append(copy);
    return frag;
  }

  /** Replace a range (a typed @name) with HTML. @param {Range} over @param {string} html */
  replaceRange(over, html) {
    this.select(over);
    document.execCommand("insertHTML", false, html);
  }
}

/** The elements each styling command makes (the first is the one made here). */
const STYLE_TAGS = {
  bold: ["B", "STRONG"],
  italic: ["I", "EM"],
  underline: ["U"],
  strikeThrough: ["S", "STRIKE", "DEL"],
};

/**
 * A pill styled (wrapped in <b>, <i>…) or the style taken off (a wrapper holding only it goes), as the browser did
 * to the text around it. @param {HTMLElement} pill @param {string} cmd @param {boolean} on @param {HTMLElement | null} area
 */
function stylePill(pill, cmd, on, area) {
  const tags = STYLE_TAGS[/** @type {keyof typeof STYLE_TAGS} */ (cmd)];
  /** @type {Element | null} */
  let styled = null;
  for (let n = pill.parentElement; n && n !== area; n = n.parentElement) if (tags.includes(n.nodeName)) styled = n;
  if (on && !styled) {
    const w = document.createElement(tags[0].toLowerCase());
    pill.replaceWith(w);
    w.append(pill);
  } else if (!on && styled && styled.textContent === pill.textContent) {
    styled.replaceWith(...styled.childNodes);
  }
}

/** The first thing in an element that isn't an empty text or an editor's own control (a box's header). @param {Node} el */
function firstLeaf(el) {
  for (const k of Array.from(el.childNodes)) {
    if (k.nodeType === 3 && !(k.nodeValue || "").replace(/[\u200b\s]/g, "")) continue;
    if (k.nodeType === 1 && /** @type {Element} */ (k).hasAttribute("data-ui")) continue;
    return k;
  }
  return null;
}

/** An element from HTML the app made itself. @param {string} html @returns {HTMLElement} */
export function element(html) {
  const t = document.createElement("template");
  t.innerHTML = html;
  return /** @type {HTMLElement} */ (t.content.firstElementChild);
}
