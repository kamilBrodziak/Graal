// @ts-check
// Teaching the reader from your corrections in the capture panel (pure, no DOM):
//   - a value you picked with ⌖ whose label the rules don't know -> "add this label"
//   - a page section all of whose lines you skipped / removed, or one you marked with "Not the order…" -> "skip it"
//   - each saved order -> a practice page (redacted) with what you corrected, for tests/orders (training)
// Accepted suggestions go into your rules (config folder rules/orders.json), for this shop or all shops.
import { labelOf, parseMoney } from "../reader/index.js";
import { redactLines } from "../../../core/privacy.js";

/** @typedef {{ id: string, kind: "label" | "section", field?: string, phrase: string, why: string }} Suggestion */

const clean = (t) =>
  String(t || "")
    .replace(/[:\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
/** A section's phrase as a "skip it" suggestion and the rules have it ("Polecane:" -> "polecane"). */
export const sectionPhrase = (section) => clean(section).toLowerCase();
const usable = (t) => t.length >= 3 && t.length <= 40 && /\p{L}{3}/u.test(t) && !/\d{3}/.test(t);

/**
 * You picked `picked` (text) as the order's `field` (total, shipping, discount, date): its label on the page, when
 * the rules don't read that label as that field. The label is the text before the value on its line, else the
 * line before it.
 * @returns {Suggestion | null}
 */
export function labelSuggestion(field, picked, lines, rules = undefined) {
  const value = clean(String(picked).split(/\n/)[0]);
  if (!value) return null;
  const i = (lines || []).findIndex((l) => String(l).includes(value));
  if (i < 0) return null;
  const line = String(lines[i]);
  const before = clean(line.slice(0, line.indexOf(value)));
  const label = usable(before)
    ? before
    : usable(clean(lines[i - 1])) && !parseMoney(lines[i - 1])
      ? clean(lines[i - 1])
      : "";
  if (!label) return null;
  const kind = field === "date" ? null : labelOf(label, rules);
  if (field !== "date" && kind === field) return null;
  return {
    id: `label:${field}:${label.toLowerCase()}`,
    kind: "label",
    field,
    phrase: label.toLowerCase(),
    why:
      field === "date"
        ? `"${label}" is the order date's label`
        : `"${label}" is the ${field}${kind ? ` (read as ${kind} now)` : " (not read now)"}`,
  };
}

/**
 * Sections whose every line you skipped or removed (recommendations, gifts…): skip them next time.
 * @param {{ section?: string, keep?: boolean }[]} kept the lines as saved
 * @param {string[]} removed sections of the lines you removed
 * @returns {Suggestion[]}
 */
export function sectionSuggestions(kept, removed = [], rules = undefined) {
  const by = new Map();
  for (const l of kept) if (l.section) by.set(l.section, [...(by.get(l.section) || []), !!l.keep]);
  for (const s of removed) if (s) by.set(s, [...(by.get(s) || []), false]);
  const out = [];
  for (const [section, keeps] of by) {
    const name = clean(section);
    if (
      keeps.some(Boolean) ||
      // something else is kept: the order isn't all in this section (never suggest skipping the order itself)
      !kept.some((l) => l.keep && l.section !== section) ||
      !usable(name) ||
      rules?.recommendations?.test(name) ||
      rules?.summaryHeadings?.test(name)
    )
      continue;
    out.push(
      /** @type {Suggestion} */ ({
        id: `section:${name.toLowerCase()}`,
        kind: "section",
        phrase: name.toLowerCase(),
        why: `nothing under "${name}" was part of the order`,
      }),
    );
  }
  return out;
}

/** A heading you marked with "Not the order…": skip what's under it. */
export const excludeSuggestion = (text) => {
  const name = clean(String(text).split(/\n/)[0]);
  return usable(name)
    ? /** @type {Suggestion} */ ({
        id: `section:${name.toLowerCase()}`,
        kind: "section",
        phrase: name.toLowerCase(),
        why: `you marked "${name}" as not part of the order`,
      })
    : null;
};

/**
 * An accepted suggestion as a change of your rules (the shape of rules/orders.json): for all shops, or for this
 * one (`sites.<host>` with its host, so it applies on that shop only).
 */
export function ruleChange(sug, host = "") {
  const add =
    sug.kind === "label"
      ? sug.field === "date"
        ? { dates: { labels: [sug.phrase] } }
        : { summary: { labels: { [sug.field]: [sug.phrase] } } }
      : { sections: { recommendations: [sug.phrase] } };
  return host ? { sites: { [host]: { hosts: [host, `*.${host}`], add } } } : add;
}

/** Adds a rule change to your rules object (lists add up, no duplicates). */
export function addToRules(rules, change) {
  const merge = (a, b) => {
    if (Array.isArray(b)) return [...new Set([...(Array.isArray(a) ? a : []), ...b])];
    if (b && typeof b === "object") {
      const out = { ...(a && typeof a === "object" && !Array.isArray(a) ? a : {}) };
      for (const [k, v] of Object.entries(b)) out[k] = merge(out[k], v);
      return out;
    }
    return b;
  };
  return merge(rules || {}, change);
}

/** A taught rule taken back: a change of your rules (ruleChange) whose phrases go. */
export function dropFromRules(rules, change) {
  const cut = (a, b) => {
    if (Array.isArray(b)) return Array.isArray(a) ? a.filter((x) => !b.includes(x)) : a;
    if (!b || typeof b !== "object" || !a || typeof a !== "object") return a;
    const out = { ...a };
    // (a shop's `hosts` stay: they only say where its other rules apply)
    for (const [k, v] of Object.entries(b)) if (k !== "hosts" && k in out) out[k] = cut(out[k], v);
    return out;
  };
  return cut(rules || {}, change);
}

/** A change from the panel's queue: a rule to add, or `{ forget: <change> }` to take back. */
export const applyRuleChange = (rules, change) =>
  change?.forget ? dropFromRules(rules, change.forget) : addToRules(rules, change);

/** The headings your rules skip on a shop's pages: [{ phrase, everywhere (taught for all shops) }]. */
export function skippedHeadings(rules, host) {
  const texts = (list) => (list?.phrases || list || []).filter((p) => typeof p === "string" && !p.startsWith("!"));
  return [
    ...texts(rules?.sites?.[host]?.add?.sections?.recommendations).map((phrase) => ({ phrase, everywhere: false })),
    ...texts(rules?.sections?.recommendations).map((phrase) => ({ phrase, everywhere: true })),
  ];
}

/**
 * A practice page from a saved capture: the page's reading without personal details, and what you saved (your
 * corrections). tests/orders/training.mjs turns these into test pages.
 */
export function practicePage(snap, href, session) {
  let host = "";
  try {
    host = new URL(href).hostname;
  } catch {}
  return {
    host,
    url: host ? `https://${host}/` : "",
    at: new Date().toISOString(),
    rows: (snap.rows || []).map((r) => ({ ...r, lines: redactLines(r.lines) })),
    lines: redactLines(snap.lines),
    saved: {
      lines: session.lines.map((l) => ({
        name: l.name,
        qty: l.qty,
        price: l.price,
        tax: l.tax || 0,
        keep: !!l.keep,
        section: l.section || "",
      })),
      total: session.o.total,
      shipping: session.o.shipping,
      discount: session.o.discount,
      date: session.o.date,
      currency: session.o.currency,
    },
  };
}
