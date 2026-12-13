// @ts-check
// Sell offer templates · the section kinds (what each one's texts are), the offer types, text styles for portals
// without formatting, and the default template (English, with Polish translations).

/**
 * What an offer can be: a game (with whatever comes with it), an expansion without its base game, accessories /
 * upgrades only, or an insert only. A section of the template, and an item of one, can be for some of them only
 * (`types`; none: every type).
 */
export const OFFER_TYPES = ["game", "expansion", "accessories", "insert"];
/** The title pattern of each offer type (a field of the template, translatable; a portal may have its own). */
export const TITLE_FIELDS = {
  game: "titleGame",
  expansion: "titleExpansion",
  accessories: "titleAccessories",
  insert: "titleInsert",
};

/** Whether a section (or an item of one) is for an offer of this type: `types` lists them, none = every type. @param {any} x @param {string} [type] */
export const forType = (x, type) => !type || !x?.types?.length || x.types.includes(type);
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
  "stock",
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
  insert: [
    "itemFormat",
    "headingOne",
    "materialFormat",
    "fitsFormat",
    "allInFormat",
    "sleevesFormat",
    "linkFormat",
    "note",
  ],
  stock: ["textCopies", "textUnlimited", "textToOrder", "textToOrderNoDays"],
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
  "copies",
  "days",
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
    insert: { heading: "Insert", itemFormat: "**{{name}}**", fitsFormat: "{{fits}}" },
    stock: {
      heading: "Availability",
      textCopies: "{{copies}} available",
      textUnlimited: "",
      textToOrder: "",
      textToOrderNoDays: "",
    },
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

/** The price on one line: "250 zł together, 290 zł separately, negotiable" (render.js joins them). */
const PRICE_TEXTS = {
  en: { bundle: "together, {{sum}} separately", negotiable: "negotiable" },
  pl: { bundle: "razem, {{sum}} osobno", negotiable: "do negocjacji" },
};
/** The price's texts before it went on one line (sentences of their own): changed to the new ones while unchanged. */
const OLD_PRICE_TEXTS = {
  en: { bundle: "Together {{total}} – separately {{sum}}.", negotiable: "Price negotiable." },
  pl: { bundle: "Razem {{total}} – osobno {{sum}}.", negotiable: "Cena do negocjacji." },
};

/**
 * A price section still with the old default sentences ("Price negotiable.") gets the one-line ones; texts you
 * changed stay. @param {any} t -> whether it changed
 */
function upgradePriceTexts(t) {
  let changed = false;
  for (const sec of t.sections || []) {
    if (sec.kind !== "price") continue;
    for (const lang of ["en", "pl"]) {
      const own = lang === "en" ? sec : sec.i18n?.pl;
      if (!own) continue;
      for (const k of ["bundle", "negotiable"])
        if (own[k] === OLD_PRICE_TEXTS[lang][k]) {
          own[k] = PRICE_TEXTS[lang][k];
          changed = true;
        }
    }
  }
  return changed;
}

/**
 * An insert section without some of the default's lines (what it holds, its sleeves, one insert's heading…) gets
 * them, in English and Polish; the ones it has stay. @param {any} t -> whether it changed
 */
function upgradeInsertFields(t) {
  let changed = false;
  for (const sec of t.sections || []) {
    if (sec.kind !== "insert") continue;
    const { i18n, ...en } = INSERT_FIELDS;
    for (const [k, v] of Object.entries(en))
      if (!(k in sec)) {
        sec[k] = v;
        changed = true;
      }
    const own = ((sec.i18n ||= {}).pl ||= {});
    for (const [k, v] of Object.entries(i18n.pl))
      if (!(k in own)) {
        own[k] = v;
        changed = true;
      }
  }
  return changed;
}

/** The insert section's lines under an insert: what it holds, its sleeves (as the insert model has them). */
const INSERT_FIELDS = {
  headingOne: "Insert for {{game}}",
  materialFormat: "Printed in {{material}}",
  fitsFormat: "Holds: {{fits}}",
  allInFormat: "Holds everything: {{game}} with all its expansions",
  sleevesFormat: "Sleeves: {{sleeves}}",
  ...pl({
    headingOne: "Insert do gry {{game}}",
    materialFormat: "Wydrukowany z {{material}}",
    fitsFormat: "Mieści: {{fits}}",
    allInFormat: "Mieści wszystko: {{game}} ze wszystkimi dodatkami",
    sleevesFormat: "Koszulki: {{sleeves}}",
  }),
};

/** Condition phrases for some offer types only (an insert isn't played, and has no cards). */
const TYPED_CONDITION = {
  shrink: [
    {
      id: "shrink",
      text: "New, still in shrink",
      on: false,
      types: ["game", "expansion", "accessories"],
      ...pl({ text: "Nowa, w folii" }),
    },
  ],
  played: [
    {
      id: "played",
      text: "Played a few times, in very good condition",
      on: true,
      types: ["game", "expansion"],
      ...pl({ text: "Kilka partii, stan bardzo dobry" }),
    },
  ],
  sleeved: [
    {
      id: "sleeved",
      text: "Cards sleeved since the first game",
      on: true,
      types: ["game", "expansion"],
      ...pl({ text: "Karty w koszulkach od pierwszej partii" }),
    },
  ],
  complete: [
    {
      id: "complete",
      text: "Complete, components counted",
      on: true,
      types: ["game", "expansion"],
      ...pl({ text: "Komplet, elementy przeliczone" }),
    },
  ],
  printed: [
    {
      id: "printed",
      text: "Freshly printed and cleaned up – no stringing",
      on: true,
      types: ["insert"],
      ...pl({ text: "Świeżo wydrukowany i oczyszczony – bez nitek" }),
    },
  ],
};

/** Sections for some offer types only: what an expansion needs, what accessories fit, how many there are. */
const TYPED_SECTIONS = {
  requires: [
    {
      id: "requires",
      kind: "text",
      heading: "",
      icon: "",
      types: ["expansion"],
      text: "⚠️ This is an expansion: you need the base game, {{game}}, to play it.",
      ...pl({ text: "⚠️ To dodatek: do gry potrzebna jest podstawka, {{game}}." }),
    },
  ],
  fits: [
    {
      id: "fits",
      kind: "text",
      heading: "",
      icon: "",
      types: ["accessories"],
      text: "For {{game}}: the game itself isn't included.",
      ...pl({ text: "Do gry {{game}}: samej gry nie ma w zestawie." }),
    },
  ],
  stock: [
    {
      id: "stock",
      kind: "stock",
      heading: "Availability",
      icon: "🏷️",
      textCopies: "{{copies}} available",
      textUnlimited: "Available – more on request, ask for several.",
      textToOrder: "Made to order: ready to ship in {{days}} days.",
      textToOrderNoDays: "Made to order.",
      ...pl({
        heading: "Dostępność",
        textCopies: "Dostępne: {{copies}} szt.",
        textUnlimited: "Dostępne – więcej na zamówienie, zapytaj o kilka.",
        textToOrder: "Na zamówienie: wysyłka w ciągu {{days}} dni.",
        textToOrderNoDays: "Na zamówienie.",
      }),
    },
  ],
};

export function defaultSellTemplate() {
  return {
    version: 1,
    kind: "sell",
    savedAt: new Date().toISOString(),
    titleGame: "{{game}}{{expansions}}{{insert}}{{sleeves}}",
    titleExpansion: "{{items}} – expansion to {{game}}",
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
      titleExpansion: "{{items}} – dodatek do {{game}}",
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
        types: ["game", "expansion", "accessories"],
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
      ...TYPED_SECTIONS.requires,
      ...TYPED_SECTIONS.fits,
      {
        id: "condition",
        kind: "condition",
        heading: "Condition",
        icon: "✨",
        ...pl({ heading: "Stan" }),
        items: [
          ...TYPED_CONDITION.shrink,
          ...TYPED_CONDITION.played,
          ...TYPED_CONDITION.sleeved,
          ...TYPED_CONDITION.complete,
          ...TYPED_CONDITION.printed,
          { id: "smokeFree", text: "Smoke-free home", on: false, ...pl({ text: "Dom bez dymu papierosowego" }) },
          { id: "petFree", text: "Pet-free home", on: false, ...pl({ text: "Dom bez zwierząt" }) },
        ],
      },
      {
        id: "sleeves",
        kind: "sleeves",
        heading: "Sleeves",
        icon: "🃏",
        types: ["game", "expansion"],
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
        ...INSERT_FIELDS,
        linkFormat: "Model: {{url}}",
        note: "Everything fits in the box, sleeved cards included.",
        ...pl({
          itemFormat: "**{{name}}** – wydrukowany z {{material}}",
          ...INSERT_FIELDS.i18n.pl,
          note: "Wszystko mieści się w pudełku, także karty w koszulkach.",
        }),
      },
      {
        id: "about",
        kind: "about",
        heading: "About the game",
        icon: "🎲",
        types: ["game", "expansion"],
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
        ...PRICE_TEXTS.en,
        ...pl({ heading: "Cena", ...PRICE_TEXTS.pl }),
      },
      ...TYPED_SECTIONS.stock,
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

/** The types each kind of section is for in the default template (the rest: every type). */
const KIND_TYPES = {
  contents: ["game", "expansion", "accessories"],
  sleeves: ["game", "expansion"],
  about: ["game", "expansion"],
};

/**
 * A sell template saved before offer types had their own sections (it has no `titleExpansion`): it gets the
 * expansion's title, the types the default template gives its sections and condition phrases (about and sleeves for
 * a game or an expansion…), the insert's lines (what it holds, its sleeves), and the sections for some types only
 * (what an expansion needs, what accessories are for, availability) – where it has none of that id. Your own
 * wording stays. Changes it in place. @param {any} t -> whether it changed
 */
export function upgradeSellTemplate(t) {
  if (!t || t.kind === "list") return false;
  const texts = [upgradePriceTexts(t), upgradeInsertFields(t)].some(Boolean);
  if ("titleExpansion" in t) return texts;
  const fresh = defaultSellTemplate();
  t.titleExpansion = fresh.titleExpansion;
  ((t.i18n ||= {}).pl ||= {}).titleExpansion = fresh.i18n.pl.titleExpansion;
  const sections = (t.sections ||= []);
  for (const sec of sections) {
    if (!("types" in sec) && KIND_TYPES[sec.kind]) sec.types = [...KIND_TYPES[sec.kind]];
    if (sec.kind === "condition") {
      for (const it of sec.items || [])
        if (!("types" in it) && TYPED_CONDITION[it.id]) it.types = TYPED_CONDITION[it.id][0].types;
      if (!(sec.items || []).some((it) => it.id === "printed"))
        (sec.items ||= []).push(structuredClone(TYPED_CONDITION.printed[0]));
    }
  }
  const has = (id) => sections.some((s) => s.id === id);
  /** @param {any} sec @param {string} kind the section it goes after (else at the end) */
  const putAfter = (sec, kind) => {
    if (has(sec.id)) return;
    const at = sections.findIndex((s) => s.kind === kind);
    sections.splice(at < 0 ? sections.length : at + 1, 0, structuredClone(sec));
  };
  putAfter(TYPED_SECTIONS.fits[0], "contents");
  putAfter(TYPED_SECTIONS.requires[0], "contents");
  putAfter(TYPED_SECTIONS.stock[0], "price");
  return true;
}
