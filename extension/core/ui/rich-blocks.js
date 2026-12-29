// @ts-check
// The blocks in a rich text area (a quote, a spoiler, code, a template's box) as things of their own, for RichSurface:
// a click on a block's heading selects all of it (copied, cut, deleted whole), and the caret can stand beside a block –
// before or after it, as beside a picture – where the browser has no place for one: when the block is the first or last
// thing, or next to another. Nothing is added to the text by standing there: typing starts a line, Enter adds an empty
// one, Backspace and Delete take an empty line away, or select the block. Its look: rich-surface.css.

/** @typedef {import("./rich-surface.js").RichSurface} RichSurface */
/** @typedef {"previousSibling" | "nextSibling"} Way */

export class RichBlocks {
  /** which elements are blocks (a selector; "": none) */
  selector = "";
  /**
   * @type {{ block: HTMLElement, range: Range } | null} the block selected by its heading, and the selection as the
   * browser keeps it (it moves the ends into the text around: the selection alone doesn't say which block it is)
   */
  picked = null;
  /**
   * @type {{ block: HTMLElement, after: boolean, range: Range } | null} the caret beside a block: drawn on the block, the
   * browser's own (hidden) waits at that edge inside it
   */
  gap = null;

  /** @param {RichSurface} rich */
  constructor(rich) {
    this.rich = rich;
  }

  /** The block selected by its heading, while the selection is still that. @returns {HTMLElement | null} */
  pickedBlock() {
    return this.isStill(this.picked) ? /** @type {any} */ (this.picked).block : null;
  }

  /** The caret beside a block, while it's still there. */
  gapNow() {
    return this.isStill(this.gap) ? this.gap : null;
  }

  /** @param {{ block: HTMLElement, range: Range } | null} kept */
  isStill(kept) {
    const r = kept && this.rich.range();
    if (!kept || !r || !kept.block.isConnected) return false;
    const same = r.startContainer === kept.range.startContainer && r.startOffset === kept.range.startOffset;
    return same && r.endContainer === kept.range.endContainer && r.endOffset === kept.range.endOffset;
  }

  /** Selects a whole block. @param {HTMLElement} block */
  pick(block) {
    const r = document.createRange();
    r.selectNode(block);
    this.gap = null;
    this.picked = { block, range: this.put(r) };
    this.show();
  }

  /** The caret beside a block. @param {HTMLElement} block @param {boolean} after */
  stand(block, after) {
    // (an empty text there would show as a line)
    const way = after ? "nextSibling" : "previousSibling";
    for (let k = block[way]; k && isBlank(k); k = block[way]) k.remove();
    this.picked = null;
    this.gap = { block, after, range: this.put(edgeOf(block, after)) };
    this.show();
  }

  /** The caret or the selection put at a range. @param {Range} r @returns {Range} it as the browser keeps it */
  put(r) {
    this.rich.el?.focus({ preventScroll: true });
    this.rich.select(r);
    return (this.rich.range() || r).cloneRange();
  }

  leaveGap() {
    this.gap = null;
    this.show();
  }

  /** The selected block is outlined (its heading isn't text, the browser's colour doesn't reach it), the caret beside one drawn. */
  show() {
    const el = this.rich.el;
    // (no selection here: a toolbar's field has it, and gives it back)
    if (!el || (!this.rich.range() && !(this.gap && !this.gap.block.isConnected))) return;
    const block = this.pickedBlock();
    const gap = this.gapNow();
    if (!block) this.picked = null;
    if (!gap) this.gap = null;
    for (const b of el.querySelectorAll(".picked, .gap-before, .gap-after"))
      b.classList.remove("picked", "gap-before", "gap-after");
    block?.classList.add("picked");
    gap?.block.classList.add(gap.after ? "gap-after" : "gap-before");
    el.classList.toggle("gapped", !!gap);
  }

  /** @param {Node | null} n @returns {n is HTMLElement} */
  isBlock(n) {
    return !!this.selector && n?.nodeType === 1 && /** @type {Element} */ (n).matches(this.selector);
  }

  /** The block whose heading is at the pointer. @param {MouseEvent} e @returns {HTMLElement | null} */
  headingAt(e) {
    const at = /** @type {HTMLElement} */ (e.target);
    const head = at.closest?.("[data-ui]");
    if (head) {
      const box = head.parentElement;
      return !at.closest("button, select, input, label") && this.isBlock(box) ? box : null;
    }
    // (a click on a ::before is a click on its element: the heading is what's above its content, or before an inline one)
    if (!this.isBlock(at)) return null;
    const inside = document.createRange();
    inside.selectNodeContents(at);
    const rects = [...inside.getClientRects()];
    if (!rects.length) return e.clientY < at.getBoundingClientRect().top + 22 ? at : null;
    const above = e.clientY < Math.min(...rects.map((x) => x.top));
    const before = e.clientX < rects[0].left && e.clientY <= rects[0].bottom;
    return above || (before && !ownsLine(at)) ? at : null;
  }

  /** @param {HTMLElement} el */
  listen(el) {
    const own = (/** @type {Event} */ e) => !(/** @type {Element} */ (e.target)?.closest?.("[data-ui]"));
    const plain = (/** @type {KeyboardEvent} */ e) => !(e.shiftKey || e.ctrlKey || e.altKey || e.metaKey);
    el.addEventListener("mousedown", (e) => {
      if (this.gap) this.leaveGap();
      // the right button too: the menu's Copy, Cut and Delete are then for the block
      if (!this.selector || e.button === 1 || e.shiftKey || !el.isContentEditable) return;
      const block = this.headingAt(e);
      if (!block) return;
      e.preventDefault();
      this.pick(block);
    });
    // a click in the empty space under a last block (or over a first one): beside it, not in it
    el.addEventListener("click", (e) => {
      if (e.target !== el || !el.isContentEditable || !this.rich.range()?.collapsed) return;
      const last = real(el.lastChild, "previousSibling");
      const first = real(el.firstChild, "nextSibling");
      if (this.isBlock(last) && ownsLine(last) && e.clientY > last.getBoundingClientRect().bottom)
        this.stand(last, true);
      else if (this.isBlock(first) && ownsLine(first) && e.clientY < first.getBoundingClientRect().top)
        this.stand(first, false);
    });
    // beside a block the keys are for the block: before the editor's own (its Backspace, its Enter)
    el.addEventListener(
      "keydown",
      (e) => {
        if (!this.selector || e.isComposing || !own(e)) return;
        if (!this.gapNow()) return;
        if (/^(Arrow|Home|End|Page)/.test(e.key) && !(plain(e) && e.key.startsWith("Arrow"))) return this.leaveGap();
        if (e.ctrlKey || e.altKey || e.metaKey || !this.gapKey(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.rich.history.close();
      },
      true,
    );
    // (after the editor's own keys: a list of names open takes the arrows)
    el.addEventListener("keydown", (e) => {
      if (!this.selector || e.defaultPrevented || e.isComposing || !plain(e) || !own(e)) return;
      const done = /^Arrow/.test(e.key)
        ? this.leaveBlock(e.key)
        : (e.key === "Backspace" || e.key === "Delete") && this.removeLine(e.key === "Backspace");
      if (done) e.preventDefault();
    });
    for (const kind of ["compositionstart", "paste"])
      el.addEventListener(kind, (e) => {
        if (!own(e) || e.defaultPrevented || !el.isContentEditable) return;
        this.removeWhole();
        this.openLine();
      });
    // Ctrl+A with only a block there: the block, not just its text
    el.addEventListener("keydown", (e) => {
      if (e.code !== "KeyA" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || !own(e)) return;
      const only = real(el.firstChild, "nextSibling");
      if (!this.isBlock(only) || only !== real(el.lastChild, "previousSibling")) return;
      e.preventDefault();
      this.pick(only);
    });
    // the browser empties a selected block and leaves its shell, and types inside the one the caret is beside
    el.addEventListener("beforeinput", (e) => {
      if (e.isComposing || e.inputType === "deleteByDrag") return;
      const whole = !!this.widened();
      if (!whole && !this.gapNow()) return;
      const typed = e.inputType === "insertText" ? e.data || "" : "";
      if (!typed && !e.inputType.startsWith("delete")) return;
      e.preventDefault();
      if (whole) this.removeWhole();
      if (!typed) return;
      this.openLine();
      document.execCommand("insertText", false, typed);
    });
  }

  /** A key while the caret is beside a block. @param {string} key -> true when it did something (or nothing is right) */
  gapKey(key) {
    const gap = this.gapNow();
    if (!gap) return false;
    const { block, after } = gap;
    if (key === "Enter") return this.addLine();
    if (key === "Backspace" || key === "Delete") {
      // towards the block: all of it, selected first
      if ((key === "Backspace") === after) this.pick(block);
      else this.eat(block, after);
      return true;
    }
    if (!key.startsWith("Arrow")) return false;
    const on = key === "ArrowRight" || key === "ArrowDown";
    // into the block: the browser's caret is already there
    if (on !== after) {
      this.leaveGap();
      return true;
    }
    const next = real(block[after ? "nextSibling" : "previousSibling"], after ? "nextSibling" : "previousSibling");
    const parent = block.parentElement;
    if (next) this.enter(next, !after);
    else if (this.isBlock(parent)) this.stand(parent, after);
    else if (parent !== this.rich.el) {
      // in a list's item: the browser knows the way to the next one
      this.leaveGap();
      return false;
    }
    return true;
  }

  /** The caret in what's next to a block: at its end or its start. @param {Node} n @param {boolean} end */
  enter(n, end) {
    this.gap = null;
    this.put(edgeOf(n, end));
    this.show();
  }

  /** Beside a block, Backspace before it / Delete after it: an empty line there goes; text there gets the caret. */
  eat(/** @type {HTMLElement} */ block, /** @type {boolean} */ after) {
    const way = after ? "nextSibling" : "previousSibling";
    const n = real(block[way], way);
    if (!n) return;
    if (this.isBlock(n)) return this.pick(n);
    // before the block a line break may be the end of a line of text
    const over = n.nodeName === "BR" && !after ? real(n.previousSibling, way) : null;
    if (n.nodeName !== "BR" || (over && over.nodeName !== "BR" && !ownsLine(over))) return this.enter(n, !after);
    /** @type {ChildNode} */ (n).remove();
    this.stand(block, after);
    this.rich.changed();
  }

  /** Enter beside a block: an empty line – above it (the caret stays by the block) or under it (the caret on it). */
  addLine() {
    const gap = this.gapNow();
    if (!gap) return false;
    const { block, after } = gap;
    if (after && !ownsLine(block)) {
      this.openLine();
      document.execCommand("insertLineBreak");
      return true;
    }
    const br = document.createElement("br");
    if (after) {
      block.after(br);
      this.enter(br, false);
    } else {
      const prev = real(block.previousSibling, "previousSibling");
      block.before(br);
      if (prev && prev.nodeName !== "BR" && !ownsLine(prev)) br.before(document.createElement("br"));
      this.stand(block, false);
    }
    this.rich.changed();
    return true;
  }

  /** The caret beside a block gets a line of its own there, for what's typed or put in. */
  openLine() {
    const gap = this.gapNow();
    if (!gap) return;
    const { block, after } = gap;
    const way = after ? "nextSibling" : "previousSibling";
    const n = real(block[way], way);
    // (a character gives the caret a place; the editor reading it back leaves it out)
    const line = document.createTextNode("\u200b");
    block[after ? "after" : "before"](line);
    if (n && ownsLine(block) && !ownsLine(n)) {
      if (after) line.after(document.createElement("br"));
      else if (n.nodeName !== "BR") line.before(document.createElement("br"));
    }
    this.enter(line, true);
  }

  /**
   * Backspace on an empty line under a block, Delete on one above it (or Backspace, when that's the first line): the
   * line goes, the caret is beside the block. -> true when it did @param {boolean} back
   */
  removeLine(back) {
    const r = this.rich.range();
    if (!r?.collapsed) return false;
    const at = r.startContainer;
    const inText = at.nodeType === 3;
    if (inText && !isBlank(at)) return false;
    const before = real(inText ? at.previousSibling : at.childNodes[r.startOffset - 1] || null, "previousSibling");
    let end = real(inText ? at.nextSibling : at.childNodes[r.startOffset] || null, "nextSibling");
    // text on the line, or a line break only ending it
    if (before && before.nodeName !== "BR" && !ownsLine(before)) return false;
    if (end && end.nodeName !== "BR" && !ownsLine(end)) return false;
    if (!inText && !end && !isBlank(at.childNodes[r.startOffset] || at)) return false;
    const br = end?.nodeName === "BR" ? /** @type {ChildNode} */ (end) : null;
    if (br) end = real(br.nextSibling, "nextSibling");
    const over = this.isBlock(before) ? before : null;
    const under = this.isBlock(end) ? end : null;
    const block = back ? over || (before ? null : under) : under;
    if (!block) return false;
    br?.remove();
    if (inText) /** @type {ChildNode} */ (at).remove();
    this.stand(block, block === over);
    this.rich.changed();
    return true;
  }

  /**
   * An arrow out of a block with nothing on that side of it, or another block: → at its end or ↓ on its last line, ← at
   * its start or ↑ on its first line. The caret stands beside it. -> true when it did @param {string} key
   */
  leaveBlock(key) {
    const r = this.rich.range();
    const el = this.rich.el;
    if (!r || !el) return false;
    const on = key === "ArrowRight" || key === "ArrowDown";
    const byLine = key === "ArrowDown" || key === "ArrowUp";
    const way = on ? "nextSibling" : "previousSibling";
    let block = this.pickedBlock();
    if (!block) {
      if (!r.collapsed) return false;
      block = /** @type {HTMLElement | null} */ (this.rich.caretElement()?.closest(this.selector) || null);
      if (!block || !el.contains(block) || !atEdge(block, r, on, byLine)) return false;
    }
    if (!this.isBlock(real(block[way], way))) {
      for (let n = /** @type {Node} */ (block); n !== el; n = /** @type {Node} */ (n.parentNode)) {
        if (real(n[way], way)) return false;
        // out of the inner block first; ↓ and ↑ go to what is past the outer one, when there is something
        if (!byLine) break;
      }
    }
    this.stand(block, on);
    return true;
  }

  /**
   * The selection with the blocks it takes whole, or null when that's no more than the selection: the browser keeps its
   * ends in the text, so "all" starts inside a first quote – and deleting that leaves the quote's frame.
   * @returns {Range | null}
   */
  widened() {
    const r = this.rich.range();
    const el = this.rich.el;
    if (!r || !el || !this.selector) return null;
    const w = r.cloneRange();
    const block = this.pickedBlock();
    if (block) {
      w.selectNode(block);
      return w;
    }
    if (r.collapsed) return null;
    const all = real(el.firstChild, "nextSibling") !== real(el.lastChild, "previousSibling");
    if (
      all &&
      el.querySelector(`${this.selector}, ul, ol`) &&
      atEdge(el, r, false, false) &&
      atEdge(el, r, true, false)
    ) {
      w.selectNodeContents(el);
      return w;
    }
    for (let n = r.startContainer; n !== el; n = /** @type {Node} */ (n.parentNode))
      if (this.isBlock(n) && !n.contains(r.endContainer) && atEdge(n, r, false, false)) w.setStartBefore(n);
    for (let n = r.endContainer; n !== el; n = /** @type {Node} */ (n.parentNode))
      if (this.isBlock(n) && !n.contains(r.startContainer) && atEdge(n, r, true, false)) w.setEndAfter(n);
    const same = w.startContainer === r.startContainer && w.endContainer === r.endContainer;
    return same ? null : w;
  }

  /**
   * What's selected goes, when that's whole blocks (one by its heading, or among more text): the caret in its place,
   * the lines around it stay lines. -> true when it did
   */
  removeWhole() {
    const at = this.widened();
    if (!at) return false;
    this.picked = null;
    const ownLine = [...at.cloneContents().children].some((x) => /^(DIV|BLOCKQUOTE|PRE|UL|OL)$/.test(x.nodeName));
    at.deleteContents();
    at.collapse(true);
    const n = at.startContainer;
    const inText = n.nodeType === 3;
    const prev =
      inText && !isBlank(n)
        ? n
        : real(inText ? n.previousSibling : n.childNodes[at.startOffset - 1] || null, "previousSibling");
    const next = real(inText ? n.nextSibling : n.childNodes[at.startOffset] || null, "nextSibling");
    const text = (/** @type {Node | null} */ x) => !!x && x.nodeName !== "BR" && !ownsLine(x);
    // text before and after a block on lines of their own: they'd run together
    if (ownLine && text(prev) && text(next)) {
      const br = document.createElement("br");
      at.insertNode(br);
      at.setStartAfter(br);
      at.collapse(true);
    }
    if (n !== this.rich.el && !inText && !n.childNodes.length) n.appendChild(document.createElement("br"));
    // only blocks around: the caret beside one, not in it
    if (this.isBlock(next) && (!prev || ownsLine(prev))) this.stand(next, false);
    else if (this.isBlock(prev) && !next) this.stand(prev, true);
    else this.put(at);
    this.rich.changed();
    return true;
  }
}

/** A text node with nothing to see in it. @param {Node} n */
const isBlank = (n) => n.nodeType === 3 && !(n.nodeValue || "").replace(/\u200b/g, "");

/** The node itself, or the next one that way with something to see in it. @param {ChildNode | null} n @param {Way} way */
function real(n, way) {
  while (n && isBlank(n)) n = n[way];
  return n;
}

/** An element on lines of its own (not within a line of text). @param {Node} n */
const ownsLine = (n) =>
  n.nodeType === 1 && n.nodeName !== "BR" && !getComputedStyle(/** @type {Element} */ (n)).display.startsWith("inline");

/** The caret's place at the end or the start of a node (a box's own header isn't its text). @param {Node} n @param {boolean} end */
function edgeOf(n, end) {
  const at = document.createRange();
  const el = n.nodeType === 1 ? /** @type {HTMLElement} */ (n) : null;
  const head = !end && el?.querySelector(":scope > [data-ui]");
  if (n.nodeName === "BR") at.setStartBefore(n);
  else if (el && (el.contentEditable === "false" || n.nodeName === "IMG")) {
    if (end) at.setStartAfter(n);
    else at.setStartBefore(n);
  } else if (head) at.setStartAfter(head);
  else at.setStart(n, end ? (el ? n.childNodes.length : (n.nodeValue || "").length) : 0);
  at.collapse(true);
  return at;
}

/**
 * The caret is at the block's end (`end`) or its start; `byLine`: on its last or first line. @param {HTMLElement} block
 * @param {Range} caret @param {boolean} end @param {boolean} byLine
 */
function atEdge(block, caret, end, byLine) {
  // what's between the caret and that edge (a box's own header isn't its text)
  const rest = document.createRange();
  if (end) {
    rest.setStart(caret.endContainer, caret.endOffset);
    rest.setEnd(block, block.childNodes.length);
  } else {
    const head = block.querySelector(":scope > [data-ui]");
    if (head) rest.setStartAfter(head);
    else rest.setStart(block, 0);
    rest.setEnd(caret.startContainer, caret.startOffset);
  }
  const inside = rest.cloneContents();
  // (the headers of the boxes it's in aren't text before it)
  if (!end) for (const x of inside.querySelectorAll("[data-ui]")) x.remove();
  const all = inside.textContent || "";
  const breaks = inside.querySelectorAll("br").length + (all.match(/\n/g) || []).length;
  // one line break at the very end only holds the last line open
  if (breaks > (end ? 1 : 0)) return false;
  const text = all.replace(/\u200b/g, "");
  if (!text.replace(/\n$/, "") && !inside.querySelector("img, [data-raw], [data-ui]")) return true;
  if (!byLine || breaks) return false;
  const rects = [...rest.getClientRects()].filter((x) => x.width);
  const size = parseFloat(getComputedStyle(block).fontSize) || 14;
  return Math.max(...rects.map((x) => x.bottom)) - Math.min(...rects.map((x) => x.top)) < size * 2.2;
}
