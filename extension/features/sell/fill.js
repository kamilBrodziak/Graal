// @ts-check
// Putting an offer up on a sale portal: what a fill types or picks in each field of the portal's taught form
// (teaching.js), screen by screen. The app makes the job (sell-data.js startFill: the offer as that portal gets it),
// the fill panel (fill/, on the portal's page) goes through it with the teaching page script (page/teach.js), which
// never presses the form's final button: you check the form and publish it yourself.
import { chooseOption } from "./facts.js";
import { TEACH_FIELDS } from "./teaching.js";

/** Words of a condition's options: new (in shrink), used. */
const NEW_RE = /^\W*(nowe|nowy|nowa|new|brand new|neu)\b/i;
const USED_RE = /(używ|uzyw|used|gebraucht)/i;
/** Words of an exchange-only choice (OLX's "Zamienię"): never picked – you sell, a swap is a note in the text. */
const SWAP_RE = /(zamian|zamieni|exchange|swap|trade|tausch)/i;

/**
 * The job a fill panel works through. `offer`: the offer as the portal gets it – { title, text, format, price (a
 * number in the portal's currency, or null), isNew, facts (facts.js gameFacts; empty for an insert or accessories),
 * type (the offer's type: the category taught for it) }.
 * @param {{ id: string, name: string, url: string, listingUrl?: string, taught: any }} portal
 * @param {{ title: string, text: string, format: string, price: number | null, isNew: boolean, facts: any, type?: string }} offer
 * @param {{ offerId: string, photos: number, lang: string, at?: string }} opts
 */
export function fillJob(portal, offer, { offerId, photos, lang, at = new Date().toISOString() }) {
  const t = portal.taught;
  return {
    at,
    lang,
    offerId,
    portal: { id: portal.id, name: portal.name, url: t.url || portal.url, listingUrl: portal.listingUrl || "" },
    screens: t.screens,
    startOver: t.startOver || null,
    final: t.final || null,
    offer,
    photos,
    // where the fill is: the screen it's on (the panel comes back on each page), whether it started over
    screen: 0,
    startedOver: false,
  };
}

/** A choice's option matching `re` among the field's options (taught with it), or "". @param {any} f @param {RegExp} re */
const optionLike = (f, re) => (f.options || []).find((/** @type {string} */ o) => re.test(o)) || "";

/**
 * What a fill puts in a field: { value } (typed, or chosen by its text), { files: true } (the offer's photos),
 * { check: true } (a checkbox switched on) or { skip } – why it's left as it is ("noValue": nothing to put there,
 * "noOptions": a game fact's field taught without its options, "noPhotos").
 * @param {any} f a taught field @param {ReturnType<typeof fillJob>} job
 * @returns {{ value?: string, files?: boolean, check?: boolean, skip?: string }}
 */
export function valueFor(f, job) {
  const o = job.offer;
  const known = TEACH_FIELDS.find((t) => t.id === f.id);
  if (!known) {
    // your own field: a checkbox is switched on, any other gets its answer
    if (f.control === "check") return { check: true };
    return f.answer ? { value: f.answer } : { skip: "noValue" };
  }
  if (known.fact) {
    if (!f.options?.length) return f.answer ? { value: f.answer } : { skip: "noOptions" };
    const v = chooseOption(f.id, o.facts, f.options) || f.answer;
    return v ? { value: v } : { skip: "noValue" };
  }
  switch (f.id) {
    case "title":
      return o.title ? { value: o.title } : { skip: "noValue" };
    case "description":
      return o.text ? { value: o.text } : { skip: "noValue" };
    case "price":
      return o.price !== null && o.price !== undefined ? { value: String(o.price) } : { skip: "noValue" };
    case "photos":
      return job.photos ? { files: true } : { skip: "noPhotos" };
    case "category": {
      // the category taught for the offer's type (an insert may go in another one than a game), else the one
      const v = f.answers?.[o.type || "game"] || f.answer;
      return v ? { value: v } : { skip: "noValue" };
    }
    case "condition": {
      const v = optionLike(f, o.isNew ? NEW_RE : USED_RE) || f.answer;
      return v ? { value: v } : { skip: "noValue" };
    }
    case "exchange": {
      const v =
        f.answer && !SWAP_RE.test(f.answer)
          ? f.answer
          : (f.options || []).find((/** @type {string} */ x) => !SWAP_RE.test(x));
      return v ? { value: v } : { skip: "noValue" };
    }
    default:
      return f.answer ? { value: f.answer } : { skip: "noValue" };
  }
}

/**
 * Whether an address is the listing a fill made (the portal's `listingUrl` pattern: its "your offer" page), so
 * the offer records it. @param {string} url @param {string} pattern
 */
export function isListing(url, pattern) {
  if (!pattern || !url) return false;
  try {
    return new RegExp(pattern, "i").test(url);
  } catch {
    return false;
  }
}
