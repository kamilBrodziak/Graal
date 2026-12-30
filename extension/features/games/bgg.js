// @ts-check
// BoardGameGeek data: the user's collection (from the XML API with a token, or a CSV export) merged
// into one local database keyed by BGG id, so fetching or importing again never duplicates a game.
//
// bgg.json in the config folder:
//   { items: { "<id>": Item }, extras: { "<id>": Extra }, plays: Plays (plays.js), lastApi, lastFull, lastCsv,
//     collectionVersion }
// Extra (your own entries, not on BGG): { id, baseId, name, kind: "expansion" | "upgrade", paid, qty, sold, kept } (how
//   many you got and what sales took: pieces.js; an item has `sold` too)
// Item:
//   { id, name, type: "game" | "expansion", year (your edition's, from the collection; the first release's when
//     only details know it), yearFirst (the first release's, from /thing details; null when BGG has none),
//     image, thumbnail, designers[], publishers[], categories[] (BGG's: "Card Game", "Economic"…), mechanics[],
//     minPlayers, maxPlayers, minPlayTime, maxPlayTime (minutes), minAge (from /thing details; null when BGG has none),
//     polls: { best[], recommended[] (player counts), age, language (1–5), votes } (the community's, /thing),
//     languages[] (BGG has an edition in), versions[] (editions in your languages: { id, name, year, langs,
//     publishers, box: { w, l, d (mm), kg } }; boxOf: the box size),
//     status: { own, prevowned, preordered, wishlist, wanttobuy, want, wanttoplay, fortrade } (any of its copies'),
//     copies: [Copy] (its entries in your BGG collection: the same game can be there more than once),
//     rating (yours, 1–10; the highest of its copies'), ratings: { average, bayes, usersRated, rank, ranks[],
//     owned, trading, wanting, wishing, weight, weightVotes, comments } (BGG's community numbers),
//     names: { pl: "Zaginiona wyspa Arnak" } (your edition's name per language; `name` is BGG's English one),
//     paid: { price, currency, date, variant? } (what you paid, from the CSV export or typed on the Games page;
//     variant: which version you have, e.g. "Gamefound Edition"),
//     inCollection, numplays, lastPlayed, baseIds[] (expansion -> base games), baseNames{id: name},
//     expansionLinks[{id, name}] (base game -> all its expansions on BGG, owned or not),
//     detailsAt (when thing details were last read), detailsVersion, sources[] ("api" | "csv") }
// Copy: { collid, status, modified, edition: { id, name, year, langs[], publishers[], box } | null, paid, value
//   (BGG's "current value"), from (acquired from), quantity, location, rating, comment, privateComment, condition,
//   wishlistComment, wishlistPriority }
//
// Pure functions only (no fetch / DOM); the API client is bgg-api.js, BGG's XML is read in bgg-xml.js.
import { norm, searchByName } from "../../core/search.js";
import { lookup } from "./lookup.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { STATUSES, STATUS_KEYS, localNames, num, flag } from "./bgg-xml.js";

export {
  STATUSES,
  langCodes,
  decodeEntities,
  xmlError,
  parseCollectionXml,
  parseThingXml,
  parsePlaysXml,
  blurbOf,
} from "./bgg-xml.js";
export { XML_API, fetchCollection, fetchDetails, fetchPlays } from "./bgg-api.js";

const labels = await moduleLabels(import.meta.url);

export function emptyDb() {
  return { items: {}, extras: {}, lastApi: null, lastCsv: null };
}

/** The statuses a sync / import keeps: owned, preordered and previously owned games. */
export const KEEP = ["own", "preordered", "prevowned"];
export const kept = (it) => KEEP.some((k) => it.status?.[k]);

/** A name of the item in a language (falls back to the English name). */
export const nameIn = (it, lang) => (lang && it?.names?.[lang]) || it?.name || "";

/* ---------- CSV export ---------- */

/** A CSV's rows; `sep`: what's between its cells. @param {string} text @param {string} [sep] @returns {string[][]} */
export function parseCsv(text, sep = ",") {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  const s = String(text).replace(/^\ufeff/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** BGG's words for how much a game depends on its language -> the poll's level (1 none … 5), as the API gives it. */
const LANGUAGE_LEVELS = [/^no necessary/i, /^some necessary/i, /^moderate/i, /^extensive/i, /^unplayable/i];

/**
 * What the CSV export knows of a game itself, in the fields /thing details have (mergeDetails); without an API token
 * it's all there is: player counts, time, the polls, your edition's publishers. BGG writes 0 for what it doesn't know.
 * @param {(k: string) => string} get a column's value @param {string[]} publishers
 */
function csvFacts(get, publishers) {
  const n = (/** @type {string} */ k) => num(get(k)) || null;
  const counts = (/** @type {string} */ k) =>
    get(k)
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const best = counts("bggbestplayers");
  const recommended = counts("bggrecplayers");
  const age = parseInt(get("bggrecagerange"), 10) || null;
  const language = LANGUAGE_LEVELS.findIndex((re) => re.test(get("bgglanguagedependence"))) + 1 || null;
  return {
    minPlayers: n("minplayers"),
    maxPlayers: n("maxplayers"),
    minPlayTime: n("minplaytime") ?? n("playingtime"),
    maxPlayTime: n("maxplaytime") ?? n("playingtime"),
    polls: best.length || recommended.length || age || language ? { best, recommended, age, language } : null,
    publishers,
  };
}

/**
 * BGG collection CSV export -> one row per entry, like parseCollectionXml. Columns are looked up by header name
 * (objectname, objectid, collid, own, prevowned, …, yearpublished, itemtype / subtype, rating, pricepaid, version_…).
 * Throws when it doesn't look like a BGG export.
 */
export function parseCollectionCsv(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) throw new Error(labels.emptyFile);
  const col = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
  if (col.objectid === undefined || col.objectname === undefined) throw new Error(labels.notExport);
  const get = (r, k) => (col[k] === undefined ? "" : (r[col[k]] ?? "").trim());
  const typeCol = ["itemtype", "subtype", "objecttype"].find((k) => col[k] !== undefined);
  const list = (v) =>
    v
      .split(/[;,]/)
      .map((x) => x.trim())
      .filter(Boolean);
  return rows
    .filter((r) => get(r, "objectid"))
    .map((r) => {
      const t = typeCol ? get(r, typeCol).toLowerCase() : "";
      const shown = get(r, "objectname");
      const original = get(r, "originalname");
      const price = num(get(r, "pricepaid"));
      const value = num(get(r, "currvalue"));
      const edition = get(r, "version_nickname") || get(r, "version_languages") || get(r, "version_publishers");
      return {
        id: get(r, "objectid"),
        collid: get(r, "collid"),
        name: original || shown,
        names: localNames(shown, original, get(r, "version_languages")),
        paid: price !== null ? { price, currency: get(r, "pp_currency"), date: get(r, "acquisitiondate") } : undefined,
        type: /expansion/.test(t) ? "expansion" : t ? "game" : null, // null: unknown, guessed from names later
        year: num(get(r, "yearpublished")) || null,
        numplays: num(get(r, "numplays")),
        status: Object.fromEntries(STATUS_KEYS.map((k) => [k, flag(get(r, k))])),
        wishlistPriority: flag(get(r, "wishlist")) ? num(get(r, "wishlistpriority")) : null,
        edition: edition
          ? {
              id: "",
              name: get(r, "version_nickname"),
              year: num(get(r, "version_yearpublished")) || null,
              langs: list(get(r, "version_languages")),
              publishers: list(get(r, "version_publishers")),
              box: null,
            }
          : null,
        rating: num(get(r, "rating")) || null,
        ratings:
          col.average !== undefined
            ? {
                average: num(get(r, "average")) || null,
                bayes: num(get(r, "baverage")) || null,
                rank: num(get(r, "rank")) || null,
                ...(col.avgweight !== undefined ? { weight: num(get(r, "avgweight")) || null } : {}),
                ...(col.numowned !== undefined ? { owned: num(get(r, "numowned")) } : {}),
              }
            : undefined,
        from: get(r, "acquiredfrom"),
        quantity: num(get(r, "quantity")),
        value: value ? { price: value, currency: get(r, "cv_currency") } : null,
        location: get(r, "invlocation"),
        comment: get(r, "comment"),
        privateComment: get(r, "privatecomment"),
        condition: get(r, "conditiontext"),
        wishlistComment: get(r, "wishlistcomment"),
        facts: csvFacts((k) => get(r, k), list(get(r, "version_publishers"))),
      };
    });
}

/* ---------- merging (dedupe by BGG id) ---------- */

/** bgg.json's collection from before copies (collid) were kept: the next API sync reads all of it. */
export const COLLECTION_VERSION = 2;
/** Details from before a field was kept (statistics, polls, editions…) are read again. */
export const DETAILS_VERSION = 2;

const setIf = (obj, k, v) => {
  if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
  obj[k] = v;
};

const COPY_FIELDS = [
  "collid",
  "modified",
  "edition",
  "paid",
  "value",
  "from",
  "quantity",
  "location",
  "rating",
  "comment",
  "privateComment",
  "condition",
  "wishlistComment",
  "wishlistPriority",
];

/** A collection entry as a copy: its statuses that are on, and what it has (empty fields left out). */
function copyOf(x) {
  /** @type {Record<string, any>} */
  const c = { status: Object.fromEntries(STATUS_KEYS.filter((k) => x.status?.[k]).map((k) => [k, true])) };
  for (const k of COPY_FIELDS) setIf(c, k, x[k]);
  return c;
}

/**
 * Merge a collection listing into the db: one entry per game (same id = same entry, so repeated fetches / imports
 * update in place), each of its rows a copy (`copies`, by collid). A full listing (partial false): entries missing
 * from it stay (models may point at them) but leave the collection. A partial one (BGG's "modified since"): only the
 * copies in it change. opts.at: when the listing was asked for (the next partial sync asks from then).
 * Returns { added, updated, removed }.
 * @param {any} db @param {any[]} incoming @param {"api" | "csv"} source
 * @param {{ partial?: boolean, at?: string }} [opts]
 */
export function mergeCollection(db, incoming, source, opts = {}) {
  const { partial = false, at = new Date().toISOString() } = opts;
  /** @type {Map<string, any[]>} */
  const groups = new Map();
  for (const x of incoming) if (x.id) (groups.get(x.id) || groups.set(x.id, []).get(x.id)).push(x);
  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const [id, rows] of groups) {
    const it = db.items[id];
    if (it) updated++;
    else added++;
    const t = it || (db.items[id] = { id, sources: [] });
    // the copy you have (owned / preordered) names the game: its edition's names and year
    const main = rows.find((r) => r.status?.own || r.status?.preordered) || rows[0];
    setIf(t, "name", main.name);
    for (const r of rows) if (r.names) t.names = { ...(t.names || {}), ...r.names };
    // never overwrite a price typed in the app; a variant typed there stays
    const paid = rows.find((r) => r.paid)?.paid;
    if (paid && !t.paid?.price && t.paid?.price !== 0)
      t.paid = { ...paid, ...(t.paid?.variant ? { variant: t.paid.variant } : {}) };
    if (main.type && !(t.detailsAt && t.type)) t.type = main.type; // thing details know the type for sure
    setIf(t, "year", main.year);
    setIf(t, "image", main.image);
    setIf(t, "thumbnail", main.thumbnail);
    const plays = rows.map((r) => r.numplays).filter((n) => n !== undefined && n !== null);
    if (plays.length) t.numplays = Math.max(...plays);
    const fresh = rows.filter((r) => r.collid).map(copyOf);
    if (fresh.length) {
      const old = new Map((t.copies || []).map((c) => [c.collid, c]));
      // a CSV export has no box sizes: the ones the API read stay
      if (source === "csv")
        for (const c of fresh)
          if (c.edition && !c.edition.box && old.get(c.collid)?.edition?.box)
            c.edition.box = old.get(c.collid).edition.box;
      t.copies = partial
        ? [...(t.copies || []).filter((c) => !fresh.some((f) => f.collid === c.collid)), ...fresh]
        : fresh;
    }
    const statuses = fresh.length ? t.copies.map((c) => c.status) : rows.map((r) => r.status);
    t.status = Object.fromEntries(STATUS_KEYS.map((k) => [k, statuses.some((s) => !!s?.[k])]));
    const ratings = (fresh.length ? t.copies : rows).map((c) => c.rating).filter((n) => n);
    t.rating = ratings.length ? Math.max(...ratings) : null;
    // the CSV's own facts, until the API's details (which know more) are read
    if (main.facts && !t.detailsAt) for (const [k, v] of Object.entries(main.facts)) setIf(t, k, v);
    if (main.ratings) t.ratings = { ...(t.ratings || {}), ...main.ratings };
    t.inCollection = true;
    if (!t.sources.includes(source)) t.sources.push(source);
  }
  if (!partial)
    for (const it of Object.values(db.items)) {
      if (it.inCollection && !groups.has(it.id)) {
        it.inCollection = false;
        it.status = {};
        it.copies = [];
        removed++;
      }
    }
  if (source === "api") {
    db.lastApi = at;
    if (!partial) {
      db.lastFull = at;
      db.collectionVersion = COLLECTION_VERSION;
    }
  } else db.lastCsv = at;
  return { added, updated, removed };
}

/**
 * Add /thing details (designers, publishers, expansion links, statistics, polls, editions…) to existing entries.
 * opts.langs: BGG's language names whose editions are kept (with your copies' editions); every edition without it.
 * @param {any} db @param {any[]} details @param {{ langs?: string[] }} [opts]
 */
export function mergeDetails(db, details, opts = {}) {
  const keep = opts.langs ? new Set(opts.langs.map((l) => l.toLowerCase())) : null;
  for (const d of details) {
    const t = db.items[d.id] || (db.items[d.id] = { id: d.id, sources: [], status: {}, inCollection: false });
    t.type = d.type;
    setIf(t, "name", d.name);
    // `year` stays your edition's (the collection's); details know the first release's
    t.yearFirst = d.year || null;
    if (!t.year) setIf(t, "year", d.year);
    setIf(t, "image", d.image);
    setIf(t, "thumbnail", d.thumbnail);
    t.designers = d.designers;
    t.publishers = d.publishers;
    t.categories = d.categories || [];
    t.mechanics = d.mechanics || [];
    t.blurb = d.blurb || "";
    for (const k of ["minPlayers", "maxPlayers", "minPlayTime", "maxPlayTime", "minAge"]) t[k] = d[k] ?? null;
    if (d.polls) t.polls = d.polls;
    if (d.ratings) t.ratings = { ...(t.ratings || {}), ...d.ratings };
    if (d.languages) t.languages = d.languages;
    if (d.versions) {
      const yours = new Set((t.copies || []).map((c) => c.edition?.id).filter(Boolean));
      t.versions = d.versions.filter(
        (v) => !keep || yours.has(v.id) || v.langs.some((l) => keep.has(String(l).toLowerCase())),
      );
    }
    if (d.type === "expansion") {
      t.baseIds = d.baseLinks.map((l) => l.id);
      t.baseNames = Object.fromEntries(d.baseLinks.map((l) => [l.id, l.name]));
    } else t.expansionLinks = d.expansionLinks;
    t.detailsAt = new Date().toISOString();
    t.detailsVersion = DETAILS_VERSION;
  }
}

/** Ids of collection entries without details yet, from before a field was kept, or older than maxAgeDays. */
export function needsDetails(db, maxAgeDays = 180) {
  const old = Date.now() - maxAgeDays * 864e5;
  return Object.values(db.items)
    .filter(
      (it) =>
        it.inCollection &&
        (!it.detailsAt || (it.detailsVersion || 1) < DETAILS_VERSION || Date.parse(it.detailsAt) < old),
    )
    .map((it) => it.id);
}

/**
 * The game's box: your copy's edition's (an owned one first), else BGG's editions in your languages (the size most of
 * them have). -> { w, l, d, kg, edition, yours } or null.
 */
export function boxOf(it) {
  const copies = [...(it?.copies || [])].sort((a, b) => Number(!!b.status?.own) - Number(!!a.status?.own));
  const mine = copies.find((c) => c.edition?.box);
  if (mine) return { ...mine.edition.box, edition: mine.edition.name || "", yours: true };
  const sized = (it?.versions || []).filter((v) => v.box);
  if (!sized.length) return null;
  const key = (b) => `${b.w}x${b.l}x${b.d}`;
  const count = new Map();
  for (const v of sized) count.set(key(v.box), (count.get(key(v.box)) || 0) + 1);
  const top = sized.reduce((a, v) => (count.get(key(v.box)) > count.get(key(a.box)) ? v : a));
  return { ...top.box, edition: top.name || "", yours: false };
}

/** "1–3, 5" from player counts ("1", "2", "3", "5", "6+": a poll's). @param {string[]} counts */
export function countsText(counts) {
  /** @type {{ from?: number, to?: number, text?: string }[]} */
  const out = [];
  for (const c of counts || []) {
    const n = Number(c);
    const last = out[out.length - 1];
    if (Number.isInteger(n) && last && last.to === n - 1) last.to = n;
    else out.push(Number.isInteger(n) ? { from: n, to: n } : { text: c });
  }
  return out.map((r) => r.text || (r.from === r.to ? String(r.from) : `${r.from}–${r.to}`)).join(", ");
}

/** "296 × 296 × 72 mm" (a box from boxOf), or "". */
export const boxText = (box) => (box ? `${box.w} × ${box.l} × ${box.d} mm` : "");

/** "2024" or "2024, original 2016" (your edition's year, and the first release's when it differs). */
export function yearText(it) {
  const y = it?.year || it?.yearFirst;
  if (!y) return "";
  return it.yearFirst && it.yearFirst !== y ? `${y}, original ${it.yearFirst}` : String(y);
}

/* ---------- names, linking, search ---------- */

export { norm };

/** "Puerto Rico: Expansion I – New Buildings" -> "Expansion I – New Buildings" when the base is "Puerto Rico". */
export function shortExpansionName(name, baseName) {
  const n = String(name || "");
  if (!baseName) return n;
  const strip = (prefix) => {
    const m = n.match(
      new RegExp(`^\\s*${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?::|–|—|-|\\+)\\s*(.+)$`, "i"),
    );
    return m ? m[1].trim() : null;
  };
  // "Endless Winter: Rivers & Rafts" under "Endless Winter: Paleoamericans" -> "Rivers & Rafts"
  const series = seriesOf(baseName);
  return strip(baseName) ?? (series ? strip(series) : null) ?? n;
}

/** "Endless Winter: Paleoamericans" -> "Endless Winter" (a base game whose own name has a subtitle), else "". */
export function seriesOf(name) {
  return (String(name || "").match(/^(.{3,}?)\s*(?::|–|—)\s*\S/) || [])[1] || "";
}

/**
 * Base game an expansion name starts with ("Base: …", "Base – …"): the longest matching base. Else, when a
 * base's own name has a subtitle ("Endless Winter: Paleoamericans" for "Endless Winter: Rivers & Rafts"),
 * the one base of that series – only when exactly one fits, never a guess. Or null.
 */
export function baseByName(expName, bases) {
  let best = null;
  for (const b of bases) {
    if (!b.name || exactPrefix(expName, b.name) === null) continue;
    if (!best || b.name.length > best.name.length) best = b;
  }
  if (best) return best;
  // the same without punctuation ("The Hunters A. D. 1492: …" under "The Hunters: A.D. 1492", "Tabletop Inc: …"
  // under "Tabletop, Inc."): the longest game name the expansion's name starts with, only when just one is that long
  const e = norm(expName);
  const loose = bases
    .filter((b) => b.name && e.startsWith(`${norm(b.name)} `))
    .sort((a, b) => norm(b.name).length - norm(a.name).length);
  if (loose.length && (loose.length === 1 || norm(loose[0].name).length > norm(loose[1].name).length)) return loose[0];
  const series = bases.filter((b) => {
    const s = seriesOf(b.name);
    return s && exactPrefix(expName, s) !== null;
  });
  return series.length === 1 ? series[0] : null;
}

/** The rest of `name` after "<prefix>:" / "<prefix> –" …, or null. */
function exactPrefix(name, prefix) {
  const m = String(name || "").match(
    new RegExp(`^\\s*${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?::|–|—|-|\\+)\\s*(.+)$`, "i"),
  );
  return m ? m[1] : null;
}

/**
 * Fill in what thing details would give, from names only (CSV imports): unknown types and expansion ->
 * base links. Entries with details are left alone.
 */
export function linkByName(db) {
  const all = Object.values(db.items);
  // unknown types (CSV without a type column): an expansion when its name starts with another entry's name
  const unknown = all.filter((it) => !it.type);
  const guesses = unknown.map((it) =>
    baseByName(
      it.name,
      all.filter((x) => x !== it && x.type !== "expansion"),
    )
      ? "expansion"
      : "game",
  );
  unknown.forEach((it, i) => (it.type = guesses[i]));
  const bases = all.filter((it) => it.type === "game");
  for (const it of all) {
    if (it.detailsAt) continue;
    if (it.type === "expansion" && !(it.baseIds || []).length) {
      const b = baseByName(
        it.name,
        bases.filter((x) => x !== it),
      );
      if (b) {
        it.baseIds = [b.id];
        it.baseNames = { [b.id]: b.name };
      }
    }
  }
}

export function statusList(it) {
  return STATUSES.filter(([k]) => it.status?.[k]).map(([k, cls]) => ({ key: k, label: labels[k], cls }));
}

/** Main status for badges and sorting: { key, label, cls, rank } (lower rank = closer to owning it). */
export function mainStatus(it) {
  const i = STATUSES.findIndex(([k]) => it.status?.[k]);
  if (i >= 0) return { key: STATUSES[i][0], label: labels[STATUSES[i][0]], cls: STATUSES[i][1], rank: i };
  return it.inCollection
    ? { key: "collection", label: labels.collection, cls: "muted", rank: 50 }
    : { key: "none", label: labels.none, cls: "muted", rank: 99 };
}

export const isOwned = (it) => !!(it.status?.own || it.status?.preordered);

/** The game(s) an expansion belongs to: the one you linked it to (Games page, `myBaseId`), else BGG's / the name match. */
export const basesOf = (it) => (it?.myBaseId ? [it.myBaseId] : it?.baseIds || []);

/** Expansions of a base game: collection entries linked to it, plus BGG's full list (not owned) when known. */
export function expansionsOf(db, baseId) {
  const out = new Map();
  const ix = lookup(db);
  if (ix) for (const it of ix.expansionsByBase.get(baseId) || []) out.set(it.id, it);
  else
    for (const it of Object.values(db.items))
      if (it.type === "expansion" && basesOf(it).includes(baseId)) out.set(it.id, it);
  for (const l of db.items[baseId]?.expansionLinks || []) {
    const known = db.items[l.id];
    if (out.has(l.id) || (known?.myBaseId && known.myBaseId !== baseId)) continue; // you linked it elsewhere
    out.set(
      l.id,
      known || { id: l.id, name: l.name, type: "expansion", status: {}, inCollection: false, baseIds: [baseId] },
    );
  }
  return [...out.values()];
}

/** The db entry for a model's game: by BGG id, else by exact (normalised) name in any language. */
export function findGame(db, { bggId, name }) {
  if (bggId && db.items[bggId]) return db.items[bggId];
  const n = norm(name);
  if (!n) return null;
  const games = Object.values(db.items).filter((it) => it.type === "game");
  return (
    games.find((it) => norm(it.name) === n) ||
    games.find((it) => Object.values(it.names || {}).some((x) => norm(x) === n)) ||
    null
  );
}

/** Your own expansions / upgrades of a base game (Games page); baseId null = universal upgrades (any game). */
export const extrasOf = (db, baseId, kind = null) =>
  Object.values(db.extras || {}).filter(
    (x) => (baseId === null ? !x.baseId : x.baseId === baseId) && (!kind || x.kind === kind),
  );

/**
 * Search entries by name: every typed word must appear ("rico" and "puerto" both find Puerto Rico).
 * Sorted: name starts with the query, then a word starts with it, then owned first, then name.
 */
export function search(items, query, { ownedOnly = false, limit = 12 } = {}) {
  return searchByName(items, query, {
    limit,
    filter: (it) => !ownedOnly || isOwned(it),
    rank: (it) => mainStatus(it).rank,
  });
}
