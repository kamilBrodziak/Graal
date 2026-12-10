// @ts-check
// Sell templates · what differs between the two kinds the sell template page edits: the offer template (one offer
// per post) and the list post template (several offers in one post: template/list.js) – their title fields, the
// pieces titles are made of, the variables a title explains, the section kinds "+ Section" offers, the automatic
// variables, the samples the preview shows and the default template.
import { OFFER_TYPES, TITLE_FIELDS, TITLE_PARTS, SELL_KINDS, OFFER_VARS, defaultSellTemplate } from "./defaults.js";
import { LIST_KINDS, LIST_TITLES, LIST_TITLE_PARTS, LIST_VARS, defaultListTemplate } from "./list.js";
import { SAMPLE_IDS, sampleOffer, sampleList } from "./samples.js";

export const TEMPLATE_KINDS = {
  sell: {
    id: "sell",
    /** the title patterns: { id (the labels' type_<id>), field } */
    titles: OFFER_TYPES.map((type) => ({ id: type, field: TITLE_FIELDS[type] })),
    parts: TITLE_PARTS,
    titleVars: ["game", "expansions", "insert", "sleeves", "items"],
    sections: SELL_KINDS,
    vars: OFFER_VARS,
    samples: SAMPLE_IDS,
    /** @param {string} id */
    sample: (id) => sampleOffer(id),
    fresh: defaultSellTemplate,
  },
  list: {
    id: "list",
    titles: LIST_TITLES.map((field) => ({ id: "list", field })),
    parts: LIST_TITLE_PARTS,
    titleVars: ["games", "count"],
    sections: LIST_KINDS,
    vars: LIST_VARS,
    samples: ["list"],
    sample: () => sampleList(),
    fresh: defaultListTemplate,
  },
};

/** The kinds, in the Templates page's order. */
export const TEMPLATE_KIND_IDS = Object.keys(TEMPLATE_KINDS);

/** What a template's kind is made of (an offer template when it doesn't say). @param {any} template */
export const kindOf = (template) =>
  TEMPLATE_KINDS[/** @type {"sell" | "list"} */ (template?.kind)] || TEMPLATE_KINDS.sell;

/** Every title field of a template's kind: the patterns, their pieces, the line between languages. @param {any} template */
export const titleKeysOf = (template) => {
  const k = kindOf(template);
  return [...k.titles.map((x) => x.field), ...k.parts, "langSeparator"];
};
