// @ts-check
// An offer's section as you edit it on its Description: its text filled in for a portal and a language (the price, the
// players, how many copies… stay variables, so they follow the offer), and what you typed put where it belongs, the way
// a model's is (models/sections/filled.js): a tick's line gone or back, your own words about the game, how much it was
// played, a carrier left out. Anything else makes the text the offer's own, in the language you typed it in.
import { parse, varsIn } from "../../templates/engine/syntax.js";
import { ownSection } from "../../templates/sections.js";
import { editSection, sectionFilled, linesOf } from "../../models/sections/filled.js";
import { BASE } from "../../../core/lang.js";
import { type } from "../auto.js";

/** What stays a variable in the text: what the offer says elsewhere. */
export const OFFER_KEPT = new Set([
  "game",
  "players",
  "playtime",
  "age",
  "year",
  "designer",
  "publisher",
  "bggUrl",
  "timesPlayed",
  "total",
  "sum",
  "copies",
  "days",
]);

/**
 * Where an offer's text is shown, for models/sections/filled.js. @param {any} template @param {string} site the portal
 * @param {string} lang @param {(offer: any) => any} scopeOf an offer's variables there
 */
export const offerAt = (template, site, lang, scopeOf) => ({
  template,
  ctx: {},
  site,
  // an offer's values are the same in every language
  lang: BASE,
  textLang: lang === (template.lang || BASE) ? "" : lang,
  scopeOf,
  kept: OFFER_KEPT,
});

const key = (/** @type {any} */ l) => `${l.kind}|${l.depth}|${l.bb}`;

/**
 * What you typed in a section, into a copy of the offer. @param {any} offer @param {any} sec @param {string} typed
 * @param {ReturnType<typeof offerAt>} at
 */
export function editOffer(offer, sec, typed, at) {
  if (!ownSection(offer, sec.id))
    for (const guess of [withoutLines, withBlurb]) {
      const m = guess(offer, sec, typed, at);
      const after = m && editSection(m, sec, typed, at);
      if (after && !ownSection(after, sec.id)) return after;
    }
  return editSection(offer, sec, typed, at);
}

/** Lines taken away that aren't ticks: how much it was played, a carrier. */
function withoutLines(
  /** @type {any} */ offer,
  /** @type {any} */ sec,
  /** @type {string} */ typed,
  /** @type {any} */ at,
) {
  const now = new Set(linesOf(parse(typed)).map(key));
  const gone = sectionFilled(offer, sec, at).lines.filter((l) => !now.has(key(l)));
  if (!gone.length) return null;
  const m = structuredClone(offer);
  let any = false;
  for (const l of gone) {
    const item = l.src?.scope.$item;
    if (item?.list === "deliveries") {
      const { id } = l.src.scope[item.as] || {};
      if (!id) continue;
      m.delivery = { ...m.delivery, [id]: { ...m.delivery?.[id], on: false } };
      any = true;
    } else if (l.src && varsIn([l.src.node]).includes("played") && m.played) {
      m.played = "none";
      type(m, "played");
      any = true;
    }
  }
  return any ? m : null;
}

/** Your own words about the game, in place of BGG's. */
function withBlurb(
  /** @type {any} */ offer,
  /** @type {any} */ sec,
  /** @type {string} */ typed,
  /** @type {any} */ at,
) {
  const { blurb } = at.scopeOf(offer);
  if (!blurb) return null;
  const was = sectionFilled(offer, sec, at).lines.map(key);
  const fresh = linesOf(parse(typed)).filter((l) => l.kind === "p" && !was.includes(key(l)));
  if (!fresh.length) return null;
  const m = structuredClone(offer);
  m.about = { ...m.about, blurb: fresh.map((l) => l.bb).join("\n") };
  type(m, "blurb");
  return m;
}
