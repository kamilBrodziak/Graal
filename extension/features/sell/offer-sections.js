// An offer's Description sections (the sell offer template's, for its type of offer): what each one reads of the
// template's inputs (the ticks, the delivery prices, your own variables – each shown on the first section reading it),
// what's still open before
// the offer goes up, and picking one (the preview outlines it; from the rail or the preview the form scrolls to it).
import { sellTemplate } from "../../app/state.js";
import { ownSection, recordShows } from "../templates/sections.js";
import { FACT_IDS, hasPlays } from "./auto.js";
import { parse, varsIn } from "../templates/engine/syntax.js";
import { deepAll } from "../../core/ui/marks.js";
import { sv, deliveries, placeOf } from "./sell-data.js";
import { sectionFilled } from "../models/sections/filled.js";
import { toRaw } from "../../core/vendor/reactivity.js";
import { BASE } from "../../core/lang.js";

/** Whether a section's text reads a variable (its template's, or this offer's own). */
const reads = (offer, sec, id) =>
  textsOf(sec).some((x) => varsIn(parse(x || "")).includes(id)) ||
  textsOf(ownSection(offer, sec.id) || sec).some((x) => varsIn(parse(x || "")).includes(id));

/** The section that says how much the game was played (its condition), or null. */
export const conditionSection = (offer) => offerSections(offer).find((s) => reads(offer, s, "played")) || null;
/** The section that says how it's sent, or null. */
export const deliverySection = (offer) => offerSections(offer).find((s) => reads(offer, s, "deliveries")) || null;

/** A section's inputs that change what this offer says: a tick only an insert's offer uses isn't one for a game. */
export function usedInputs(offer, sec, at = placeOf(null, BASE)) {
  const o = JSON.parse(JSON.stringify(offer));
  const says = (id, v) => sectionFilled({ ...o, inputs: { ...o.inputs, [id]: v } }, toRaw(sec), at).text;
  return (sectionInputsOf(offer)[sec.id] || []).filter(
    (i) => i.kind !== "yesno" || says(i.id, true) !== says(i.id, false),
  );
}

/** The game's facts a section says (`about`), which you may type over. */
export const factsIn = (offer, sec) => FACT_IDS.filter((id) => reads(offer, sec, id));

/** What's still open before an offer goes up: [{ id, input?, carriers? }]. */
export function offerTodo(offer) {
  const out = [];
  const none = (v) => v === null || v === undefined || v === "";
  if (none(offer.price?.amount)) out.push({ id: "price" });
  if (!offer.photos?.folder) out.push({ id: "photos" });
  const condition = conditionSection(offer);
  if (condition && recordShows(offer, condition)) {
    if (hasPlays(offer) && !offer.played) out.push({ id: "plays" });
    const complete = (sellTemplate("sell").inputs || []).find((i) => i.id === "condition_complete");
    if (complete && hasPlays(offer) && typeof offer.inputs?.[complete.id] !== "boolean")
      out.push({ id: "complete", input: complete });
  }
  const sent = deliverySection(offer);
  const open =
    sent && recordShows(offer, sent)
      ? deliveries(offer).filter((d) => d.on && d.carrier.sizes.length && d.price === null)
      : [];
  if (open.length) out.push({ id: "sizes", carriers: open.map((d) => d.carrier) });
  return out;
}

/** The template's sections for an offer of this type. */
export const offerSections = (offer) => {
  const t = sellTemplate("sell");
  const type = offer?.type || "game";
  return (t?.sections || []).filter((s) => !s.types?.length || s.types.includes(type));
};

/** Every text of a section (its versions in each language and for each portal). */
const textsOf = (src) => [src.text, ...Object.values(src.langs || {}), ...Object.values(src.variants || {})];

/** The inputs each section shows ({sid: [input]}): the ones it reads (this offer's own text when it has one) that no section above shows. */
export function sectionInputsOf(offer) {
  const t = sellTemplate("sell");
  const seen = new Set();
  const out = {};
  for (const sec of offerSections(offer)) {
    const src = ownSection(offer, sec.id) || sec;
    const reads = new Set(
      textsOf(src)
        .flatMap((x) => varsIn(parse(x || "")))
        .map((p) => p.split(".")[0]),
    );
    out[sec.id] = (t?.inputs || []).filter((i) => reads.has(i.id) && !seen.has(i.id));
    out[sec.id].forEach((i) => seen.add(i.id));
  }
  return out;
}

/** Picks a Description section: the preview outlines it; `scroll` also brings it into view in the form. */
export async function pickOfferSection(id, { scroll = false } = {}) {
  sv.sec = id;
  if (sv.otab !== "description") sv.otab = "description";
  if (!scroll) return;
  await Promise.resolve(); // the tab drawn
  deepAll(document, `g-sell-offer-section[data-sid="${CSS.escape(id)}"]`)[0]?.scrollIntoView({
    block: "start",
    behavior: "smooth",
  });
}
