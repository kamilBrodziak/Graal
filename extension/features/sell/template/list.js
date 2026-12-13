// @ts-check
// Sell templates · the list post template: several offers in one post (the forum's sale topic, a Facebook group) –
// an item per offer still for sale (sold-out ones left out): the game and its price, and under it its expansions,
// upgrades, accessories, insert and the portals it's listed on, each a group with its names (links to the portals)
// under it – with an intro and the texts every offer shares (delivery, payment, exchange) around them.
// Stored and versioned like the offer template (templates/list/vN.json); rendered by render.js (kind "list").
//
// A list post as the renderer takes it (the Sell page will make it from the offers you pick):
//   { offers: [offer (template/samples.js) + listings: { <portal id>: { url, at? } } + sales: [{ at, price? }]],
//     exchange: no|yes|topUp|wishlist, wanted?, vars: {}, sections: { <id>: { off?, text?, items?, custom?, prices? } } }
import { defaultSellTemplate, DEFAULT_STYLE } from "./defaults.js";

/** The section kinds a list post has. */
export const LIST_KINDS = ["offers", "text", "list", "delivery", "payment", "exchange"];
/** Its title pattern, and the short one used when a portal's title limit is near. */
export const LIST_TITLES = ["titleList"];
export const LIST_TITLE_PARTS = ["titleListShort"];
/** The automatic variables a list post fills in (besides your own). */
export const LIST_VARS = ["games", "count"];
/** The variables of an offer's line (the Offers section's formats). */
export const LINE_VARS = ["game", "title", "items", "total", "sum", "url"];

/** The groups under an offer's game, in order: the section field with the group's heading. */
export const OFFER_GROUPS = ["groupExpansions", "groupUpgrades", "groupAccessories", "groupInsert", "groupPortals"];

/** The Offers section's texts as the default template has them (English, with Polish translations). */
export function offersSection() {
  return {
    id: "offers",
    kind: "offers",
    heading: "For sale",
    icon: "🎲",
    itemFormat: "**{{game}}** – {{total}}",
    groupExpansions: "Expansions:",
    groupUpgrades: "Upgrades:",
    groupAccessories: "Accessories:",
    groupInsert: "Insert:",
    groupPortals: "Listed on:",
    linkFormat: "[{{portal}}]({{url}})",
    ...pl({
      heading: "Na sprzedaż",
      groupExpansions: "Dodatki:",
      groupUpgrades: "Ulepszenia:",
      groupAccessories: "Akcesoria:",
      groupInsert: "Insert:",
      groupPortals: "Wystawione na:",
    }),
  };
}

/**
 * A list post template saved before the Offers section had its groups (a line per offer, links in it): its offers
 * sections get the groups and the default item, as the default template has them. Changes it in place.
 * @param {any} t -> whether it changed
 */
export function upgradeListTemplate(t) {
  let changed = false;
  for (const sec of t?.sections || []) {
    if (sec.kind !== "offers" || "groupPortals" in sec) continue;
    const fresh = offersSection();
    for (const f of [...OFFER_GROUPS, "itemFormat", "linkFormat"]) sec[f] = fresh[f];
    for (const f of ["linksFormat", "linkSeparator", "soldFormat"]) delete sec[f];
    const pl = (sec.i18n ||= {}).pl || (sec.i18n.pl = {});
    for (const [k, v] of Object.entries(fresh.i18n.pl)) if (k !== "heading") pl[k] = v;
    delete pl.soldFormat;
    changed = true;
  }
  return changed;
}

const pl = (o) => ({ i18n: { pl: o } });

/** The default list post template (English, with Polish translations). */
export function defaultListTemplate() {
  const offer = defaultSellTemplate();
  const shared = ["delivery", "payment", "exchange"].map((id) => offer.sections.find((s) => s.id === id));
  return {
    version: 1,
    kind: "list",
    savedAt: new Date().toISOString(),
    titleList: "Selling: {{games}}",
    titleListShort: "Games for sale ({{count}})",
    langSeparator: offer.langSeparator,
    style: { ...DEFAULT_STYLE },
    portals: {},
    ...pl({ titleList: "Sprzedam: {{games}}", titleListShort: "Sprzedam gry ({{count}})" }),
    vars: offer.vars,
    sections: [
      {
        id: "intro",
        kind: "text",
        heading: "",
        icon: "",
        text: "Games from my collection for sale. Each one is also listed on the portals linked under it.",
        ...pl({
          text: "Sprzedam gry z mojej kolekcji. Każda jest też wystawiona na portalach podlinkowanych pod nią.",
        }),
      },
      offersSection(),
      ...shared,
      {
        id: "closing",
        kind: "text",
        heading: "",
        icon: "",
        text: "Taking several? Ask for a better price. Questions? Send me a message.",
        ...pl({ text: "Bierzesz kilka? Zapytaj o lepszą cenę. Pytania? Napisz do mnie." }),
      },
    ],
  };
}
