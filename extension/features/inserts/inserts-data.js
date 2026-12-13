// The Inserts page (#/inserts) and an insert's page (#/insert/<id>): other people's inserts (inserts.json,
// features/inserts/insert.js) as the components read and change them – adding one by its link (or what the right-click
// item read on a shop's tab), fetching it again, its game guessed from the title, its photos and files in the inserts
// folder (files.js).
import { reactive } from "../../core/vendor/reactivity.js";
import { autosave } from "../../core/data/autosave.js";
import { newId } from "../../core/id.js";
import { busy } from "../../core/async.js";
import { state, saveInserts } from "../../app/state.js";
import { rs, bumpData, features, priv } from "../../app/reactive-state.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { expansionsOf, isOwned } from "../games/bgg.js";
import { formatMoney } from "../games/costs.js";
import {
  newInsert,
  applyFetched,
  insertsList,
  guessGame,
  guessExpansions,
  sourceOf,
  siteIdOf,
  kindOf,
  insertCost,
} from "./insert.js";
import { readLink, askShopAccess } from "./read.js";
import { fromReading } from "./shop.js";

const labels = await moduleLabels(import.meta.url);

/** The list's tabs: every insert, or those of one status (their labels: tab_<id> in insertsPage.labels.json). */
export const TABS = ["all", "idea", "planned", "ordered", "have"];

/** What the pages show: the list's tab and search, the link being added, the insert open. */
export const iv = reactive({ tab: "all", q: "", link: "", adding: false, error: "", addFor: "", id: "" });

export const persist = autosave(() => saveInserts(), { delay: 300, what: "inserts" });

/** Every insert, reactive. */
export const inserts = () => rs.inserts.inserts;
/** The inserts the list shows. */
export const shown = () => insertsList(inserts(), iv.q, iv.tab === "all" ? "" : iv.tab);
/** The insert open on its page, or null. */
export const current = () => (iv.id && !inserts()[iv.id]?.trashed ? inserts()[iv.id] : null);

/** An insert was changed: saved, its "last changed" moves, the Games page's totals follow. */
export function changed(ins = current()) {
  if (!ins) return;
  ins.updatedAt = new Date().toISOString();
  bumpData();
  persist();
}

/** Your games (not expansions) the insert can be for. */
export const gamesList = () => Object.values(rs.bgg.items).filter((it) => it.type !== "expansion" && it.inCollection);
/** A game's or an expansion's names in every language (BGG's, yours, games.json's). */
export const namesOf = (it) => [
  it.name,
  ...Object.values(it.names || {}),
  ...Object.values(it.myNames || {}),
  ...Object.values(state.games?.[it.name]?.names || {}),
];
/** A game's expansions (BGG's list and your collection's: yours wins when both name the same one). */
export function expansionsFor(gameId) {
  if (!gameId) return [];
  const byName = new Map();
  for (const e of expansionsOf(state.bgg, gameId)) if (!byName.has(e.name) || e.inCollection) byName.set(e.name, e);
  return [...byName.values()];
}

/** The insert already added from this address (the same model, or the same page). */
function existing(draft) {
  const id = draft.siteId || siteIdOf(draft.url);
  return (
    Object.values(inserts()).find(
      (i) => !i.trashed && ((id && i.source === draft.source && i.siteId === id) || i.url === draft.url),
    ) || null
  );
}

/**
 * A draft read from a site or a shop: a new insert (its game and expansions guessed from the title, unless `gameId`
 * says which), or the one already there fetched again. -> its id
 */
export function addDraft(draft, gameId = "") {
  const had = existing(draft);
  if (had) {
    applyFetched(had, draft);
    changed(had);
    return had.id;
  }
  const text = `${draft.title} ${(draft.tags || []).join(" ")}`;
  const game = (gameId && rs.bgg.items[gameId]) || guessGame(gamesList(), text, namesOf, isOwned);
  const ins = newInsert(draft, { id: newId("ins"), game: game ? { id: game.id, name: game.name } : null });
  if (game) for (const id of guessExpansions(expansionsFor(game.id), text, namesOf)) ins.expansions[id] = true;
  inserts()[ins.id] = ins;
  state.store.log("inserts", `Insert added: ${ins.title}`, { url: ins.url, game: ins.gameName || "" });
  changed(inserts()[ins.id]);
  return ins.id;
}

/** Add the insert behind the link typed in (from the Add click: a shop's access is asked first). -> its id or "" */
export async function addByLink() {
  const url = iv.link.trim();
  iv.error = "";
  if (!url) return "";
  let id = "";
  await busy(iv, "adding", async () => {
    try {
      if (sourceOf(url) === "shop" && (await askShopAccess(url)) !== "ok") throw new Error(labels.noAccess);
      id = addDraft(await readLink(url), iv.addFor);
      iv.link = "";
      iv.addFor = "";
    } catch (e) {
      iv.error = e.message;
    }
  });
  return id;
}

/** Fetch an insert again: the site's part changes, yours stays. Throws with a message to show. */
export async function refetch(ins) {
  if (ins.source === "shop" && (await askShopAccess(ins.url)) !== "ok") throw new Error(labels.noAccess);
  applyFetched(ins, await readLink(ins.url));
  changed(ins);
}

/** The insert to trash (kept in inserts.json with `trashed`, as if it weren't there). */
export function trashInsert(ins) {
  ins.trashed = new Date().toISOString();
  changed(ins);
  state.store.log("inserts", `Insert moved to trash: ${ins.title}`, { id: ins.id });
}

/** The game an insert is for (picked, or none): its expansions picked before go. */
export function setGame(ins, game) {
  ins.game = game ? String(game.id) : "";
  ins.gameName = game?.name || "";
  ins.expansions = {};
  changed(ins);
}

/**
 * What the right-click item read on a shop's tab or noted for a site's model (`insertCaptured:<time>` in
 * chrome.storage), added. -> the last one's id ("" when there was none)
 */
export async function applyCaptured() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all)
    .filter((k) => k.startsWith("insertCaptured:"))
    .sort();
  let last = "";
  for (const k of keys) {
    const c = all[k];
    await chrome.storage.local.remove(k);
    try {
      const draft = c.reading ? fromReading(c.reading) : await readLink(c.url);
      last = addDraft(draft);
    } catch (e) {
      state.store.log("inserts", `Couldn't add the insert from ${c.url || c.reading?.url}: ${e.message}`, undefined, {
        attention: true,
      });
    }
  }
  return last;
}

const SOURCE_NAMES = { printables: "Printables", makerworld: "MakerWorld" };
/** Where an insert is from, as shown: the site, or the shop's address. */
export const sourceName = (ins) => SOURCE_NAMES[ins.source] || ins.shop || "";

/** What an insert takes, as shown: a model's filament, a product's price (with Orders & prices on; privacy hides it). */
export function amountOf(ins) {
  if (kindOf(ins) === "print") return Number(ins.grams) > 0 ? `${ins.grams} g` : "";
  if (!features().orders) return "";
  const c = insertCost(ins);
  return c ? priv(formatMoney(c.amount, c.currency)) : "";
}

/** Status words for an insert's kind (the component's labels: status_<kind>_<status>). */
export const statusKey = (kind, status) => `status_${kind}_${status}`;
