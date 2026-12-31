// @ts-check
// The order reader's vocabulary: the JSON files in ../rules (see its README) compiled into patterns, plus the
// shop's own additions (sites.json) and yours (rules/orders.json in the config folder).
import money from "../rules/money.json" with { type: "json" };
import dates from "../rules/dates.json" with { type: "json" };
import summary from "../rules/summary.json" with { type: "json" };
import sections from "../rules/sections.json" with { type: "json" };
import lines from "../rules/lines.json" with { type: "json" };
import names from "../rules/names.json" with { type: "json" };
import sites from "../rules/sites.json" with { type: "json" };

/** The rule files as they ship, one object (the shape of a user's rules/orders.json). */
export const BUILT_IN = Object.freeze({ money, dates, summary, sections, lines, names });
export const SITES = sites.sites;

/* ---------- phrases -> patterns ---------- */

/** @typedef {string | { phrase?: string, re?: string, why?: string }} Entry */

// (not "-" or "/": with the Unicode flag "\-" is an invalid escape outside a character class)
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A phrase -> regex source. Words match whole (Polish letters count as letters); spaces match any whitespace;
 * `*` = the rest of a word, `#` = a number, `^` / `$` = start / end of the line.
 */
export function phraseSource(phrase) {
  let s = String(phrase).trim();
  const start = s.startsWith("^");
  const end = s.endsWith("$");
  if (start) s = s.slice(1);
  if (end) s = s.slice(0, -1);
  const body = s
    .split(/\s+/)
    .map((word) => [...word].map((ch) => (ch === "*" ? "\\p{L}*" : ch === "#" ? "\\d+" : escapeRe(ch))).join(""))
    .join("\\s+");
  return `${start ? "^\\s*" : "(?<!\\p{L})"}${body}${end ? "\\s*$" : "(?!\\p{L})"}`;
}

/** A named list of phrases: `test(text)`, `which(text)` (the phrase that matched, for the trace), `source`. */
export class Rule {
  /** @param {string} name @param {Entry[]} entries */
  constructor(name, entries) {
    this.name = name;
    this.entries = (entries || []).map((e) => {
      const label = typeof e === "string" ? e : e.phrase || `re:${e.re}`;
      const src = typeof e === "string" ? phraseSource(e) : e.phrase ? phraseSource(e.phrase) : e.re;
      try {
        return { label, src, why: typeof e === "string" ? "" : e.why || "", re: new RegExp(src, "iu") };
      } catch (err) {
        throw new Error(`Order rule ${name}: bad pattern ${JSON.stringify(e)} (${err.message})`);
      }
    });
    this.source = this.entries.length ? this.entries.map((e) => `(?:${e.src})`).join("|") : "(?!)";
    this.re = new RegExp(this.source, "iu");
  }
  /** @param {string} text */
  test(text) {
    return this.re.test(String(text ?? ""));
  }
  /** @param {string} text -> the matching entry's phrase, or null */
  which(text) {
    const t = String(text ?? "");
    return this.entries.find((e) => e.re.test(t))?.label ?? null;
  }
}

/* ---------- merging: built-in + a shop's additions + yours ---------- */

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const key = (e) => (typeof e === "string" ? e : e.phrase || `re:${e.re}`);

/** Lists add up; "!phrase" removes a phrase; objects merge; a list given where the base has { phrases } goes there. */
export function mergeRules(base, add) {
  if (add === undefined) return base;
  if (Array.isArray(base) && Array.isArray(add)) {
    const drop = new Set(add.filter((e) => typeof e === "string" && e.startsWith("!")).map((e) => e.slice(1)));
    const kept = base.filter((e) => !drop.has(key(e)));
    const have = new Set(kept.map(key));
    return [...kept, ...add.filter((e) => !(typeof e === "string" && e.startsWith("!")) && !have.has(key(e)))];
  }
  if (isObj(base) && Array.isArray(add) && Array.isArray(base.phrases))
    return { ...base, phrases: mergeRules(base.phrases, add) };
  if (isObj(base) && isObj(add)) {
    const out = { ...base };
    for (const [k, v] of Object.entries(add)) if (!k.startsWith("$")) out[k] = mergeRules(base[k], v);
    return out;
  }
  return add;
}

/** A host against site patterns ("amazon.*", "*.gamefound.com", "shop.pl"). */
const hostMatches = (hosts, host) =>
  (hosts || []).some((h) => new RegExp(`^${String(h).split("*").map(escapeRe).join(".+")}$`, "i").test(host));

/** The shop's entry in sites.json for a page address, or null. */
export function siteOf(url) {
  let host = "";
  try {
    host = new URL(String(url || "")).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const [id, s] of Object.entries(SITES)) if (hostMatches(s.hosts, host)) return { id, ...s };
  return null;
}

/* ---------- compiled ---------- */

const list = (v) => (Array.isArray(v) ? v : v?.phrases || []);

/** @param {any} raw the merged rule files -> patterns the reader uses */
export function compileRules(raw, { site = null } = {}) {
  const r = (name, v) => new Rule(name, list(v));
  const cur = Object.fromEntries(Object.entries(raw.money.currencies).map(([k, v]) => [k.toLowerCase(), v]));
  const sym = Object.keys(raw.money.currencies)
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
    .join("|");
  const num = String.raw`(?<!\d)(?:\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?:[.,]\d{1,2})?(?!\d)|\d+(?:[.,]\d{1,2})?)`;
  const S = raw.summary;
  const L = raw.lines;
  const N = raw.names;
  return {
    site: site?.id || null,
    fixupsOff: new Set(/** @type {any} */ (site)?.fixups?.off || []),
    /** the page title's pattern naming the order's project (sites.json `project`), or null */
    project: site?.project ? new RegExp(site.project, "iu") : null,
    money: {
      currencies: cur,
      sym,
      symRe: new RegExp(sym, "gi"),
      moneyRe: new RegExp(String.raw`(?:(${sym})\s?)?(${num})(?:\s?(${sym}))?`, "gi"),
    },
    months: Object.entries(raw.dates.months).sort((a, b) => b[0].length - a[0].length),
    dateLabel: r("dates.labels", raw.dates.labels),
    lateDateLabel: r("dates.lateLabels", raw.dates.lateLabels),
    /** the shop's numeric dates are month first (sites.json `dateOrder`) */
    monthFirst: site?.dateOrder === "mdy",
    /** the shop's products are read from its lines (sites.json `lineItems`, line-items.js), or null */
    lineItems: site?.lineItems
      ? {
          end: r("lineItems.end", site.lineItems.end),
          each: r("lineItems.each", site.lineItems.each),
          nameAbove: !!site.lineItems.nameAbove,
        }
      : null,
    labelOrder: S.order,
    labels: Object.fromEntries(S.order.map((k) => [k, r(`summary.labels.${k}`, S.labels[k])])),
    paidTotal: r("summary.paidTotal", S.paidTotal),
    notLabel: r("summary.notLabels", S.notLabels),
    originalPrice: r("summary.originalPrice", S.originalPrice),
    discountedPrice: r("summary.discountedPrice", S.discountedPrice),
    discountTotal: r("summary.discountTotal", S.discountTotal),
    freeShipping: r("summary.freeShipping", S.freeShipping),
    summaryHeadings: r("summary.summaryHeadings", S.summaryHeadings),
    recommendations: r("sections.recommendations", raw.sections.recommendations),
    otherOrders: r("sections.otherOrders", raw.sections.otherOrders),
    installments: r("sections.installments", raw.sections.installments),
    offers: r("sections.offers", raw.sections.offers),
    meta: r("lines.meta", L.meta),
    notName: r("lines.notName", L.notName),
    orderInfo: r("lines.orderInfo", L.orderInfo),
    groupHeadings: r("lines.groupHeadings", L.groupHeadings),
    summaryStart: r("lines.summaryStart", L.summaryStart),
    bundleToggle: r("lines.bundleToggle", L.bundleToggle),
    seller: r("lines.seller", L.seller),
    sellerLine: r("lines.sellerLine", L.sellerLine),
    taxLine: r("lines.taxLine", L.taxLine),
    quantity: (L.quantity.patterns || []).map((p) => new RegExp(p, "iu")),
    quantityLine: r("lines.quantityLine", L.quantityLine),
    shopWords: r("names.shopWords", N.shopWords),
    descriptors: r("names.descriptors", N.descriptors),
    publishers: r("names.publishers", N.publishers),
    gameKinds: new RegExp(
      String.raw`^(?:\S+(?:\s+\S+){0,2}\s+)?gra\s+(?:${N.gameKinds.words.map(escapeRe).join("|")})\s+(?=[^\s(])`,
      "iu",
    ),
    conditions: r("names.conditions", N.conditions),
    editionSuffixes: r("names.editionSuffixes", N.editionSuffixes),
    trailingShop: r("names.trailingShop", N.trailingShop),
    upgrade: r("names.upgrade", N.upgrade),
    expansion: r("names.expansion", N.expansion),
  };
}

/** @typedef {ReturnType<typeof compileRules>} Rules */

const cache = new Map();
/**
 * The rules for a page: built-in, then the shop's additions (sites.json), then yours (a user rules object with the
 * same shape, its `sites.<id>.add` for one shop). Compiled once per combination.
 * @returns {Rules}
 */
export function rulesFor(url = "", user = null) {
  const site = siteOf(url);
  // your rules for this shop: under the built-in site's id, or any of your sites whose hosts match the page
  let host = "";
  try {
    host = new URL(String(url || "")).hostname.toLowerCase();
  } catch {}
  const mine = Object.entries(user?.sites || {})
    .filter(([id, s]) => id === site?.id || (host && hostMatches(s?.hosts, host)))
    .map(([, s]) => s);
  const k = `${site?.id || ""}|${host}|${user ? JSON.stringify(user) : ""}`;
  if (!cache.has(k)) {
    let raw = mergeRules(BUILT_IN, site?.add || {});
    if (user) {
      const { sites: _sites, ...rest } = user;
      raw = mergeRules(raw, rest);
      for (const s of mine) if (s.add) raw = mergeRules(raw, s.add);
    }
    const own = /** @type {{ fixups?: { off?: string[] } } | null} */ (site);
    const off = [...(own?.fixups?.off || []), ...mine.flatMap((s) => s.fixups?.off || [])];
    const named = site || (mine.length ? { id: host } : null);
    cache.set(k, compileRules(raw, { site: named && { ...named, fixups: { off } } }));
  }
  return cache.get(k);
}

/** The built-in rules, no shop. */
export const defaultRules = () => rulesFor("");
