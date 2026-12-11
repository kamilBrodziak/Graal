// @ts-check
// BoardGameGeek data: the user's collection (from the XML API with a token, or a CSV export) merged
// into one local database keyed by BGG id, so fetching or importing again never duplicates a game.
//
// bgg.json in the config folder:
//   { items: { "<id>": Item }, extras: { "<id>": Extra }, lastApi, lastCsv }
// Extra (your own entries, not on BGG): { id, baseId, name, kind: "expansion" | "upgrade", paid }
// Item:
//   { id, name, type: "game" | "expansion", year (your edition's, from the collection; the first release's when
//     only details know it), yearFirst (the first release's, from /thing details; null when BGG has none),
//     image, thumbnail, designers[], publishers[], categories[] (BGG's: "Card Game", "Economic"…),
//     minPlayers, maxPlayers, minPlayTime, maxPlayTime (minutes), minAge (from /thing details; null when BGG has none),
//     status: { own, prevowned, preordered, wishlist, wanttobuy, want, wanttoplay, fortrade },
//     names: { pl: "Zaginiona wyspa Arnak" } (your edition's name per language; `name` is BGG's English one),
//     paid: { price, currency, date, variant? } (what you paid, from the CSV export or typed on the Games page;
//     variant: which version you have, e.g. "Gamefound Edition"),
//     inCollection, numplays, baseIds[] (expansion -> base games), baseNames{id: name},
//     expansionLinks[{id, name}] (base game -> all its expansions on BGG, owned or not),
//     detailsAt (when thing details were last read), sources[] ("api" | "csv") }
//
// Pure functions only (no fetch / DOM), except fetchCollection / fetchDetails which take a fetch function.
import { norm, searchByName } from "../../core/search.js";
import { fetchTimeout } from "../../core/net.js";
import { lookup } from "./lookup.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";

const labels = await moduleLabels(import.meta.url);

export const XML_API = "https://boardgamegeek.com/xmlapi2";

/** Status flags in display order: [key, label, colour class]. */
export const STATUSES = [
  ["own", "ok"],
  ["preordered", "accent"],
  ["prevowned", "muted"],
  ["fortrade", "warn"],
  ["wishlist", "info"],
  ["wanttobuy", "info"],
  ["want", "info"],
  ["wanttoplay", "info"],
];
const STATUS_KEYS = STATUSES.map((s) => s[0]);

export function emptyDb() {
  return { items: {}, extras: {}, lastApi: null, lastCsv: null };
}

/** The statuses a sync / import keeps: owned, preordered and previously owned games. */
export const KEEP = ["own", "preordered", "prevowned"];
export const kept = (it) => KEEP.some((k) => it.status?.[k]);

/** BGG's language names -> our language codes (an edition in one of these gets its name stored as names[code]). */
const LANG_CODES = {
  polish: "pl",
  english: "en",
  german: "de",
  french: "fr",
  spanish: "es",
  italian: "it",
  czech: "cs",
  dutch: "nl",
  portuguese: "pt",
  japanese: "ja",
  chinese: "zh",
  korean: "ko",
  russian: "ru",
  hungarian: "hu",
  ukrainian: "uk",
};
export function langCodes(languages) {
  return String(languages || "")
    .split(/[;,]/)
    .map((x) => LANG_CODES[x.trim().toLowerCase()])
    .filter(Boolean);
}

/** { pl: "Zaginiona wyspa Arnak" } when your edition's name differs from BGG's English name and its language is known. */
function localNames(name, original, languages) {
  if (!original || !name || name === original) return undefined;
  const codes = langCodes(languages).filter((c) => c !== "en");
  return codes.length ? Object.fromEntries(codes.map((c) => [c, name])) : undefined;
}

/** A name of the item in a language (falls back to the English name). */
export const nameIn = (it, lang) => (lang && it?.names?.[lang]) || it?.name || "";

/* ---------- XML (tiny parser for BGG's flat structure; works without DOMParser so tests run in Node) ---------- */

export function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = decodeEntities(m[2]);
  return out;
}

/** [{ attrs, body }] for each <item ...>...</item> (or self-closing <item/>). */
function xmlItems(xml) {
  const out = [];
  const re = /<item\b([^>]*?)(\/>|>([\s\S]*?)<\/item>)/g;
  for (const m of String(xml).matchAll(re)) out.push({ attrs: attrs(m[1]), body: m[3] || "" });
  return out;
}

const childText = (body, tag) => {
  const m = body.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decodeEntities(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : "";
};
const childAttrs = (body, tag) => [...body.matchAll(new RegExp(`<${tag}\\b([^>]*?)/?>`, "g"))].map((m) => attrs(m[1]));

/** BGG error/queue messages in an XML body, or "". */
export function xmlError(xml) {
  const s = String(xml);
  const m =
    s.match(/<error\b[^>]*>\s*<message>([\s\S]*?)<\/message>/) ||
    s.match(/<errors?>[\s\S]*?<message>([\s\S]*?)<\/message>/) ||
    s.match(/^\s*(?:<\?xml[^>]*>\s*)?<message>([\s\S]*?)<\/message>/);
  return m ? decodeEntities(m[1]).trim() : "";
}

const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
const flag = (v) => v === "1" || v === 1 || v === true || v === "true";

/** /collection response -> items. `type` overrides the subtype (BGG reports expansions as "boardgame" unless filtered). */
export function parseCollectionXml(xml, type = null) {
  // version=1 nests an <item> (your edition) inside <version>: keep only its languages, so items stay flat
  const flat = String(xml).replace(/<version>([\s\S]*?)<\/version>/g, (m, inner) => {
    const langs = childAttrs(inner, "link")
      .filter((l) => l.type === "language")
      .map((l) => l.value)
      .join(";");
    return `<versionlangs value="${langs.replace(/"/g, "")}"/>`;
  });
  return xmlItems(flat).map(({ attrs: a, body }) => {
    const st = childAttrs(body, "status")[0] || {};
    const shown = childText(body, "name");
    const original = childText(body, "originalname");
    const langs = (childAttrs(body, "versionlangs")[0] || {}).value || "";
    const pi = childAttrs(body, "privateinfo")[0] || {};
    return {
      id: String(a.objectid),
      name: original || shown,
      names: localNames(shown, original, langs),
      paid: pi.pricepaid
        ? { price: num(pi.pricepaid), currency: pi.pp_currency || "", date: pi.acquisitiondate || "" }
        : undefined,
      type: type || (a.subtype === "boardgameexpansion" ? "expansion" : "game"),
      year: num(childText(body, "yearpublished")),
      image: childText(body, "image"),
      thumbnail: childText(body, "thumbnail"),
      numplays: num(childText(body, "numplays")),
      status: Object.fromEntries(STATUS_KEYS.map((k) => [k, flag(st[k])])),
    };
  });
}

/**
 * A game's blurb from BGG's description: its first paragraph (BGG encodes the text twice: "&amp;#10;"), up to
 * `max` characters – cut at the last sentence that fits, else at a word with "…".
 * @param {string} description @param {number} [max]
 */
export function blurbOf(description, max = 320) {
  const text = decodeEntities(description || "");
  const para =
    text
      .split(/\n\s*\n|\n/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .find((p) => p.length > 1) || "";
  if (para.length <= max) return para;
  const cut = para.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (end > max / 3) return cut.slice(0, end + 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

/** /thing response -> details per item. */
export function parseThingXml(xml) {
  return xmlItems(xml).map(({ attrs: a, body }) => {
    const names = childAttrs(body, "name");
    const links = childAttrs(body, "link");
    const of = (t) => links.filter((l) => l.type === t);
    const exp = of("boardgameexpansion");
    // a number BGG gives as <minplayers value="1"/>; 0 (not known) is null
    const val = (tag) => num((childAttrs(body, tag)[0] || {}).value) || null;
    return {
      id: String(a.id),
      type: a.type === "boardgameexpansion" ? "expansion" : "game",
      name: (names.find((n) => n.type === "primary") || names[0] || {}).value || "",
      year: num((childAttrs(body, "yearpublished")[0] || {}).value),
      image: childText(body, "image"),
      thumbnail: childText(body, "thumbnail"),
      blurb: blurbOf(childText(body, "description")),
      designers: of("boardgamedesigner")
        .map((l) => l.value)
        .filter((v) => v !== "(Uncredited)"),
      publishers: of("boardgamepublisher").map((l) => l.value),
      categories: of("boardgamecategory").map((l) => l.value),
      minPlayers: val("minplayers"),
      maxPlayers: val("maxplayers"),
      minPlayTime: val("minplaytime") ?? val("playingtime"),
      maxPlayTime: val("maxplaytime") ?? val("playingtime"),
      minAge: val("minage"),
      // on an expansion, inbound links point to its base game(s); on a base game, outbound ones list its expansions
      baseLinks: exp.filter((l) => l.inbound === "true").map((l) => ({ id: String(l.id), name: l.value })),
      expansionLinks: exp.filter((l) => l.inbound !== "true").map((l) => ({ id: String(l.id), name: l.value })),
    };
  });
}

/* ---------- CSV export ---------- */

export function parseCsv(text) {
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
    else if (c === ",") row.push(cell), (cell = "");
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

/**
 * BGG collection CSV export -> items. Columns are looked up by header name (objectname, objectid,
 * own, prevowned, …, yearpublished, itemtype / subtype). Throws when it doesn't look like a BGG export.
 */
export function parseCollectionCsv(text) {
  const [head, ...rows] = parseCsv(text);
  if (!head) throw new Error(labels.emptyFile);
  const col = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
  if (col.objectid === undefined || col.objectname === undefined) throw new Error(labels.notExport);
  const get = (r, k) => (col[k] === undefined ? "" : (r[col[k]] ?? "").trim());
  const typeCol = ["itemtype", "subtype", "objecttype"].find((k) => col[k] !== undefined);
  return rows
    .filter((r) => get(r, "objectid"))
    .map((r) => {
      const t = typeCol ? get(r, typeCol).toLowerCase() : "";
      const shown = get(r, "objectname");
      const original = get(r, "originalname");
      const price = num(get(r, "pricepaid"));
      return {
        id: get(r, "objectid"),
        name: original || shown,
        names: localNames(shown, original, get(r, "version_languages")),
        paid: price !== null ? { price, currency: get(r, "pp_currency"), date: get(r, "acquisitiondate") } : undefined,
        type: /expansion/.test(t) ? "expansion" : t ? "game" : null, // null: unknown, guessed from names later
        year: num(get(r, "yearpublished")) || null,
        numplays: num(get(r, "numplays")),
        status: Object.fromEntries(STATUS_KEYS.map((k) => [k, flag(get(r, k))])),
      };
    });
}

/* ---------- merging (dedupe by BGG id) ---------- */

const setIf = (obj, k, v) => {
  if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) return;
  obj[k] = v;
};

/**
 * Merge a full collection listing into the db. Same id = same entry, so repeated fetches / imports
 * update in place. Entries missing from the listing stay (models may point at them) but leave the collection.
 * Returns { added, updated, removed }.
 */
export function mergeCollection(db, incoming, source) {
  const seen = new Set();
  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const x of incoming) {
    if (!x.id || seen.has(x.id)) continue;
    seen.add(x.id);
    const it = db.items[x.id];
    if (it) updated++;
    else added++;
    const t = it || (db.items[x.id] = { id: x.id, sources: [] });
    setIf(t, "name", x.name);
    if (x.names) t.names = { ...(t.names || {}), ...x.names };
    // never overwrite a price typed in the app; a variant typed there stays
    if (x.paid && !t.paid?.price && t.paid?.price !== 0)
      t.paid = { ...x.paid, ...(t.paid?.variant ? { variant: t.paid.variant } : {}) };
    if (x.type && !(t.detailsAt && t.type)) t.type = x.type; // thing details know the type for sure
    setIf(t, "year", x.year);
    setIf(t, "image", x.image);
    setIf(t, "thumbnail", x.thumbnail);
    if (x.numplays !== undefined && x.numplays !== null) t.numplays = x.numplays;
    t.status = { ...x.status };
    t.inCollection = true;
    if (!t.sources.includes(source)) t.sources.push(source);
  }
  for (const it of Object.values(db.items)) {
    if (it.inCollection && !seen.has(it.id)) {
      it.inCollection = false;
      it.status = {};
      removed++;
    }
  }
  if (source === "api") db.lastApi = new Date().toISOString();
  else db.lastCsv = new Date().toISOString();
  return { added, updated, removed };
}

/** Add /thing details (designers, publishers, expansion links…) to existing entries. */
export function mergeDetails(db, details) {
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
    t.blurb = d.blurb || "";
    for (const k of ["minPlayers", "maxPlayers", "minPlayTime", "maxPlayTime", "minAge"]) t[k] = d[k] ?? null;
    if (d.type === "expansion") {
      t.baseIds = d.baseLinks.map((l) => l.id);
      t.baseNames = Object.fromEntries(d.baseLinks.map((l) => [l.id, l.name]));
    } else t.expansionLinks = d.expansionLinks;
    t.detailsAt = new Date().toISOString();
  }
}

/** Ids of collection entries without details yet (or older than maxAgeDays). */
export function needsDetails(db, maxAgeDays = 180) {
  const old = Date.now() - maxAgeDays * 864e5;
  return (
    Object.values(db.items)
      // read again: details from before a field was kept (yearFirst; the facts a sale portal asks for: minAge; the
      // description's blurb for a sell offer)
      .filter(
        (it) =>
          it.inCollection &&
          (!it.detailsAt ||
            !("yearFirst" in it) ||
            !("minAge" in it) ||
            !("blurb" in it) ||
            Date.parse(it.detailsAt) < old),
      )
      .map((it) => it.id)
  );
}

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

/* ---------- XML API (needs a token from https://boardgamegeek.com/using_the_xml_api) ---------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getXml(url, token, report, fetchFn) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await fetchFn(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 202) {
      // BGG queues collection requests and asks to come back later
      report(labels.preparing);
      await sleep(Math.min(3000 + attempt * 2000, 15000));
      continue;
    }
    if (res.status === 429 || res.status === 503) {
      report(labels.slowDown);
      await sleep(10000 + attempt * 5000);
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new Error(labels.badToken);
    if (!res.ok) throw new Error(format(labels.http, { status: res.status }));
    const text = await res.text();
    const err = xmlError(text);
    if (err && !/<item\b/.test(text)) {
      if (/try again later|accepted and will be processed/i.test(err)) {
        await sleep(4000);
        continue;
      }
      throw new Error(`BGG: ${err}`);
    }
    return text;
  }
  throw new Error(labels.noAnswer);
}

/** The user's whole collection: base games and expansions (two requests, so expansions are labelled right). */
/** @param {string} username @param {string} token @param {(text: string) => void} [report] @param {typeof fetch} [fetchFn] */
export async function fetchCollection(username, token, report = () => {}, fetchFn = fetchTimeout) {
  const u = encodeURIComponent(username);
  report(labels.fetchingGames);
  // version=1: your edition (its language, for the local name); showprivate=1: price paid, when BGG allows it
  const extra = "&version=1&showprivate=1";
  const games = parseCollectionXml(
    await getXml(
      `${XML_API}/collection?username=${u}&subtype=boardgame&excludesubtype=boardgameexpansion${extra}`,
      token,
      report,
      fetchFn,
    ),
    "game",
  );
  await sleep(2500);
  report(labels.fetchingExpansions);
  const exps = parseCollectionXml(
    await getXml(`${XML_API}/collection?username=${u}&subtype=boardgameexpansion${extra}`, token, report, fetchFn),
    "expansion",
  );
  return [...games, ...exps];
}

/** Thing details for ids, 20 per request with a pause between (BGG's rate limit). onBatch(details) after each. */
/**
 * @param {string[]} ids @param {string} token @param {(text: string) => void} [report]
 * @param {(items: any[]) => void} [onBatch] @param {typeof fetch} [fetchFn]
 */
export async function fetchDetails(ids, token, report = () => {}, onBatch = () => {}, fetchFn = fetchTimeout) {
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    report(format(labels.readingDetails, { n: Math.min(i + 20, ids.length), total: ids.length }));
    const details = parseThingXml(await getXml(`${XML_API}/thing?id=${batch.join(",")}`, token, report, fetchFn));
    await onBatch(details);
    if (i + 20 < ids.length) await sleep(5000);
  }
}
