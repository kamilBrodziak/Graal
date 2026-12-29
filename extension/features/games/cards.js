// @ts-check
// How many cards a game or an expansion has, by size, and how much of it is sleeved (pure). The counts are read from the
// game's Card Sets page on BGG (../games/page/cards.js: the API doesn't have them) or typed by you, and kept on the item:
//   item.cards = { at, from: "bgg" | "you", sets: [CardSet], set? (BGG's name of the card set read), note? }
// No sets: it has no cards. No `cards` at all: not counted yet. The sleeves on it are item.sleeves (costs.js).

import { homeOf } from "./family.js";

/** @typedef {{ size: string, count: number, name?: string, note?: string, skip?: boolean }} CardSet skip: you don't sleeve these */
/** @typedef {{ at: string, from: "bgg" | "you", sets: CardSet[], set?: string, note?: string, checked?: string }} Cards checked: the day you last saw them against BGG's page */
/** @typedef {{ name: string, id?: string, note?: string }} PageItem */
/** @typedef {{ size: string, name?: string, rows: { name: string, count: number, note?: string }[] }} PageSize */
/** @typedef {{ state: string, set?: string, items: PageItem[], totals: PageSize[] }} Reading what the page script read */
/** @typedef {{ id: string, name: string, want: boolean, saved?: Cards }} Wanted an item you have; want: its cards aren't
 *   counted yet, else saved: what they are now */

/** "57 x 87", "87×57 mm" -> "57x87" (the shorter side first: a card is the same turned); "" when it isn't a size. @param {any} text */
export const cardSize = (text) => sides(text)?.join("x") || "";

/** A size as shown: "57 × 87". @param {string} size */
export const sizeText = (size) => (cardSize(size) || String(size || "")).replace(/x/i, " × ");

/** The two sides, the shorter first. @param {any} text @returns {[number, number] | null} */
function sides(text) {
  const m = /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/i.exec(String(text ?? ""));
  if (!m) return null;
  const [a, b] = [m[1], m[2]].map((n) => Number(n.replace(",", ".")));
  return a <= b ? [a, b] : [b, a];
}

/** How much bigger a sleeve is than the card, longer side first; null when the card doesn't go in. @param {any} sleeve @param {any} card */
function room(sleeve, card) {
  const [s, c] = [sides(sleeve), sides(card)];
  if (!s || !c || s[0] < c[0] || s[1] < c[1]) return null;
  return [s[1] - c[1], s[0] - c[0]];
}

/**
 * The sleeve product (Settings › Materials) for a card size: never smaller than the card, the closest on the longer side,
 * then on the shorter. null when every one is too small.
 * @param {string} size @param {any[]} products
 */
export function sleeveFor(size, products) {
  const fitting = (products || []).flatMap((p) => {
    const by = room(p.size, size);
    return by ? [{ p, by }] : [];
  });
  fitting.sort((a, b) => a.by[0] - b.by[0] || a.by[1] - b.by[1]);
  return fitting[0]?.p || null;
}

/** A sleeve this much bigger (mm: longer side, shorter side) is still taken as the one you use for a card size. */
const CLOSE = [6, 4];

/** The item's sleeve row for a card size: the suggested product's, else one close enough. @param {any[]} rows @param {string} size @param {any[]} products */
function rowFor(rows, size, products) {
  const best = sleeveFor(size, products)?.id;
  const close = (/** @type {any} */ r) => {
    const by = room((products || []).find((p) => p.id === r.productId)?.size, size);
    return !!by && by.every((d, i) => d <= CLOSE[i]);
  };
  return (best && rows.find((r) => r.productId === best)) || rows.find(close) || null;
}

/* ---------- how much is sleeved ---------- */

const total = (/** @type {{ count?: any }[]} */ rows) => rows.reduce((a, r) => a + (Number(r.count) || 0), 0);

/** An item's cards to sleeve and its sleeves. known: its cards are counted. @param {any} it */
export function sleeving(it) {
  const have = total(it.sleeves || []);
  const known = Array.isArray(it.cards?.sets);
  return { known, have, need: known ? total(it.cards.sets.filter((/** @type {CardSet} */ s) => !s.skip)) : have };
}

/** Sleeved or not, as the filter has it. */
export const SLEEVED = ["none", "partly", "full", "noCards", "unknown"];

/**
 * How much of a game with its expansions is sleeved: "none" | "partly" | "full" | "noCards" (nothing to sleeve) |
 * "unknown" (no cards counted yet, or not of everything and the rest has none). Sleeves on something not counted: all of
 * its cards, as far as Graal knows.
 * @param {any[]} items
 */
export function sleevedState(items) {
  const all = items.map(sleeving);
  const need = all.reduce((a, x) => a + x.need, 0);
  const have = all.reduce((a, x) => a + Math.min(x.have, x.need), 0);
  const unknown = all.some((x) => !x.known && !x.have);
  if (!need) return unknown ? "unknown" : "noCards";
  if (!have) return "none";
  return have >= need && !unknown ? "full" : "partly";
}

/** The card sizes of an item that go into sleeves. @param {any} it @returns {CardSet[]} */
const toSleeve = (it) => (it.cards?.sets || []).filter((/** @type {CardSet} */ s) => !s.skip && Number(s.count) > 0);

/**
 * An item's sleeve rows once all its cards are sleeved: the row you have for a card size gets enough sleeves for it, the
 * rest get the suggested product ("" when every one is too small: you pick it).
 * @param {any} it @param {any[]} products @returns {{ productId: string, count: number | null }[]}
 */
export function sleevedRows(it, products) {
  const rows = (it.sleeves || []).map((/** @type {any} */ r) => ({ ...r }));
  /** @type {Map<any, number>} what each row is needed for */
  const needs = new Map();
  for (const s of toSleeve(it)) {
    let row = rowFor(rows, s.size, products);
    if (!row) rows.push((row = { productId: sleeveFor(s.size, products)?.id || "", count: null }));
    needs.set(row, (needs.get(row) || 0) + Number(s.count));
  }
  for (const [row, n] of needs) row.count = Math.max(Number(row.count) || 0, n);
  return rows;
}

/** A new sleeve row for an item: for its first card size without sleeves, else empty with your first product. @param {any} it @param {any[]} products */
export function newSleeveRow(it, products) {
  const s = toSleeve(it).find((x) => !rowFor(it.sleeves || [], x.size, products));
  if (!s) return { productId: products?.[0]?.id || "", count: null };
  return { productId: sleeveFor(s.size, products)?.id || "", count: Number(s.count) };
}

/* ---------- a page's reading -> your items ---------- */

const plainName = (/** @type {any} */ s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** One page item's cards by size. @param {Reading} r @param {string} name @returns {CardSet[]} */
function setsOf(r, name) {
  const key = plainName(name);
  return r.totals.flatMap((t) =>
    t.rows
      .filter((x) => plainName(x.name) === key && cardSize(t.size) && Number(x.count) > 0)
      .map((x) => ({
        size: cardSize(t.size),
        count: Number(x.count),
        ...(t.name ? { name: t.name } : {}),
        ...(x.note ? { note: x.note } : {}),
      })),
  );
}

/** The same cards: as many of every size, however they're split, named or turned. @param {Cards} a @param {Cards} b */
export function sameCards(a, b) {
  const bySize = (/** @type {Cards} */ c) => {
    /** @type {Record<string, number>} */
    const n = {};
    for (const s of c.sets) {
      const size = cardSize(s.size) || s.size;
      n[size] = (n[size] || 0) + Number(s.count || 0);
    }
    return JSON.stringify(Object.entries(n).sort());
  };
  return bySize(a) === bySize(b);
}

/**
 * A page's reading against the items you have (by BGG id, else by name): `found` the uncounted ones it has cards of,
 * `missing` the uncounted ones it doesn't; of the counted ones `changed` (the page has other cards: its), `same`, and
 * `gone` (saved, not on the page); `others` the page's lines that are none of your items (to pick from by hand).
 * @param {Reading} r @param {{ id: string, items: Wanted[] }} page @param {string} today
 */
export function matchReading(r, { id: pageId, items }, today) {
  /** @type {Record<string, Cards>} */
  const read = {};
  /** @type {{ name: string, cards: Cards }[]} */
  const others = [];
  const lines = [...r.items];
  // a line of the totals that the page's own list of items leaves out
  for (const t of r.totals)
    for (const x of t.rows)
      if (!lines.some((l) => plainName(l.name) === plainName(x.name))) lines.push({ name: x.name });
  for (const line of lines) {
    const sets = setsOf(r, line.name);
    if (!sets.length) continue;
    /** @type {Cards} */
    const cards = { at: today, from: "bgg", sets };
    if (line.note) cards.note = line.note;
    const it =
      (line.id && items.find((x) => x.id === line.id)) || items.find((x) => plainName(x.name) === plainName(line.name));
    if (!it) others.push({ name: line.name, cards });
    else read[it.id] = cards;
  }
  // BGG's card set is the page's game's: which of its editions was counted
  if (read[pageId] && r.set) read[pageId].set = r.set;
  const counted = items.filter((x) => x.saved);
  const differs = (/** @type {Wanted} */ x) => !sameCards(/** @type {Cards} */ (x.saved), read[x.id]);
  return {
    found: Object.fromEntries(items.filter((x) => x.want && read[x.id]).map((x) => [x.id, read[x.id]])),
    missing: items.filter((x) => x.want && !read[x.id]),
    changed: counted.filter((x) => read[x.id] && differs(x)).map((x) => ({ item: x, cards: read[x.id] })),
    same: counted.filter((x) => read[x.id] && !differs(x)),
    gone: counted.filter((x) => !read[x.id]),
    others,
  };
}

/** Cards you typed: the lines with a size and a count. @param {{ size: any, count: any }[]} rows @param {string} today @returns {Cards} */
export const typedCards = (rows, today) => ({
  at: today,
  from: "you",
  sets: rows
    .filter((r) => cardSize(r.size) && Number(r.count) > 0)
    .map((r) => ({ ...r, size: cardSize(r.size), count: Math.round(Number(r.count)) })),
});

/** New cards onto an item; sizes you don't sleeve stay that way. @param {any} it @param {Cards} cards */
export function setCards(it, cards) {
  const skipped = new Set(
    (it.cards?.sets || [])
      .filter((/** @type {CardSet} */ s) => s.skip)
      .map((/** @type {CardSet} */ s) => `${cardSize(s.size)}|${s.name || ""}`),
  );
  it.cards = {
    ...cards,
    sets: cards.sets.map((s) => (skipped.has(`${cardSize(s.size)}|${s.name || ""}`) ? { ...s, skip: true } : s)),
  };
}

/* ---------- which pages to read ---------- */

/** Seconds between two pages, at least and at most: BGG's robots.txt asks for 5. */
export const PAGE_GAP = [5, 10];

/** How long this page stays open at least: any time within PAGE_GAP. @param {() => number} [random] 0 to 1 */
export const pageGap = (random = Math.random) => PAGE_GAP[0] + random() * (PAGE_GAP[1] - PAGE_GAP[0]);

/** An item's Card Sets page on BGG (it puts the name in the address itself). @param {{ id: string, type?: string }} it */
export const cardsUrl = (it) =>
  `https://boardgamegeek.com/${it.type === "expansion" ? "boardgameexpansion" : "boardgame"}/${it.id}/cards/sleeves`;

/**
 * What you have that one game's page covers. @typedef {{ page: { id: string, type?: string, name: string }, items: any[] }} Group
 *   items: the game (when you have it) and its expansions and promos
 */

/**
 * The pages to open: the games with something not counted yet, each with all you have of it – what's counted is compared
 * with the page too. again: the counted games as well, the ones not checked for the longest first (so a check stopped
 * halfway goes on with the rest). later: ids of games skipped last time, taken last.
 * @param {Group[]} groups @param {{ again?: boolean, later?: string[] }} [opts]
 */
export function pagesToRead(groups, { again = false, later = [] } = {}) {
  const pages = groups
    .map(({ page, items }) => ({
      id: String(page.id),
      type: page.type === "expansion" ? "expansion" : "game",
      name: page.name,
      items: items.map((it) => ({
        id: String(it.id),
        name: it.name,
        want: !it.cards,
        ...(it.cards ? { saved: it.cards } : {}),
      })),
    }))
    .filter((p) => again || p.items.some((x) => x.want));
  if (again) {
    const checked = (/** @type {{ items: Wanted[] }} */ p) =>
      p.items.map((x) => x.saved?.checked || x.saved?.at || "").sort()[0] || "";
    pages.sort((a, b) => checked(a).localeCompare(checked(b)));
  }
  const last = new Set(later);
  return [...pages.filter((p) => !last.has(p.id)), ...pages.filter((p) => last.has(p.id))];
}

/**
 * The items of some lists (a test each: owned, preordered…) by the game whose Card Sets page has them, in the lists'
 * order. A game several lists have something of is one page (your game, and an expansion of it on your wishlist); the
 * page is the game's also when only its expansion is on a list. An expansion without a known game: its own page.
 * @param {any} db @param {((it: any) => boolean)[]} lists @returns {{ page: any, items: any[] }[]}
 */
export function cardGroups(db, lists) {
  const all = Object.values(db?.items || {}).filter((it) => it.inCollection);
  const picked = new Set(lists.flatMap((test) => all.filter(test)));
  /** @type {Map<string, { page: any, items: any[] }>} */
  const groups = new Map();
  for (const it of picked) {
    const id = it.type === "expansion" ? homeOf(db, it, (g) => picked.has(g)) : it.id;
    const page = id ? db.items[id] || { id, name: it.name } : it;
    const key = String(page.id);
    const g = groups.get(key) || { page, items: [] };
    // the game itself first, whatever list it's on
    if (it === page) g.items.unshift(it);
    else g.items.push(it);
    groups.set(key, g);
  }
  return [...groups.values()];
}
