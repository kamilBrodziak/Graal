// An offer's Description sections (the sell offer template's, for its type of offer): what each one reads of the
// template's inputs (the ticks, the delivery prices, your own variables – each shown on the first section reading it),
// and picking one (the preview outlines it; from the rail or the preview the form scrolls to it).
import { sellTemplate } from "../../app/state.js";
import { ownSection } from "../templates/sections.js";
import { parse, varsIn } from "../templates/engine/syntax.js";
import { deepAll } from "../../core/ui/marks.js";
import { sv } from "./sell-data.js";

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
