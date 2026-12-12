// @ts-check
// Replying with a quote ("Odpowiedz z cytatem"): a long quoted post goes into a spoiler inside its quote, so your
// reply doesn't open with a wall of someone else's text (Settings › Features: over how many characters).
import { parse, serialize } from "./tree.js";

/** The least the setting takes (a shorter one would hide nearly every quote). */
export const MIN_QUOTE_SPOILER = 100;

/** A post's text as you read it: its BBCode tags left out. @param {string} bb */
const shownLength = (bb) => bb.replace(/\[\/?[a-z*][^\]]*\]/gi, "").trim().length;

/**
 * The text with each top-level quote longer than `over` characters (its own header – "Jan pisze:" – stays outside)
 * put in a spoiler. A quote already holding just a spoiler is left as it is. -> the text, unchanged when nothing is long.
 * @param {string} text @param {{ over: number, known: Set<string> }} opts
 */
export function spoilerLongQuotes(text, { over, known }) {
  if (!known.has("quote") || !known.has("spoiler") || !(over >= MIN_QUOTE_SPOILER)) return text;
  const nodes = parse(text, { known });
  let changed = false;
  for (const n of nodes) {
    if (n.t !== "tag" || n.name !== "quote") continue;
    const inner = serialize(n.kids);
    const body = inner.replace(/^\s*\n/, "").replace(/\n\s*$/, "");
    if (shownLength(body) <= over || /^\[spoiler[^\]]*\][\s\S]*\[\/spoiler\]$/i.test(body.trim())) continue;
    n.kids = parse(`[spoiler]${body}[/spoiler]`, { known });
    changed = true;
  }
  return changed ? serialize(nodes) : text;
}
