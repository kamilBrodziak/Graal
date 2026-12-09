// @ts-check
// A game's facts (BGG details in bgg.json: players, play time, age, publishers, categories) matched to a sale portal's
// own options – OLX's "Liczba graczy: 2-4 graczy", "Czas gry: 60-90 minut", "Wiek: 12+", "Wydawca: Rebel", "Rodzaj:
// Gry strategiczne i ekonomiczne". The options are what teaching read off the portal's form; the words options use
// ("do 30", "powyżej 90", "4 i więcej", "Inny") are facts.json's.
import WORDS from "./facts.json" with { type: "json" };

/** The facts a portal's form can ask for, in the teaching panel's order. */
export const FACTS = ["players", "playtime", "age", "publisher", "gameType"];

/**
 * The facts of a game from bgg.json. @param {any} it a bgg.json item
 * -> { players: [min, max] | null, playtime: [min, max] | null, age: number | null, publishers: string[], categories: string[] }
 */
export function gameFacts(it) {
  const range = (/** @type {any} */ a, /** @type {any} */ b) => {
    const lo = Number(a) || Number(b) || 0;
    const hi = Number(b) || Number(a) || 0;
    return lo || hi ? /** @type {[number, number]} */ ([Math.min(lo, hi), Math.max(lo, hi)]) : null;
  };
  return {
    players: range(it?.minPlayers, it?.maxPlayers),
    playtime: range(it?.minPlayTime, it?.maxPlayTime),
    age: Number(it?.minAge) || null,
    publishers: it?.publishers || [],
    categories: it?.categories || [],
  };
}

const low = (/** @type {string} */ s) =>
  String(s || "")
    .toLowerCase()
    .trim();
const has = (/** @type {string} */ text, /** @type {string[]} */ words) => words.some((w) => low(text).includes(w));
/** The "other" option ("Inny", "Other"), or null. @param {string[]} options */
export const otherOption = (options) =>
  options.find((o) =>
    WORDS.other.includes(
      low(o)
        .replace(/[^\p{L} ]/gu, "")
        .trim(),
    ),
  ) || null;

/**
 * The numbers an option stands for: "2-4 graczy" [2, 4], "12+" [12, ∞], "Do 30 minut" [0, 30], "Powyżej 90 minut"
 * [90, ∞], "1 gracz (solo)" [1, 1]; null without a number. @param {string} option -> [number, number] | null
 */
export function optionRange(option) {
  const t = low(option);
  const m = t.match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (m) return [Number(m[1]), Number(m[2])];
  const n = t.match(/\d+/);
  if (!n) return null;
  const v = Number(n[0]);
  if (has(t, WORDS.orMore)) return [v, Infinity];
  if (has(t.slice(0, n.index), WORDS.over)) return [v, Infinity];
  if (has(t.slice(0, n.index), WORDS.upTo)) return [0, v];
  return [v, v];
}

/**
 * The option a range of the game's falls in best: the same range, else the one sharing most of it (whole numbers),
 * the narrower on a tie. @param {[number, number]} want @param {string[]} options
 */
function bestRange(want, options) {
  let best = null;
  let score = -1;
  for (const o of options) {
    const r = optionRange(o);
    if (!r) continue;
    if (r[0] === want[0] && r[1] === want[1]) return o;
    const shared = Math.min(r[1], want[1]) - Math.max(r[0], want[0]) + 1;
    if (shared <= 0) continue;
    // the narrower option on a tie (2-4 before "4 i więcej" for 4 players)
    const s = shared - Math.min(r[1] - r[0], 1000) / 10000;
    if (s > score) [best, score] = [o, s];
  }
  return best;
}

/**
 * The portal's option for one of a game's facts, or null (none fits: the field's own answer, else "other").
 * @param {string} fact one of FACTS @param {ReturnType<typeof gameFacts>} facts @param {string[]} options
 * @returns {string | null}
 */
export function chooseOption(fact, facts, options) {
  const opts = (options || []).filter(Boolean);
  if (!opts.length) return null;
  if (fact === "players" || fact === "playtime") {
    const r = facts[fact];
    return r ? bestRange(r, opts) || otherOption(opts) : null;
  }
  if (fact === "age") {
    if (!facts.age) return null;
    // the highest "N+" the game's age reaches (13 -> 12+)
    let best = null;
    for (const o of opts) {
      const r = optionRange(o);
      if (r && r[0] <= facts.age && (r[1] === Infinity || r[1] >= facts.age) && (!best || r[0] > best.r[0]))
        best = { o, r };
    }
    return best?.o || otherOption(opts);
  }
  if (fact === "publisher") {
    const word = (/** @type {string} */ a, /** @type {string} */ b) =>
      new RegExp(`(^|[^\\p{L}\\p{N}])${esc(a)}([^\\p{L}\\p{N}]|$)`, "iu").test(b);
    const found = opts.filter((o) => !otherOption([o]) && facts.publishers.some((p) => word(low(o), low(p))));
    if (!found.length) return facts.publishers.length ? otherOption(opts) : null;
    // BGG lists every edition's publisher: a Polish one first
    return WORDS.publishers.map((w) => found.find((o) => low(o) === w)).find(Boolean) || found[0];
  }
  if (fact === "gameType") {
    for (const c of facts.categories) {
      const words = /** @type {Record<string, string[]>} */ (WORDS.types)[c];
      const o = words && opts.find((x) => has(x, words));
      if (o) return o;
    }
    return null;
  }
  return null;
}

const esc = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
