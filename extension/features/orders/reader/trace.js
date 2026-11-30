// @ts-check
// Why the reader read what it read: each decision with the rule and phrase behind it. Shown in the capture panel
// ("Why?") and printed by the tests when a page reads wrong.

/** @typedef {{ stage: string, what: string, rule?: string, phrase?: string, text?: string }} Step */

export class Trace {
  constructor() {
    /** @type {Step[]} */
    this.steps = [];
  }
  /** @param {string} stage reading stage (rows, item, summary, date, fixup) @param {string} what */
  add(stage, what, { rule = "", phrase = "", text = "" } = {}) {
    this.steps.push({
      stage,
      what,
      ...(rule ? { rule } : {}),
      ...(phrase ? { phrase } : {}),
      ...(text ? { text: String(text).slice(0, 120) } : {}),
    });
  }
  /** One line per step, for logs and test failures. */
  toString() {
    return this.steps
      .map(
        (s) =>
          `[${s.stage}] ${s.what}${s.rule ? ` <- ${s.rule}${s.phrase ? ` "${s.phrase}"` : ""}` : ""}${s.text ? ` | ${s.text}` : ""}`,
      )
      .join("\n");
  }
}
