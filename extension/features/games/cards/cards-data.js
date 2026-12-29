// @ts-check
// The card reader's state (an iframe on BGG's Card Sets page) and its steps: read the page, show what it has for
// your items and ask about the ones it doesn't have, and – only on your click – save it all and open the next game, at a
// person's pace (cards.js PAGE_GAP). The reading (`cardRead` in chrome.storage: its games and the place in them) is the app's
// (../cards-sync.js); what you save waits for the app as `cardsRead:<time>`.
import { reactive, toRaw } from "../../../core/vendor/reactivity.js";
import { todayIso } from "../../../core/text.js";
import { send } from "../../sell/teach/bridge.js";
import { pageGap, cardsUrl, matchReading, typedCards } from "../cards.js";

/** @typedef {{ id: string, name: string, pick: string, rows: { size: string, count: any }[] }} Ask
 *   pick: "" (skipped) | "none" (no cards) | "typed" (rows) | "line:<n>" (one of `others`) */

export const cp = reactive({
  /** @type {any} */ job: null,
  /** none (nothing to read) | reading | review (yours to check and save) | saving | next (opening in `left` seconds) | failed | done */
  step: "reading",
  why: "",
  left: 0,
  /** @type {{ id: string, name: string, cards: import("../cards.js").Cards }[]} your uncounted items the page has cards of */
  found: [],
  /** @type {{ id: string, name: string, saved: import("../cards.js").Cards, cards: import("../cards.js").Cards, take: boolean }[]}
   *  your counted items the page has other cards of; take: the page's replace yours */
  changed: [],
  /** @type {{ id: string, name: string, saved: import("../cards.js").Cards, gone: boolean }[]} counted and staying as they
   *  are: the page has the same, or (gone) doesn't have it */
  kept: [],
  /** @type {Ask[]} your items the page has no cards of */ asks: [],
  /** @type {{ name: string, cards: import("../cards.js").Cards }[]} the page's lines that are none of your items */
  others: [],
});

const shownAt = Date.now();
const gap = pageGap();
const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
export const game = () => cp.job?.games[cp.job.at] || null;

/** The place in the reading kept for the next page. -> false when another reading took over (this tab stops). @param {any} patch */
async function keep(patch) {
  const { cardRead: now } = await chrome.storage.local.get("cardRead");
  if (now?.tabId !== cp.job.tabId) {
    cp.step = "none";
    return false;
  }
  Object.assign(cp.job, patch);
  await chrome.storage.local.set({ cardRead: { ...now, ...JSON.parse(JSON.stringify(patch)) } });
  return true;
}

export async function init() {
  const { cardRead } = await chrome.storage.local.get("cardRead");
  cp.job = cardRead || null;
  if (!game()) cp.step = "none";
  else await readPage();
}

/** @param {Record<string, any>} items id -> its new cards @param {string[]} checked the items kept as they were */
async function saveCards(items, checked) {
  const n = Object.keys(items).length;
  if (!n && !checked.length) return;
  await chrome.storage.local.set({
    [`cardsRead:${Date.now()}`]: JSON.parse(
      JSON.stringify({ profile: cp.job.profile, items, checked, at: todayIso() }),
    ),
  });
  await keep({ counted: (cp.job.counted || 0) + n, kept: (cp.job.kept || 0) + checked.length });
}

/** Reads the page you're on; nothing is saved yet. Read again, what you typed and picked stays. */
export async function readPage() {
  cp.step = "reading";
  const r = await send("read");
  if (!r || r.__error || r.state === "notShown") {
    cp.why = r?.__error || "";
    cp.step = "failed";
    return;
  }
  const items = toRaw(game().items);
  const { found, missing, others, changed, same, gone } = matchReading(r, toRaw(game()), todayIso());
  cp.found = items
    .filter((/** @type {any} */ x) => found[x.id])
    .map((/** @type {any} */ x) => ({ id: x.id, name: x.name, cards: found[x.id] }));
  // what you typed stays unless you say so; what BGG said before gives way to what it says now
  const picked = new Map(cp.changed.map((c) => [c.id, c.take]));
  cp.changed = changed.map(({ item: { id, name, saved }, cards }) => ({
    id,
    name,
    saved: /** @type {import("../cards.js").Cards} */ (saved),
    cards,
    take: picked.get(id) ?? saved?.from !== "you",
  }));
  cp.kept = [...same, ...gone].map((x) => ({
    id: x.id,
    name: x.name,
    saved: /** @type {import("../cards.js").Cards} */ (x.saved),
    gone: gone.includes(x),
  }));
  cp.others = others;
  const before = toRaw(cp.asks).filter((a) => !a.pick.startsWith("line:"));
  cp.asks = missing.map(
    (x) => before.find((a) => a.id === x.id) || { id: x.id, name: x.name, pick: "", rows: [{ size: "", count: null }] },
  );
  cp.step = "review";
}

/** What you answered about an item: its cards, or null (skipped, or nothing typed). @param {Ask} a */
function answer(a) {
  if (a.pick === "none") return typedCards([], todayIso());
  if (a.pick.startsWith("line:")) return toRaw(cp.others[Number(a.pick.slice(5))])?.cards || null;
  const typed = a.pick === "typed" ? typedCards(a.rows, todayIso()) : null;
  return typed?.sets.length ? typed : null;
}

/** Your click: what was found and your answers saved, then the next game; what's left without an answer is asked next time. */
export async function saveAndGoOn() {
  cp.step = "saving";
  /** @type {Record<string, any>} */
  const items = Object.fromEntries([...cp.found, ...cp.changed.filter((c) => c.take)].map((f) => [f.id, f.cards]));
  for (const a of cp.asks) {
    const cards = answer(a);
    if (cards) items[a.id] = cards;
  }
  const kept = [...cp.kept, ...cp.changed.filter((c) => !c.take)].map((x) => x.id);
  await saveCards(items, kept);
  await goOn(cp.asks.some((a) => !items[a.id]));
}

/** On to the next game with nothing saved for this one. */
export const skipGame = () => goOn(true);

/** Opens the next game's page, once this one has been open for a person's while. @param {boolean} skipped */
async function goOn(skipped) {
  const { id } = game();
  const rest = (cp.job.skipped || []).filter((/** @type {string} */ x) => x !== id);
  if (!(await keep({ at: cp.job.at + 1, skipped: skipped ? [...rest, id] : rest }))) return;
  if (!game()) {
    cp.step = "done";
    return;
  }
  cp.step = "next";
  while ((cp.left = Math.max(0, Math.ceil(gap - (Date.now() - shownAt) / 1000)))) await wait(500);
  openPage();
}

/** The current game's page (again). */
export const openPage = () => chrome.runtime.sendMessage({ type: "navigate", url: cardsUrl(game()) });
