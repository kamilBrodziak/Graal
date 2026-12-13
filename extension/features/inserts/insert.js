// @ts-check
// Other people's inserts (inserts.json in the config folder): a Printables or MakerWorld model, or one a shop sells,
// added by its link. What came from the site (title, text, photos, files, print profiles, price) is kept with what
// you said about it (the game, its expansions, printed / bought, what you paid). Fetching it again changes only the
// site's part.
import { parseHtml, decodeEntities } from "../models/importer.js";
import { inline } from "../../core/md.js";
import { slugify } from "../../core/text.js";
import { similarity } from "../sync/similar.js";

/** Where an insert comes from: a model to print (Printables, MakerWorld) or a shop's product to buy. */
export const SOURCES = ["printables", "makerworld", "shop"];

/**
 * Where you are with it. A model to print: idea, planned (to print), have (printed). A product: idea, planned (to
 * buy), ordered, have. Its labels are the component's (status_<kind>_<status>).
 */
export const STATUSES = { print: ["idea", "planned", "have"], buy: ["idea", "planned", "ordered", "have"] };

/** What the site says, fetched again by Refresh (your own fields stay). */
const SITE_FIELDS = [
  "title",
  "author",
  "authorUrl",
  "license",
  "summary",
  "description",
  "tags",
  "images",
  "files",
  "profiles",
  "price",
  "variants",
  "stats",
  "published",
  "updated",
  "shop",
];

/** The site an address is on: printables, makerworld or shop ("" when it isn't a web address). */
export function sourceOf(/** @type {string} */ url) {
  let u;
  try {
    u = new URL(String(url || "").trim());
  } catch {
    return "";
  }
  if (!/^https?:$/.test(u.protocol)) return "";
  if (/(^|\.)printables\.com$/i.test(u.hostname)) return "printables";
  if (/(^|\.)makerworld\.com(\.cn)?$/i.test(u.hostname)) return "makerworld";
  return "shop";
}

/** A model's id in its address (Printables /model/123-name, MakerWorld /models/123). */
export function siteIdOf(/** @type {string} */ url) {
  const s = sourceOf(url);
  const m =
    s === "printables"
      ? String(url).match(/\/model\/(\d+)/)
      : s === "makerworld"
        ? String(url).match(/\/models\/(\d+)/)
        : null;
  return m ? m[1] : "";
}

/** A model to print or a product to buy. @param {any} ins */
export const kindOf = (ins) => (ins?.source === "shop" ? "buy" : "print");

/** A new insert from what was read (a draft: sources.js / shop.js) and your choices. @param {any} draft */
export function newInsert(draft, { id = "", now = new Date().toISOString(), game = null } = {}) {
  const ins = {
    id,
    url: draft.url || "",
    source: draft.source || sourceOf(draft.url),
    siteId: draft.siteId || "",
    title: draft.title || "",
    author: "",
    authorUrl: "",
    license: "",
    summary: "",
    description: "",
    tags: [],
    images: [],
    files: [],
    profiles: [],
    price: null,
    variants: [],
    stats: null,
    published: "",
    updated: "",
    shop: "",
    game: game?.id ? String(game.id) : "",
    gameName: game?.name || "",
    expansions: {},
    status: "idea",
    profileId: "",
    grams: null,
    minutes: null,
    paid: null,
    notes: "",
    folder: "",
    saved: { images: [], files: [] },
    addedAt: now,
    updatedAt: now,
    fetchedAt: now,
  };
  applyFetched(ins, draft, now);
  return ins;
}

/**
 * What a new fetch read goes into the insert: the site's part only (your game, status, price paid, notes stay). The
 * profile you picked stays when the site still has it; the grams follow it unless you typed your own.
 * @param {any} ins @param {any} draft
 */
export function applyFetched(ins, draft, now = new Date().toISOString()) {
  for (const k of SITE_FIELDS) if (draft[k] !== undefined && draft[k] !== null) ins[k] = draft[k];
  if (draft.siteId) ins.siteId = draft.siteId;
  const profiles = ins.profiles || [];
  if (!profiles.some((p) => p.id === ins.profileId)) ins.profileId = profiles[0]?.id || "";
  if (!ins.gramsOwn) {
    const p = profiles.find((x) => x.id === ins.profileId);
    ins.grams = p?.grams ?? draft.grams ?? ins.grams ?? null;
    ins.minutes = p?.minutes ?? draft.minutes ?? ins.minutes ?? null;
  }
  ins.fetchedAt = now;
  return ins;
}

/** The print profile picked: its grams and time become the insert's (unless you typed your own). @param {any} ins */
export function pickProfile(ins, /** @type {string} */ profileId) {
  ins.profileId = profileId;
  const p = (ins.profiles || []).find((x) => x.id === profileId);
  if (p && !ins.gramsOwn) {
    ins.grams = p.grams ?? null;
    ins.minutes = p.minutes ?? null;
  }
  return ins;
}

/** The inserts listed: newest first; `q` searches title, game, author and shop. @param {Record<string, any>} inserts */
export function insertsList(inserts, q = "", status = "") {
  const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  return Object.values(inserts || {})
    .filter((i) => !i.trashed)
    .filter((i) => !status || i.status === status)
    .filter((i) => {
      if (!words.length) return true;
      const text = [i.title, i.gameName, i.author, i.shop, ...(i.tags || [])].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => String(b.addedAt || "").localeCompare(String(a.addedAt || "")));
}

/** The inserts for a game (its BGG id), trashed ones left out. @param {Record<string, any>} inserts */
export const insertsOfGame = (inserts, /** @type {string | number} */ gameId) =>
  Object.values(inserts || {}).filter((i) => !i.trashed && i.game && String(i.game) === String(gameId));

/** An insert that counts in its game's cost: printed (to print: its filament), or bought / ordered. @param {any} ins */
export const counts = (ins) => !!ins && !ins.trashed && (ins.status === "have" || ins.status === "ordered");

/**
 * What an insert costs: a model to print, its filament (grams × your price per kg, in your main currency); a product,
 * what you paid, else its shop price. -> { amount, currency, date, kind: "filament" | "paid" | "price" } or null
 * @param {any} ins @param {{ filamentPerKg?: number, currency?: string }} materials
 */
export function insertCost(ins, materials = {}) {
  if (!ins) return null;
  if (kindOf(ins) === "print") {
    const g = Number(ins.grams);
    const perKg = Number(materials.filamentPerKg);
    if (!(g > 0 && perKg > 0)) return null;
    return {
      amount: Math.round(((g * perKg) / 1000) * 100) / 100,
      currency: materials.currency || "PLN",
      date: "",
      kind: "filament",
    };
  }
  const paid = ins.paid;
  if (paid && Number(paid.amount) > 0)
    return { amount: Number(paid.amount), currency: paid.currency || "PLN", date: paid.date || "", kind: "paid" };
  const price = ins.price;
  if (price && Number(price.amount) > 0)
    return { amount: Number(price.amount), currency: price.currency || "PLN", date: "", kind: "price" };
  return null;
}

/** The insert's folder inside the inserts folder: its game and title ("ark-nova/sloyca-insert"). @param {any} ins */
export const folderFor = (ins) => `${slugify(ins.gameName || "other")}/${slugify(ins.title || ins.id)}`;

/** A file name from an address's last part, safe on disk; `n` keeps photos in their order. */
export function fileNameOf(/** @type {string} */ url, n = 0, fallback = "file") {
  let base = "";
  try {
    base = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
  } catch {
    base = "";
  }
  base = base.replace(/[\\/:*?"<>|]+/g, "_").slice(-80) || fallback;
  return n ? `${String(n).padStart(2, "0")}-${base}` : base;
}

/* ---------- descriptions: a site's HTML -> the app's markdown (core/md.js) and back ---------- */

const BLOCK = new Set(["p", "div", "section", "article", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre"]);

/** The space a bold / italic text starts or ends with stays outside its marks. */
const lead = (/** @type {string} */ s) => (/^\s/.test(s) ? " " : "");
const trail = (/** @type {string} */ s) => (/\s$/.test(s) ? " " : "");

/** One node's inline markdown. @param {any} node */
function inlineMd(node) {
  if (node.text !== undefined) return node.text.replace(/\s+/g, " ");
  if (["script", "style", "img", "iframe", "video", "svg"].includes(node.tag)) return "";
  const inner = node.children.map(inlineMd).join("");
  switch (node.tag) {
    case "strong":
    case "b":
      return inner.trim() ? `${lead(inner)}**${inner.trim()}**${trail(inner)}` : inner;
    case "em":
    case "i":
      return inner.trim() ? `${lead(inner)}*${inner.trim()}*${trail(inner)}` : inner;
    case "a": {
      const href = node.attrs.href || "";
      return /^https?:\/\//.test(href) && href !== inner.trim() && inner.trim() ? `[${inner.trim()}](${href})` : inner;
    }
    case "br":
      return "\n";
    default:
      return inner;
  }
}

/** A node's blocks of markdown (paragraphs, headings as bold lines, list items "- "). @param {any} node */
function blocks(node, depth = 0) {
  /** @type {string[]} */
  const out = [];
  let line = "";
  const flush = () => {
    const t = line
      .split("\n")
      .map((s) => s.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .trim();
    if (t) out.push(t);
    line = "";
  };
  for (const c of node.children || []) {
    if (c.text !== undefined || !(BLOCK.has(c.tag) || c.tag === "ul" || c.tag === "ol" || c.tag === "li")) {
      line += inlineMd(c);
      continue;
    }
    flush();
    if (c.tag === "ul" || c.tag === "ol") {
      const items = c.children.filter((/** @type {any} */ x) => x.tag === "li");
      const lines = [];
      for (const li of items) {
        const own = { ...li, children: li.children.filter((/** @type {any} */ x) => x.tag !== "ul" && x.tag !== "ol") };
        const text = blocks(own, depth + 1)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (text) lines.push(`${"  ".repeat(depth)}- ${text}`);
        for (const sub of li.children.filter((/** @type {any} */ x) => x.tag === "ul" || x.tag === "ol"))
          lines.push(...blocks({ children: [sub] }, depth + 1));
      }
      if (lines.length) out.push(lines.join("\n"));
    } else if (/^h[1-6]$/.test(c.tag)) {
      const t = blocks(c, depth).join(" ").replace(/\*\*/g, "").trim();
      if (t) out.push(`**${t}**`);
    } else out.push(...blocks(c, depth));
  }
  flush();
  return out;
}

/** A site's description (HTML) as the app's markdown: paragraphs, bold headings, lists. */
export function htmlToMd(/** @type {string} */ html) {
  if (!html) return "";
  const parts = blocks(parseHtml(String(html)));
  // a list's lines stay together; everything else a paragraph each
  const out = [];
  for (const p of parts) {
    const isList = /^\s*- /.test(p);
    if (isList && out.length && /^\s*- /.test(out[out.length - 1])) out[out.length - 1] += `\n${p}`;
    else out.push(p);
  }
  return out.join("\n\n").trim();
}

/** Plain text (a JSON-LD description) as markdown: its line breaks kept. */
export const textToMd = (/** @type {string} */ text) =>
  decodeEntities(String(text || ""))
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** The markdown as safe HTML to show: paragraphs, lists (nested by two spaces). */
export function mdToHtml(/** @type {string} */ md) {
  const out = [];
  for (const block of String(md || "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((l) => l.trim());
    if (!lines.length) continue;
    if (lines.every((l) => /^\s*- /.test(l))) {
      out.push(listHtml(lines));
      continue;
    }
    out.push(`<p>${lines.map((l) => inline(l.trim())).join("<br>")}</p>`);
  }
  return out.join("");
}

/** "- " lines (two spaces deeper: under the one before) as nested <ul>. @param {string[]} lines */
function listHtml(lines) {
  let html = "";
  /** @type {number[]} */
  const open = [];
  for (const l of lines) {
    const depth = Math.floor((l.match(/^\s*/)?.[0].length || 0) / 2);
    while (open.length && open[open.length - 1] > depth) {
      html += "</li></ul>";
      open.pop();
    }
    if (!open.length || open[open.length - 1] < depth) {
      html += "<ul>";
      open.push(depth);
    } else html += "</li>";
    html += `<li>${inline(l.replace(/^\s*- /, ""))}`;
  }
  while (open.length) {
    html += "</li></ul>";
    open.pop();
  }
  return html;
}

/* ---------- which game it's for: its title against your collection's names ---------- */

const wordCount = (/** @type {string} */ s) =>
  String(s)
    .split(/\s+/)
    .filter((w) => w.length > 1).length;

/**
 * The game an insert's title names: the longest of your games' names (any language) whose words are all in it; your
 * owned games win a tie. -> the game or null
 * @param {any[]} games @param {string} text @param {(g: any) => string[]} namesOf @param {(g: any) => boolean} [owned]
 */
export function guessGame(games, text, namesOf, owned = () => false) {
  let best = null;
  let bestLen = 0;
  let bestOwned = false;
  for (const g of games)
    for (const n of namesOf(g).filter(Boolean)) {
      if (similarity(text, n) < 1) continue;
      const len = wordCount(n);
      const own = owned(g);
      if (len > bestLen || (len === bestLen && own && !bestOwned)) {
        best = g;
        bestLen = len;
        bestOwned = own;
      }
    }
  return best;
}

/**
 * The expansions an insert's title names ("… with the Steel and Spirits expansion"): an expansion's own part of its
 * name (after "Game: ") in any language, all its words in the title. -> their ids
 * @param {any[]} expansions @param {string} text @param {(e: any) => string[]} namesOf
 */
export function guessExpansions(expansions, text, namesOf) {
  return expansions
    .filter((e) =>
      namesOf(e)
        .filter(Boolean)
        .map((n) => n.split(/:\s+|\s+[–—-]\s+/).pop() || "")
        .some((own) => wordCount(own) > 0 && similarity(text, own) >= 1),
    )
    .map((e) => String(e.id));
}
