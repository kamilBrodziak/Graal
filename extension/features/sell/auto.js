// @ts-check
// What an offer has by itself from your collection, kept up to date until it sells: the game's facts (`about`), each
// item's language (your copy's edition), the sleeves on the cards and how much it was played (`played`, `plays`).
// What you changed yourself is noted in `offer.typed` ({ players: true, "lang:i1": true, sleeves: true, played: true,
// plays: true }) and never written over; without its note it follows the collection again (`untype`).
import { langCodes } from "../games/bgg-xml.js";
import { aboutGame, offerSleeves } from "./offers.js";
import { soldOut } from "./stock.js";
import { parse, varsIn } from "../templates/engine/syntax.js";

/** The facts that follow the collection (`about`). */
export const FACT_IDS = ["blurb", "players", "playtime", "age", "year", "publisher", "bggUrl"];

/** What an offer says about plays: their number, "a few times", new in shrink, nothing ("" : not known yet). */
export const PLAYED = ["exact", "rough", "new", "none"];

/** The offer types that say how much they were played. @param {any} offer */
export const hasPlays = (offer) => ["game", "expansion"].includes(offer?.type || "game");

/** Your copy's edition (an owned one first), or null. @param {any} it a bgg.json item */
export function editionOf(it) {
  const copies = [...(it?.copies || [])].sort((a, b) => Number(!!b.status?.own) - Number(!!a.status?.own));
  return copies.find((c) => c.edition)?.edition || null;
}

/** "PL", "EN/PL": your edition's language, or "". @param {any} it */
export const editionLang = (it) =>
  langCodes((editionOf(it)?.langs || []).join(","))
    .map((x) => x.toUpperCase())
    .join("/");

/** The offer's thing in the collection that its facts and plays are of: an expansion offer's expansion, else the game. @param {any} offer @param {any} db */
function subjectOf(offer, db) {
  if (offer.type !== "expansion") return db.items[offer.bggId] || null;
  const ref = (offer.items || []).find((/** @type {any} */ x) => x.kind === "expansion")?.ref;
  return (ref && db.items[ref]) || null;
}

/**
 * What the collection says of an offer: { about, langs: { item id: "PL" }, sleeves (null: the offer lists nothing of
 * your collection), plays (0: none logged) }.
 * @param {any} offer @param {any} db bgg.json's data @param {any[]} products Settings › Materials
 */
export function autoOf(offer, db, products) {
  const game = db.items[offer.bggId];
  const subject = subjectOf(offer, db);
  /** @type {Record<string, string>} */
  const about = {};
  // an expansion's own facts, the base game's where it has none
  for (const it of [game, subject]) {
    const publisher = editionOf(it)?.publishers?.[0];
    for (const [k, v] of Object.entries({ ...aboutGame(it), ...(publisher ? { publisher } : {}) })) if (v) about[k] = v;
  }
  const things = (offer.items || []).filter((/** @type {any} */ x) => ["game", "expansion"].includes(x.kind));
  const found = things
    .map((/** @type {any} */ x) => ({ id: x.id, it: x.ref && (db.items[x.ref] || db.extras?.[x.ref]) }))
    .filter((/** @type {any} */ x) => x.it);
  return {
    about,
    langs: Object.fromEntries(found.map((/** @type {any} */ x) => [x.id, editionLang(x.it)])),
    sleeves:
      hasPlays(offer) && found.length
        ? offerSleeves(
            found.map((/** @type {any} */ x) => x.it),
            products,
          )
        : null,
    plays: hasPlays(offer) ? Number(subject?.numplays) || 0 : 0,
  };
}

const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b);

/** An offer from before `typed`: what differs from the collection was typed; its ticks on plays become `played`. @param {any} offer @param {any} auto @param {any} db */
function noteTyped(offer, auto, db) {
  /** @type {Record<string, boolean>} */
  const typed = (offer.typed = {});
  // copied when the offer was made, the publisher then being the game's first one
  const copied = [aboutGame(db.items[offer.bggId]), aboutGame(subjectOf(offer, db))].map((x) => x.publisher);
  for (const k of FACT_IDS) {
    const v = offer.about?.[k];
    if (v && v !== auto.about[k] && !(k === "publisher" && copied.includes(v))) typed[k] = true;
  }
  for (const it of offer.items || []) if (it.lang && it.lang !== auto.langs[it.id]) typed[`lang:${it.id}`] = true;
  if (offer.sleeves?.length && !same(offer.sleeves, auto.sleeves)) typed.sleeves = true;
  const { condition_shrink: shrink, condition_played: played, ...inputs } = offer.inputs || {};
  if (hasPlays(offer) || shrink) {
    if (shrink) offer.played = "new";
    else if (typeof played === "boolean") offer.played = played ? "rough" : "none";
    if (offer.played) typed.played = true;
  }
  offer.inputs = inputs;
}

/**
 * Brings an offer up to date with the collection, in place: everything you didn't type yourself. One sold out stays as
 * it was sold; what the collection doesn't know leaves the offer as it is.
 * @param {any} offer @param {any} db @param {any[]} products -> whether it changed
 */
export function refreshOffer(offer, db, products) {
  if (!offer || (soldOut(offer) && offer.typed)) return false;
  const before = JSON.stringify(offer);
  const auto = autoOf(offer, db, products);
  if (!offer.typed) noteTyped(offer, auto, db);
  if (soldOut(offer)) return before !== JSON.stringify(offer);
  const typed = offer.typed;
  offer.about ||= {};
  for (const k of FACT_IDS) if (!typed[k] && auto.about[k]) offer.about[k] = auto.about[k];
  for (const it of offer.items || []) if (!typed[`lang:${it.id}`] && auto.langs[it.id]) it.lang = auto.langs[it.id];
  if (!typed.sleeves && auto.sleeves && !same(offer.sleeves, auto.sleeves)) offer.sleeves = auto.sleeves;
  if (!typed.plays) offer.plays = auto.plays;
  // plays logged are said by their number; none logged says nothing: maybe just not logged
  if (!typed.played) offer.played = hasPlays(offer) && offer.plays > 0 ? "exact" : "";
  return before !== JSON.stringify(offer);
}

/** You changed it yourself: the collection doesn't write over it. @param {any} offer @param {string} key */
export function type(offer, key) {
  (offer.typed ||= {})[key] = true;
}

/** Back to what the collection says. @param {any} offer @param {string[]} keys @param {any} db @param {any[]} products */
export function untype(offer, keys, db, products) {
  for (const k of keys) delete offer.typed?.[k];
  refreshOffer(offer, db, products);
}

/**
 * What a new offer takes from your latest one: the inputs of the template's payment and delivery sections (bank transfer,
 * personal pickup and its city…) as you set them there. @param {any} last @param {any} template
 */
export function usualInputs(last, template) {
  const reads = new Set(
    (template?.sections || [])
      .map((/** @type {any} */ s) => ({ id: s.id, vars: varsIn(parse(s.text || "")) }))
      .filter((/** @type {any} */ s) => s.id === "payment" || s.vars.includes("deliveries"))
      .flatMap((/** @type {any} */ s) => s.vars),
  );
  return Object.fromEntries(Object.entries(last?.inputs || {}).filter(([id]) => reads.has(id)));
}

/** Plays in words, in a language: "once", "4 times"; "1 partia", "2 partie", "5 partii"; another language: "4×". @param {number} n @param {string} lang */
export function timesPlayed(n, lang) {
  if (lang === "pl")
    return `${n} ${{ one: "partia", few: "partie" }[new Intl.PluralRules("pl").select(n)] || "partii"}`;
  if (lang === "en") return n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
  return `${n}×`;
}
