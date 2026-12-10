// @ts-check
// Sell offer templates · the section kinds (what each one's texts are), the offer types, text styles for portals
// without formatting, and the default template (English, with Polish translations).

/** What an offer can be: a game (with whatever comes with it), accessories / upgrades only, or inserts only. */
export const OFFER_TYPES = ["game", "accessories", "insert"];
/** The title pattern of each offer type (a field of the template, translatable; a portal may have its own). */
export const TITLE_FIELDS = { game: "titleGame", accessories: "titleAccessories", insert: "titleInsert" };
/** The parts the title patterns' {{expansions}}, {{insert}} and {{sleeves}} are made of. */
export const TITLE_PARTS = [
  "titleExpansions",
  "titleExpansionsShort",
  "titleAllIn",
  "titleWithInsert",
  "titleWithSleeves",
];

export const SELL_KINDS = [
  "contents",
  "condition",
  "sleeves",
  "insert",
  "about",
  "price",
  "delivery",
  "payment",
  "exchange",
  "text",
  "list",
];

/** Each kind's own texts (translatable fields on the section), in the order the editor shows them. */
export const KIND_FIELDS = {
  text: ["text"],
  contents: [
    "itemFormat",
    "langFormat",
    "noteFormat",
    "priceFormat",
    "groupExpansions",
    "groupUpgrades",
    "groupAccessories",
    "allIn",
    "setOnly",
    "split",
  ],
  sleeves: ["itemFormat", "note"],
  insert: ["itemFormat", "linkFormat", "note"],
  price: ["totalFormat", "bundle", "negotiable"],
  delivery: ["priceFormat"],
  exchange: ["textNo", "textYes", "textTopUp", "textWishlist", "wantedFormat"],
  // the list post template's item per offer and the groups under it (template/list.js)
  offers: [
    "itemFormat",
    "groupExpansions",
    "groupUpgrades",
    "groupAccessories",
    "groupInsert",
    "groupPortals",
    "linkFormat",
  ],
};
/** The kinds made of items: phrases ticked per offer (list, condition, payment), lines (about) or methods (delivery). */
export const ITEM_KINDS = ["list", "condition", "about", "delivery", "payment"];
/** Fields that hold several lines (a textarea). */
export const MULTILINE = ["text", "note"];

/** How a delivery method shows on a portal that handles delivery itself. */
export const CONTROLLED_RULES = ["keep", "noPrice", "drop"];
/** What an offer says about exchanges, and the template field with its words. */
export const EXCHANGE_MODES = { no: "textNo", yes: "textYes", topUp: "textTopUp", wishlist: "textWishlist" };

/** Text styles for portals that take plain text: how headings and list items look. */
export const HEADING_STYLES = ["upper", "plain", "line"];
export const BULLETS = ["•", "–", "▸", "✔", "★"];
export const DEFAULT_STYLE = { headings: "upper", icons: true, bullet: "•" };

/** The automatic variables an offer fills in (besides your own): the template's Variables tab lists them. */
export const OFFER_VARS = [
  "game",
  "items",
  "total",
  "players",
  "playtime",
  "age",
  "year",
  "designer",
  "publisher",
  "bggUrl",
  "blurb",
];

/** A new section of this kind, as the template page adds it. @param {string} kind @param {string} id */
export function newSellSection(kind, id) {
  const base = { id, kind, heading: "New section", icon: "" };
  const fresh = {
    text: { text: "" },
    list: { items: [{ id: "item1", text: "", on: true }] },
    condition: { heading: "Condition", items: [{ id: "item1", text: "", on: true }] },
    payment: { heading: "Payment", items: [{ id: "item1", text: "", on: true }] },
    about: { heading: "About the game", items: [{ id: "line1", text: "" }] },
    delivery: {
      heading: "Delivery",
      priceFormat: "{{method}} – {{price}}",
      items: [{ id: "method1", text: "", price: "", places: [], on: true, controlled: "keep" }],
    },
    contents: { heading: "What's included", itemFormat: "**{{name}}**{{lang?}}{{note?}}{{price?}}" },
    sleeves: { heading: "Sleeves", itemFormat: "{{count}}× {{brand}} {{size}}, {{thickness?}}" },
    insert: { heading: "Insert", itemFormat: "**{{name}}**" },
    price: { heading: "Price", totalFormat: "**{{total}}**" },
    exchange: { heading: "Exchange", textNo: "", textYes: "", textTopUp: "", textWishlist: "" },
    offers: {
      heading: "For sale",
      itemFormat: "**{{game}}** – {{total}}",
      groupExpansions: "Expansions:",
      groupUpgrades: "Upgrades:",
      groupAccessories: "Accessories:",
      groupInsert: "Insert:",
      groupPortals: "Listed on:",
      linkFormat: "[{{portal}}]({{url}})",
    },
  };
  return { ...base, ...(fresh[kind] || {}) };
}

/** A section id not used yet in the template ("section5"). @param {any} template */
export function freeSellId(template) {
  const ids = new Set(template.sections.map((s) => s.id));
  let n = template.sections.length + 1;
  while (ids.has(`section${n}`)) n++;
  return `section${n}`;
}

/** An item id not used yet in a section ("item3"). @param {any} sec @param {string} [prefix] */
export function freeItemId(sec, prefix = "item") {
  const ids = new Set((sec.items || []).map((x) => x.id));
  let n = (sec.items || []).length + 1;
  while (ids.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

const pl = (o) => ({ i18n: { pl: o } });

export function defaultSellTemplate() {
  return {
    version: 1,
    kind: "sell",
    savedAt: new Date().toISOString(),
    titleGame: "{{game}}{{expansions}}{{insert}}{{sleeves}}",
    titleAccessories: "{{items}} – {{game}}",
    titleInsert: "Insert / organizer for {{game}}",
    titleExpansions: " + {{names}}",
    titleExpansionsShort: " + {{n}} exp.",
    titleAllIn: " ALL IN",
    titleWithInsert: " + insert",
    titleWithSleeves: " + sleeves",
    langSeparator: "— {{lang}} —",
    style: { ...DEFAULT_STYLE },
    portals: {},
    ...pl({
      titleAccessories: "{{items}} – {{game}}",
      titleInsert: "Insert / organizer do {{game}}",
      titleExpansions: " + {{names}}",
      titleExpansionsShort: " + {{n}} dodatki",
      titleWithInsert: " + insert",
      titleWithSleeves: " + koszulki",
    }),
    vars: [
      { id: "city", label: "Your city", default: "" },
      { id: "wishlistUrl", label: "Your BGG wishlist link", default: "" },
      { id: "nick", label: "Your nick", default: "" },
    ],
    sections: [
      {
        id: "contents",
        kind: "contents",
        heading: "What's included",
        icon: "📦",
        itemFormat: "**{{name}}**{{lang?}}{{note?}}{{price?}}",
        langFormat: " ({{lang}})",
        noteFormat: " – {{note}}",
        priceFormat: " – {{price}}",
        groupExpansions: "Expansions:",
        groupUpgrades: "Upgrades:",
        groupAccessories: "Accessories:",
        allIn: "ALL IN – everything released for the game",
        setOnly: "Sold only as a set.",
        split: "Items can be bought separately.",
        ...pl({
          heading: "W zestawie",
          groupExpansions: "Dodatki:",
          groupUpgrades: "Ulepszenia:",
          groupAccessories: "Akcesoria:",
          allIn: "ALL IN – wszystko, co wyszło do gry",
          setOnly: "Sprzedaję tylko w całości.",
          split: "Możliwa sprzedaż osobno.",
        }),
      },
      {
        id: "condition",
        kind: "condition",
        heading: "Condition",
        icon: "✨",
        ...pl({ heading: "Stan" }),
        items: [
          { id: "shrink", text: "New, still in shrink", on: false, ...pl({ text: "Nowa, w folii" }) },
          {
            id: "played",
            text: "Played a few times, in very good condition",
            on: true,
            ...pl({ text: "Kilka partii, stan bardzo dobry" }),
          },
          {
            id: "sleeved",
            text: "Cards sleeved since the first game",
            on: true,
            ...pl({ text: "Karty w koszulkach od pierwszej partii" }),
          },
          {
            id: "complete",
            text: "Complete, components counted",
            on: true,
            ...pl({ text: "Komplet, elementy przeliczone" }),
          },
          { id: "smokeFree", text: "Smoke-free home", on: false, ...pl({ text: "Dom bez dymu papierosowego" }) },
          { id: "petFree", text: "Pet-free home", on: false, ...pl({ text: "Dom bez zwierząt" }) },
        ],
      },
      {
        id: "sleeves",
        kind: "sleeves",
        heading: "Sleeves",
        icon: "🃏",
        itemFormat: "{{count}}× {{brand}} {{size}}, {{thickness?}}",
        note: "",
        ...pl({ heading: "Koszulki" }),
      },
      {
        id: "insert",
        kind: "insert",
        heading: "Insert",
        icon: "🖨️",
        itemFormat: "**{{name}}** – printed in {{material}}",
        linkFormat: "Model: {{url}}",
        note: "Everything fits in the box, sleeved cards included.",
        ...pl({
          itemFormat: "**{{name}}** – wydrukowany z {{material}}",
          note: "Wszystko mieści się w pudełku, także karty w koszulkach.",
        }),
      },
      {
        id: "about",
        kind: "about",
        heading: "About the game",
        icon: "🎲",
        ...pl({ heading: "O grze" }),
        items: [
          { id: "blurb", text: "{{blurb}}" },
          {
            id: "facts",
            text: "👥 {{players}} players · ⏱ {{playtime}} min · {{age}}+",
            ...pl({ text: "👥 {{players}} graczy · ⏱ {{playtime}} min · {{age}}+" }),
          },
          { id: "bgg", text: "BoardGameGeek: {{bggUrl}}" },
        ],
      },
      {
        id: "price",
        kind: "price",
        heading: "Price",
        icon: "💰",
        totalFormat: "**{{total}}**",
        bundle: "Together {{total}} – separately {{sum}}.",
        negotiable: "Price negotiable.",
        ...pl({ heading: "Cena", bundle: "Razem {{total}} – osobno {{sum}}.", negotiable: "Cena do negocjacji." }),
      },
      {
        id: "delivery",
        kind: "delivery",
        heading: "Delivery",
        icon: "🚚",
        priceFormat: "{{method}} – {{price}}",
        ...pl({ heading: "Wysyłka i odbiór" }),
        items: [
          {
            id: "inpost",
            text: "InPost parcel locker",
            price: "",
            places: [],
            on: true,
            controlled: "drop",
            ...pl({ text: "Paczkomat InPost" }),
          },
          {
            id: "courier",
            text: "Courier",
            price: "",
            places: [],
            on: false,
            controlled: "drop",
            ...pl({ text: "Kurier" }),
          },
          {
            id: "pickup",
            text: "Personal pickup",
            price: "",
            places: ["{{city}}"],
            on: true,
            controlled: "keep",
            ...pl({ text: "Odbiór osobisty" }),
          },
        ],
      },
      {
        id: "payment",
        kind: "payment",
        heading: "Payment",
        icon: "💳",
        ...pl({ heading: "Płatność" }),
        items: [
          { id: "transfer", text: "Bank transfer", on: true, ...pl({ text: "Przelew" }) },
          { id: "blik", text: "BLIK", on: true },
          { id: "cash", text: "Cash on pickup", on: true, ...pl({ text: "Gotówka przy odbiorze" }) },
        ],
      },
      {
        id: "exchange",
        kind: "exchange",
        heading: "Exchange",
        icon: "🔄",
        textNo: "No exchanges.",
        textYes: "Open to exchanges – make me an offer.",
        textTopUp: "Exchange possible with a cash top-up.",
        textWishlist: "Exchange only for games from my wishlist: {{wishlistUrl}}",
        wantedFormat: "I'm interested in: {{wanted}}",
        ...pl({
          heading: "Wymiana",
          textNo: "Nie wymieniam.",
          textYes: "Chętnie wymienię – zaproponuj.",
          textTopUp: "Możliwa wymiana z dopłatą.",
          textWishlist: "Wymiana tylko na gry z mojej listy życzeń: {{wishlistUrl}}",
          wantedFormat: "Interesują mnie: {{wanted}}",
        }),
      },
      {
        id: "closing",
        kind: "text",
        heading: "",
        icon: "",
        text: "Questions? Send me a message.",
        suggestions: ["Check my other offers too."],
        ...pl({ text: "Pytania? Napisz do mnie.", suggestions: ["Zajrzyj też do moich innych ogłoszeń."] }),
      },
    ],
  };
}
