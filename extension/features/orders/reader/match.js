// @ts-check
// Which of your games / expansions / upgrades a shop line is: the shop's name cleaned (rules/names.json), then
// matched against your collection in any language.
import { norm, search } from "../../games/bgg.js";
import { defaultRules } from "./rules.js";
import M from "../rules/matching.json" with { type: "json" };
import N from "../rules/names.json" with { type: "json" };

/**
 * A marketplace title -> the product's name. Amazon: "Plan B Games, Era: Medieval Age, Board Game, Ages 8+…"
 * (parts that describe go, then a publisher first part); "Rebel Gra planszowa 7 Cudów Świata…" (the publisher and
 * "Gra planszowa" go).
 */
export function marketplaceTitle(title, rules = defaultRules()) {
  let t = title;
  let parts = t
    .split(/\s+\|\s+|,\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length >= 3) {
    const kept = parts.filter((x) => !rules.descriptors.test(x));
    if (kept.length < parts.length) {
      parts = kept;
      if (parts.length >= 2 && rules.publishers.test(parts[0]) && !/:/.test(parts[0])) parts.shift();
      if (parts.length) t = parts[0];
    }
  }
  return t.replace(rules.gameKinds, "");
}

/** "Frostpunk: Pionierzy (przedsprzedaż)" -> "Frostpunk: Pionierzy"; "Seti - ulepszone komponenty ENG" -> "Seti - ulepszone komponenty". */
export function cleanName(name, rules = defaultRules()) {
  const W = rules.shopWords.source;
  return marketplaceTitle(String(name || "").trim(), rules)
    .replace(new RegExp(String.raw`\((?:[^)]*(?:${W})[^)]*)\)`, "giu"), " ")
    .replace(new RegExp(String.raw`\s+(?:${W})\s*$`, "iu"), "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const STOP = new Set(M.stopWords.words);
const words = (s) => {
  const all = norm(s)
    .split(" ")
    .filter((w) => w.length > 1);
  const telling = all.filter((w) => !STOP.has(w));
  return new Set(telling.length ? telling : all);
};
/** How many words two names share. */
const shared = (a, b) => {
  const B = words(b);
  return [...words(a)].filter((w) => B.has(w)).length;
};

const LANGUAGES = Object.entries(N.languages).filter(([k]) => !k.startsWith("$"));
const plain = (s) =>
  String(s || "")
    .replace(/[^\p{L}\p{N} ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
/** "ENG", "angielski", "🇬🇧 English" -> "English"; "" for a text that's no language. */
const languageOf = (text) =>
  LANGUAGES.find(([, ways]) => /** @type {string[]} */ (ways).includes(plain(text)))?.[0] || "";
/** A variant with its languages by one name ("polski, Sundrop" -> "Polish, Sundrop"). */
export const variantName = (text) =>
  String(text || "")
    .split(/,\s*/)
    .map((p) => languageOf(p) || p.trim())
    .filter(Boolean)
    .join(", ");
/** The language a shop's name ends with ("SETI: ulepszone komponenty ENG", "Nucleum (edycja polska)"), or "". */
export function languageInName(name) {
  const s = String(name || "").trim();
  const end = s.match(/\(([^()]+)\)\s*$/)?.[1] || s.match(/\s[-–]\s([^-–]+)$/)?.[1] || s.match(/\s([A-Z]{2,3})$/)?.[1];
  return end ? languageOf(end) : "";
}

/**
 * The game whose whole name (any language) is in the line, the longest one: "125 Metalowych Monet do Gry Uczta dla
 * Odyna" -> A Feast for Odin. A one-word name must start an upgrade's line or follow "do gry" (rules/matching.json).
 * -> { g, rest (the line without the name) } or null
 */
function nameInLine(clean, games, rules) {
  const line = ` ${norm(clean)} `;
  const { oneWordLength, before } = M.nameInLine;
  let best = null;
  for (const g of games)
    for (const name of allNames(g)) {
      const n = norm(name);
      if (!n || (best && n.length <= best.n.length)) continue;
      const at = line.indexOf(` ${n} `);
      if (at < 0) continue;
      const lead = before.find((b) => line.slice(0, at + 1).endsWith(` ${norm(b)} `));
      const starts = at === 0 && n.length >= oneWordLength && rules.upgrade.test(clean);
      if (!n.includes(" ") && !lead && !starts) continue;
      best = { g, n, lead };
    }
  if (!best) return null;
  const said = [best.lead && norm(best.lead), best.n].filter(Boolean).join(" ");
  // the same words in the line as it's written: accents, punctuation (norm() has a space for \u0142 too)
  const re = new RegExp(
    said
      .split(" ")
      .map((w) => [...w].map((c) => `${c}[\\u0300-\\u036f]*`).join(""))
      .join("(?:[^\\p{L}\\p{N}]|\\u0142)+"),
    "iu",
  );
  const rest = clean.normalize("NFD").replace(re, " ").normalize("NFC");
  const written = rest.replace(/^[\s:–-]+|[\s:–-]+$/g, "").replace(/\s{2,}/g, " ");
  return { g: best.g, rest: /\p{L}/u.test(written) ? written : "" };
}

/** Nothing beside the game's name but its edition or its state ('Deluxe "Old Camp Edition"', "Stan Idealny"). */
const onlyCondition = (rest, rules) =>
  !norm(rest.replace(/["“”„][^"“”„]*["“”„]/g, " ").replace(new RegExp(rules.conditions.source, "giu"), " "));

/** Share of words in common (0..1). */
export function overlap(a, b) {
  const A = words(a);
  const B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.max(A.size, Math.min(B.size, A.size + 2));
}

/** Share of `name`'s words that are in `text` (0..1). */
function coverage(name, text) {
  const N = words(name);
  if (!N.size) return 0;
  const T = words(text);
  let n = 0;
  for (const w of N) if (T.has(w)) n++;
  return n / N.size;
}

const allNames = (it) => [it.name, ...Object.values(it.names || {}), ...Object.values(it.myNames || {})];
const bestOverlap = (q, it) => Math.max(...allNames(it).map((n) => overlap(q, n)));

/**
 * Candidates for a shop line among your games / expansions (any language) and your own entries.
 * items: BGG entries; extras: your own.
 * -> { name, clean, upgrade, matches: [{ kind: "bgg" | "extra", id, name, local, type, score, label }], baseGuess,
 *   rest (the line without the game's name, when it was found inside it), inside, edition }
 */
export function matchLine(name, items, extras = [], rules = defaultRules()) {
  const clean = cleanName(name, rules);
  const wantsExp = rules.expansion.test(name);
  const expFirst = (it) => (wantsExp && it.type === "expansion" ? M.expansionBoost.score : 0);
  const pool = [
    ...items.map((it) => ({ ...it, kind: "bgg" })),
    ...extras.map((x) => ({ ...x, kind: "extra", type: x.kind })),
  ];
  const label = (it) => allNames(it).join(" | ");
  // search() matches words as substrings: a one- or two-letter word ("Zestaw C") must be a whole word
  const short = norm(clean)
    .split(" ")
    .filter((w) => w && w.length <= 2);
  const tokens = (it) => new Set(norm(label(it)).split(" "));
  const exactOf = (q, score) =>
    // (nothing left of the name: it matches nothing, not everything)
    (norm(q) ? search(pool, q, { limit: 30 }) : [])
      .filter((it) => short.every((w) => tokens(it).has(w)))
      .map((it) => ({ it, score, o: bestOverlap(q, it) }));
  let found = exactOf(clean, 1);
  // "Zamki Burgundii: Big Box": with no exact match, without the edition suffix (a bit less sure)
  const bare = clean
    .replace(new RegExp(String.raw`\s*[:\-–]?\s*(?:${rules.editionSuffixes.source})\s*$`, "iu"), "")
    .trim();
  if (!found.length && bare && bare !== clean) found = exactOf(bare, M.editionSuffixScore.score);
  // most words in common first; on a tie, the item whose own words are all in the line ("Arydia … Kickstarter
  // Englisch NEU" is the game, not "Arydia: … – Epic Hunt")
  const covered = (it) => Math.max(...allNames(it).map((n) => coverage(n, clean)));
  const exact = found
    .sort((a, b) => b.o + expFirst(b.it) - (a.o + expFirst(a.it)) || covered(b.it) - covered(a.it))
    .slice(0, 5);
  const fuzzy = pool
    .map((it) => ({ it, score: bestOverlap(clean, it) }))
    .filter((x) => x.score >= M.fuzzy.score && !exact.some((e) => e.it === x.it))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const games = items.filter((it) => it.type !== "expansion");
  // the game with nothing but its edition or state beside its name ("Gothic … Deluxe "Old Camp Edition"")
  const inLine = nameInLine(clean, games, rules);
  if (inLine && onlyCondition(inLine.rest, rules) && !exact.length) {
    const it = pool.find((x) => x.kind === "bgg" && x.id === inLine.g.id);
    fuzzy.splice(0, fuzzy.length, { it, score: M.editionSuffixScore.score }, ...fuzzy.filter((x) => x.it !== it));
  }
  const matches = [...exact, ...fuzzy].slice(0, 6).map(({ it, score }) => ({
    kind: it.kind,
    id: it.id,
    name: it.name,
    local: Object.values(it.names || {})[0] || "",
    type: it.type,
    score: Math.round(score * 100) / 100,
    label: label(it),
  }));
  // the game it belongs to: the part before " - " or ":" ("Seti - ulepszone komponenty" -> SETI)
  const head = clean.split(/\s+[-–—]\s+|:\s*/)[0];
  const byWords = () =>
    games
      .map((g) => ({
        g,
        // one common word ("Kości Chessex" and a game called "… kości") says nothing, unless it's the whole name
        s: Math.max(
          ...allNames(g).map((n) =>
            shared(head, n) > 1 || words(head).size === 1 || coverage(n, head) === 1 ? overlap(head, n) : 0,
          ),
        ),
      }))
      .filter((x) => x.s >= M.fuzzy.score)
      .sort((a, b) => b.s - a.s)[0]?.g || null;
  const guessed = norm(head) && head !== clean ? search(games, head, { limit: 1 })[0] || byWords() : null;
  const upgrade = rules.upgrade.test(clean);
  // an upgrade whose words are mostly a game's ("Elementy zamienne do Karczmy pod Pękatym Kuflem") is for that game
  const near = upgrade && !guessed && !inLine && matches[0]?.kind === "bgg" ? matches[0] : null;
  const nearGame = near && near.type !== "expansion" && shared(clean, near.label) > 1 ? near : null;
  const baseGuess = guessed || inLine?.g || nearGame;
  return {
    name,
    clean,
    upgrade,
    matches,
    baseGuess: baseGuess ? { id: baseGuess.id, name: baseGuess.name } : null,
    rest: !guessed && inLine ? inLine.rest : "",
    // named somewhere in the line, not as "<game>: <item>": the line may be the game itself
    inside: !guessed && !!inLine,
    edition: !!inLine && rules.conditions.test(inLine.rest),
  };
}
