// @ts-check
// What a sync (or a CSV import) changed in your collection and plays, game by game: the rows behind the BGG step of
// ↻ Sync's dialog, which words them. Pure: the state before the merge is held (`collectionBefore`), then compared.
import { STATUS_KEYS } from "./bgg-xml.js";

/**
 * A row of the BGG step: { key, kind: "ok" | "none" (nothing changed) | "failed", type, … }. By type:
 * gameAdded / gameBack: game, to (its statuses) · gameChanged: game, from, to (statuses, only when they differ), fields
 * (FIELDS, "copyAdded", "copyRemoved") · gameRemoved: game · gamesSame / details: names ·
 * plays: game, added / changed / removed (the plays' dates) · playsFailed: text · nothing
 * @typedef {{ key: string, kind: string, type: string, [k: string]: any }} Row
 */

/** What is compared on a copy, besides its status. */
export const FIELDS = [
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

/** A field's value to compare: an edition by its name and year (a CSV export knows no more), a price by its parts. */
function comparable(/** @type {string} */ field, /** @type {any} */ v) {
  if (v === undefined || v === null) return "";
  if (field === "edition") return `${v.name || ""}|${v.year || ""}`;
  if (field === "paid" || field === "value") return `${v.price}|${v.currency || ""}|${v.date || ""}`;
  return String(v);
}

const statusKeys = (/** @type {any} */ status) => STATUS_KEYS.filter((k) => status?.[k]);
const sameKeys = (/** @type {string[]} */ a, /** @type {string[]} */ b) => a.join() === b.join();
const gameRef = (/** @type {any} */ it) => ({ id: it.id, name: it.name || it.id, type: it.type || "game" });

/** The collection as it is now, to compare with after a merge (which replaces a game's copies, never edits them). */
export function collectionBefore(/** @type {any} */ db) {
  return new Map(
    Object.values(db.items).map((it) => [
      it.id,
      { inCollection: !!it.inCollection, status: statusKeys(it.status), copies: it.copies || [] },
    ]),
  );
}

/** What differs between a game's copies before and after. @param {any[]} before @param {any[]} after */
function copyChanges(before, after) {
  // from before copies were kept there's nothing to compare with
  if (!before.length) return [];
  const old = new Map(before.map((c) => [c.collid, c]));
  const now = new Set(after.map((c) => c.collid));
  const out = new Set();
  for (const c of after) {
    const b = old.get(c.collid);
    if (!b) {
      out.add("copyAdded");
      continue;
    }
    if (!sameKeys(statusKeys(b.status), statusKeys(c.status))) out.add("status");
    for (const f of FIELDS) if (comparable(f, b[f]) !== comparable(f, c[f])) out.add(f);
  }
  if (before.some((c) => !now.has(c.collid))) out.add("copyRemoved");
  return [...out];
}

/**
 * The collection's rows after a merge: new games, changed ones, ones that left, then the ones read with no change.
 * @param {ReturnType<typeof collectionBefore>} before @param {any} db @param {any[]} incoming the listing merged
 * @returns {Row[]}
 */
export function collectionRows(before, db, incoming) {
  /** @type {Row[]} */
  const added = [];
  /** @type {Row[]} */
  const changed = [];
  /** @type {Row[]} */
  const removed = [];
  const same = [];
  for (const id of new Set(incoming.map((x) => x.id).filter(Boolean))) {
    const it = db.items[id];
    const b = before.get(id);
    const to = statusKeys(it.status);
    const base = { key: `g${id}`, kind: "ok", game: gameRef(it) };
    if (!b?.inCollection) {
      added.push({ ...base, type: b ? "gameBack" : "gameAdded", to });
      continue;
    }
    const moved = !sameKeys(b.status, to);
    // the game's own statuses say it already
    const fields = copyChanges(b.copies, it.copies || []).filter((f) => !(moved && f === "status"));
    if (moved || fields.length)
      changed.push({ ...base, type: "gameChanged", from: moved ? b.status : null, to: moved ? to : null, fields });
    else same.push(it.name || id);
  }
  for (const [id, b] of before) {
    const it = db.items[id];
    if (b.inCollection && it && !it.inCollection)
      removed.push({ key: `g${id}`, kind: "ok", type: "gameRemoved", game: gameRef(it) });
  }
  const byName = (/** @type {Row} */ x, /** @type {Row} */ y) => x.game.name.localeCompare(y.game.name);
  const rows = [...added.sort(byName), ...changed.sort(byName), ...removed.sort(byName)];
  if (same.length) rows.push({ key: "same", kind: "none", type: "gamesSame", names: same.sort() });
  return rows;
}

/**
 * A play was edited on BGG. One kept before Graal read who played is compared by what it had: reading the rest of it
 * isn't an edit.
 * @param {any} was @param {any} is
 */
function edited(was, is) {
  const had = was.who ? is : { ...is, who: undefined, comment: undefined, noWinStats: undefined };
  return JSON.stringify(was) !== JSON.stringify(had);
}

/**
 * The plays' rows, one per game: plays new, edited or deleted on BGG, by their dates (newest first).
 * @param {Record<string, any>} before the plays' items before the merge @param {any} db
 * @returns {Row[]}
 */
export function playRows(before, db) {
  const after = db.plays?.items || {};
  /** @type {Map<string, Row>} */
  const games = new Map();
  const note = (/** @type {any} */ p, /** @type {"added" | "changed" | "removed"} */ what) => {
    const id = p.gameId || p.name;
    let row = games.get(id);
    if (!row) {
      const it = db.items[id] || { id: p.gameId, name: p.name };
      row = { key: `p${id}`, kind: "ok", type: "plays", game: gameRef(it), added: [], changed: [], removed: [] };
      games.set(id, row);
    }
    // one entry on BGG can stand for several plays that day
    for (let i = 0; i < (p.quantity || 1); i++) row[what].push(p.date || "");
  };
  for (const p of Object.values(after)) {
    const b = before[p.id];
    if (!b) note(p, "added");
    else if (edited(b, p)) note(p, "changed");
  }
  for (const p of Object.values(before)) if (!after[p.id]) note(p, "removed");
  const rows = [...games.values()];
  for (const r of rows) for (const k of ["added", "changed", "removed"]) r[k].sort().reverse();
  const last = (/** @type {Row} */ r) => [...r.added, ...r.changed, ...r.removed].sort().pop() || "";
  return rows.sort((x, y) => last(y).localeCompare(last(x)) || x.game.name.localeCompare(y.game.name));
}
