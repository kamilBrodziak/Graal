// @ts-check
// Which of your games / expansions / upgrades a shop line is: the shop's name cleaned (rules/names.json), then
// matched against your collection in any language.
import { norm, search } from "../../games/bgg.js";
import { defaultRules } from "./rules.js";
import M from "../rules/matching.json" with { type: "json" };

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

const words = (s) =>
  new Set(
    norm(s)
      .split(" ")
      .filter((w) => w.length > 1),
  );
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
 * -> { name, clean, upgrade, matches: [{ kind: "bgg" | "extra", id, name, local, type, score, label }], baseGuess }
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
    search(pool, q, { limit: 30 })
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
  const games = items.filter((it) => it.type !== "expansion");
  const byWords = () =>
    games
      .map((g) => ({
        g,
        s: Math.max(overlap(head, g.name), ...Object.values(g.names || {}).map((n) => overlap(head, n))),
      }))
      .filter((x) => x.s >= M.fuzzy.score)
      .sort((a, b) => b.s - a.s)[0]?.g || null;
  const baseGuess = head && head !== clean ? search(games, head, { limit: 1 })[0] || byWords() : null;
  return {
    name,
    clean,
    upgrade: rules.upgrade.test(clean),
    matches,
    baseGuess: baseGuess ? { id: baseGuess.id, name: baseGuess.name } : null,
  };
}
