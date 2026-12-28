// @ts-check
// Your models' numbers on Printables and MakerWorld: what Sync reads (the sites give today's totals only, no history)
// and what the Models page's Statistics tab and the model page work out from them.
//
// model.published[site].stats = { at, downloads, likes, makes, views?, collections?, boosts?, comments? } – the
// last Sync's totals; .statsPrev – the Sync's before it (so "+N since the previous Sync" needs nothing daily).
// Pure: the pages word and draw it.
import { siteIdFromUrl } from "./published.js";

export const STAT_SITES = ["printables", "makerworld"];
/** Every count a site may give; the first three both do (makes = MakerWorld's prints). */
export const COUNTS = ["downloads", "likes", "makes", "views", "collections", "boosts", "comments"];
export const BOTH = ["downloads", "likes", "makes"];
/** Counts only one site gives. */
export const ONLY = { views: "printables", collections: "makerworld", boosts: "makerworld" };
const MONTH = 30.44 * 864e5;

/**
 * Sync's counts into the models (matched by site id): the previous counts move to statsPrev. -> the models changed.
 * @param {any[]} models @param {any[]} listings [{ site, id, stats }] @param {string} at the Sync's time (ISO)
 */
export function applyStats(models, listings, at) {
  const changed = new Set();
  for (const l of listings) {
    if (!l.stats) continue;
    const m = models.find((x) => {
      const p = x.published?.[l.site];
      return p && (p.id || siteIdFromUrl(l.site, p.url)) === String(l.id);
    });
    if (!m) continue;
    const p = m.published[l.site];
    if (p.stats && p.stats.at !== at) p.statsPrev = p.stats;
    p.stats = { at, ...l.stats };
    changed.add(m);
  }
  return [...changed];
}

/** The site's counts of a model, or null. @param {any} m @param {string} site */
export const statsOf = (m, site) =>
  m?.published?.[site]?.url && m.published[site].stats ? m.published[site].stats : null;

/** The count's change since the previous Sync, or null when there's nothing to compare with. */
export function since(m, site, key) {
  const s = statsOf(m, site);
  const p = m?.published?.[site]?.statsPrev;
  return s && p && typeof s[key] === "number" && typeof p[key] === "number" ? s[key] - p[key] : null;
}

/**
 * What the Sync at `at` changed in a model's counts, per site it read: counts: { downloads: 5, … } (only the ones that
 * moved), or null for a site whose numbers were read for the first time.
 * @param {any} m @param {string} at @returns {{ site: string, counts: Record<string, number> | null }[]}
 */
export function countChanges(m, at) {
  const out = [];
  for (const site of STAT_SITES) {
    if (m?.published?.[site]?.stats?.at !== at) continue;
    if (!m.published[site].statsPrev) {
      out.push({ site, counts: null });
      continue;
    }
    const counts = Object.fromEntries(COUNTS.map((k) => [k, since(m, site, k)]).filter(([, d]) => d));
    if (Object.keys(counts).length) out.push({ site, counts });
  }
  return out;
}

/** Months a model has been on a site (at least 1, so a new model's "per month" isn't huge). */
export function monthsUp(m, site, now = Date.now()) {
  const d = Date.parse(m?.published?.[site]?.date || "") || now;
  return Math.max(1, (now - d) / MONTH);
}

/** The year a model went up on a site ("" when it hasn't). */
export const yearOn = (m, site) => String(m?.published?.[site]?.date || "").slice(0, 4);

/**
 * Which (model, site) pairs a view counts: the sites chosen, with numbers, published in the year chosen ("all":
 * any). -> [{ m, site, s }]
 * @param {any[]} models @param {{ sites?: string[], year?: string }} [f]
 */
export function entries(models, f = {}) {
  const sites = f.sites || STAT_SITES;
  const out = [];
  for (const m of models)
    for (const site of sites) {
      const s = statsOf(m, site);
      if (s && (!f.year || f.year === "all" || yearOn(m, site) === f.year)) out.push({ m, site, s });
    }
  return out;
}

/** The years models went up in, newest first. @param {any[]} models */
export const years = (models) =>
  [...new Set(entries(models).map((e) => yearOn(e.m, e.site)))].filter(Boolean).sort().reverse();

/**
 * One count over the entries: per site, the total, and its change since the previous Sync (null when no site has one).
 * @param {any[]} models @param {string} key @param {{ sites?: string[], year?: string }} [f]
 */
export function sum(models, key, f = {}) {
  /** @type {Record<string, number>} */
  const bySite = {};
  let total = 0;
  let change = null;
  for (const { m, site, s } of entries(models, f)) {
    if (typeof s[key] !== "number") continue;
    bySite[site] = (bySite[site] || 0) + s[key];
    total += s[key];
    const d = since(m, site, key);
    if (d !== null) change = (change || 0) + d;
  }
  return { bySite, total, change, has: Object.keys(bySite).length > 0 };
}

/** What a ranking can sort by. */
export const RANKS = ["downloads", "likes", "makes", "perMonth", "likeRate", "since"];

/** A model's value for one ranking on one site (likeRate: likes per 100 downloads, worked out over both sites). */
function value(m, site, s, rank, now) {
  if (rank === "perMonth") return (s.downloads || 0) / monthsUp(m, site, now);
  if (rank === "since") return since(m, site, "downloads") || 0;
  return s[rank] || 0;
}

/**
 * Models ranked by one figure, each with its part per site. -> [{ m, bySite, value }] (highest first)
 * @param {any[]} models @param {string} rank @param {{ sites?: string[], year?: string }} [f] @param {number} [now]
 */
export function ranking(models, rank, f = {}, now = Date.now()) {
  /** @type {Map<any, { m: any, bySite: Record<string, number>, value: number, dl: number, lk: number }>} */
  const rows = new Map();
  for (const { m, site, s } of entries(models, f)) {
    const r = rows.get(m) || rows.set(m, { m, bySite: {}, value: 0, dl: 0, lk: 0 }).get(m);
    if (!r) continue;
    r.dl += s.downloads || 0;
    r.lk += s.likes || 0;
    if (rank === "likeRate") continue;
    const v = value(m, site, s, rank, now);
    r.bySite[site] = v;
    r.value += v;
  }
  if (rank === "likeRate") for (const r of rows.values()) r.value = r.dl ? (r.lk / r.dl) * 100 : 0;
  return [...rows.values()].sort((a, b) => b.value - a.value || String(a.m.title).localeCompare(String(b.m.title)));
}

/**
 * Models on both sites: each one's downloads per site and Printables' share; and the share over all of them.
 * @param {any[]} models @param {{ year?: string }} [f]
 */
export function versus(models, f = {}) {
  const rows = [];
  let p = 0;
  let w = 0;
  for (const m of models) {
    const a = statsOf(m, "printables");
    const b = statsOf(m, "makerworld");
    if (!a || !b) continue;
    if (f.year && f.year !== "all" && yearOn(m, "printables") !== f.year && yearOn(m, "makerworld") !== f.year)
      continue;
    const pd = a.downloads || 0;
    const wd = b.downloads || 0;
    if (!pd && !wd) continue;
    rows.push({ m, printables: pd, makerworld: wd, share: pd / (pd + wd) });
    p += pd;
    w += wd;
  }
  rows.sort((x, y) => x.share - y.share);
  return { rows, printables: p, makerworld: w, share: p + w ? p / (p + w) : 0 };
}

/**
 * Downloads grouped (by game, by the year published…): each group's models and downloads per site, biggest first
 * (or by `order`). @param {any[]} models @param {(m: any, site: string) => string} keyOf
 * @param {{ sites?: string[], year?: string }} [f] @param {"value" | "key"} [order]
 */
export function groups(models, keyOf, f = {}, order = "value") {
  /** @type {Map<string, { key: string, models: Set<any>, bySite: Record<string, number>, value: number }>} */
  const out = new Map();
  for (const { m, site, s } of entries(models, f)) {
    const key = keyOf(m, site);
    const g = out.get(key) || out.set(key, { key, models: new Set(), bySite: {}, value: 0 }).get(key);
    if (!g) continue;
    g.models.add(m);
    g.bySite[site] = (g.bySite[site] || 0) + (s.downloads || 0);
    g.value += s.downloads || 0;
  }
  const list = [...out.values()];
  return order === "key" ? list.sort((a, b) => b.key.localeCompare(a.key)) : list.sort((a, b) => b.value - a.value);
}

/**
 * Each site per model, so the number of models on a site doesn't skew it.
 * @param {any[]} models @param {{ year?: string }} [f] @param {number} [now]
 */
export function perSite(models, f = {}, now = Date.now()) {
  /** @type {Record<string, { models: number, perModel: number, perModelMonth: number, likeRate: number, makeRate: number }>} */
  const out = {};
  for (const site of STAT_SITES) {
    const list = entries(models, { ...f, sites: [site] });
    const dl = list.reduce((a, e) => a + (e.s.downloads || 0), 0);
    const lk = list.reduce((a, e) => a + (e.s.likes || 0), 0);
    const mk = list.reduce((a, e) => a + (e.s.makes || 0), 0);
    const pm = list.reduce((a, e) => a + (e.s.downloads || 0) / monthsUp(e.m, site, now), 0);
    const n = list.length;
    out[site] = {
      models: n,
      perModel: n ? dl / n : 0,
      perModelMonth: n ? pm / n : 0,
      likeRate: dl ? (lk / dl) * 100 : 0,
      makeRate: dl ? (mk / dl) * 100 : 0,
    };
  }
  return out;
}

/**
 * Where one model stands among yours (both sites): its rank by downloads and by downloads per month, its share of
 * all your downloads and how it compares with your average model. null before it has numbers.
 * @param {any} m @param {any[]} models @param {number} [now]
 */
export function standing(m, models, now = Date.now()) {
  const byDl = ranking(models, "downloads", {}, now);
  const byPm = ranking(models, "perMonth", {}, now);
  const i = byDl.findIndex((r) => r.m === m || r.m.id === m.id);
  if (i < 0) return null;
  const all = byDl.reduce((a, r) => a + r.value, 0);
  const mine = byDl[i].value;
  return {
    rank: i + 1,
    rankPerMonth: byPm.findIndex((r) => r.m === m || r.m.id === m.id) + 1,
    of: byDl.length,
    share: all ? mine / all : 0,
    vsAverage: all ? mine / (all / byDl.length) : 0,
  };
}
