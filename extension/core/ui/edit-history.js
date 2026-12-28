// @ts-check
// Undo / redo for a rich text editor (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z): the text after each change and where the caret
// was. The browser's own undo can't be used: the editors change their content themselves (a spoiler put around the
// selection, a quote taken away with Backspace, a pill, drawing the text again), which the browser doesn't record.
// Steps are as in a word processor: a word typed is one step (it ends after a space or a punctuation mark), and so is
// deleting in a row; switching between typing and deleting, moving the caret, a pause, or any other change (a button,
// Enter, pasting) starts a new one. The forum's rich editor and the template editor each keep one.

/** @typedef {{ text: string, caret: number }} Entry */
/** @typedef {"insert" | "delete" | null} Kind */

/** What a change was, from its input event: typing, deleting, or something else (a step of its own). */
export function inputKind(/** @type {{ inputType?: string, data?: string | null } | null | undefined} */ e) {
  const type = e?.inputType || "";
  if (type === "insertText")
    return { kind: /** @type {Kind} */ ("insert"), closes: /[\s.,;:!?)]$/.test(e?.data || "") };
  if (type === "deleteContentBackward" || type === "deleteContentForward")
    return { kind: /** @type {Kind} */ ("delete"), closes: false };
  return { kind: /** @type {Kind} */ (null), closes: true };
}

export class EditHistory {
  /** @param {{ pause?: number, max?: number }} [opts] pause: ms without typing that ends a step; max: steps kept */
  constructor({ pause = 1000, max = 300 } = {}) {
    this.pause = pause;
    this.max = max;
    /** @type {Entry[]} */
    this.entries = [];
    this.at = -1;
    /** @type {Kind} */
    this.kind = null;
    this.closed = true;
    this.last = 0;
  }

  /** Starts again from this text (another text opened, or changed from outside). @param {string} text @param {number} [caret] */
  reset(text, caret = 0) {
    this.entries = [{ text, caret }];
    this.at = 0;
    this.close();
  }

  /** The step being typed is done (the caret moved). */
  close() {
    this.closed = true;
  }

  /**
   * A change: the text after it, the caret, and what it was (inputKind). @param {string} text @param {number} caret
   * @param {{ kind?: Kind, closes?: boolean, now?: number }} [o]
   */
  record(text, caret, { kind = null, closes = !kind, now = Date.now() } = {}) {
    if (this.at < 0) return this.reset(text, caret);
    if (this.entries[this.at].text === text) return;
    // what was undone can't be redone after a new change
    this.entries.length = this.at + 1;
    const joins = !!kind && kind === this.kind && !this.closed && now - this.last < this.pause && this.at > 0;
    if (joins) this.entries[this.at] = { text, caret };
    else this.entries.push({ text, caret });
    if (this.entries.length > this.max) this.entries.shift();
    this.at = this.entries.length - 1;
    this.kind = kind;
    this.closed = closes;
    this.last = now;
  }

  /** The step before, or null. @returns {Entry | null} */
  undo() {
    if (this.at <= 0) return null;
    this.at--;
    this.close();
    return this.entries[this.at];
  }

  /** The step undone last, again, or null. @returns {Entry | null} */
  redo() {
    if (this.at >= this.entries.length - 1) return null;
    this.at++;
    this.close();
    return this.entries[this.at];
  }
}
