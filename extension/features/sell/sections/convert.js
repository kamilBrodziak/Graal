// @ts-check
// Section templates · the sell offer template (and the list post template) from before, written as a section
// template: each section one text (BBCode with variables, repeats and conditions: templates/engine/syntax.js), its
// Polish version next to it (`langs.pl`: a portal in Polish gets it), the portals it shows on (`on`) and the offer
// types it's for (`types`). What an offer ticked or set for a section becomes an input of the template:
//   a phrase (condition, payment, a list) or a line of About    -> a yes / no input, on by default as it was
//   a delivery method, and its price                             -> a yes / no input and a text input
//   your own variables                                           -> text inputs
// A section the portal's own form asks for (the price, the condition, exchanges) says so in a condition around it;
// one a portal handling delivery leaves out (a method, its price) likewise. The titles, the text style and the
// portals' own titles stay as they were.
import { BASE, localizeTemplate } from "../../../core/lang.js";
import { stripMd } from "../../../core/md.js";
import { md, paragraphs, item, short, inputId } from "../../models/sections/convert.js";
import { OFFER_TYPES, TITLE_FIELDS, TITLE_PARTS } from "../template/defaults.js";
import { LIST_TITLES, LIST_TITLE_PARTS, OFFER_GROUPS } from "../template/list.js";

/** @typedef {import("../../models/sections/scope.js").InputDef} InputDef @typedef {import("../../templates/sections.js").Section} Section */

/** The variables that are always there: a text using them needs no condition. */
const ALWAYS = new Set(["game", "site"]);
/** The section kinds a portal's own form can ask for, and the variable saying it does. */
const ASKS = { price: "asksPrice", condition: "asksCondition", exchange: "asksExchange" };
const TYPE_VARS = { game: "isGame", expansion: "isExpansion", accessories: "isAccessories", insert: "isInsert" };

/**
 * The old template as a section template.
 * @param {any} old templates/sell/vN.json or templates/list/vN.json
 * @param {{ portals?: string[] }} [opts] portals: every portal's id (a section left out on some shows on the rest)
 */
export function convertSellTemplate(old, { portals = [] } = {}) {
  /** @type {InputDef[]} */
  const inputs = [];
  const add = (/** @type {InputDef} */ i) => {
    if (!inputs.some((x) => x.id === i.id)) inputs.push(i);
  };
  for (const v of old.vars || []) add({ id: v.id, label: v.label || v.id, kind: "text", default: v.default ?? "" });
  const langs = Object.keys(old.i18n || {}).filter((l) => l !== BASE);
  const localized = Object.fromEntries(langs.map((l) => [l, localizeTemplate(old, l)]));
  /** @type {Section[]} */
  const sections = (old.sections || []).map((/** @type {any} */ sec, /** @type {number} */ i) => {
    const text = sectionText(withSleeves(sec, old.sections), add);
    /** @type {Section} */
    const out = { id: sec.id, name: sectionName(sec), text };
    for (const l of langs) {
      // the inputs' labels in this language: the section's phrases as it has them
      const t = sectionText(
        withSleeves(localized[l].sections[i], localized[l].sections),
        (/** @type {InputDef} */ x) => {
          const input = inputs.find((y) => y.id === x.id);
          const label = /** @type {any} */ (Object.values(FACT_NAMES).find((n) => n.en === x.label))?.[l] || x.label;
          if (input && label !== input.label) ((input.i18n ||= {})[l] ||= {}).label = label;
        },
      );
      if (t !== text) (out.langs ||= {})[l] = t;
    }
    const off = Array.isArray(sec.off) ? sec.off : [];
    if (off.length) out.on = portals.filter((p) => !off.includes(p));
    if (old.kind !== "list" && sec.types?.length && sec.types.length < OFFER_TYPES.length) out.types = [...sec.types];
    return out;
  });
  const fields =
    old.kind === "list" ? [...LIST_TITLES, ...LIST_TITLE_PARTS] : [...Object.values(TITLE_FIELDS), ...TITLE_PARTS];
  const titles = Object.fromEntries([...fields, "langSeparator"].filter((k) => k in old).map((k) => [k, old[k]]));
  const i18n = Object.fromEntries(
    Object.entries(old.i18n || {}).map(([l, v]) => [
      l,
      Object.fromEntries(
        Object.entries(/** @type {any} */ (v)).filter(
          ([k]) => k in titles || fields.includes(k) || k === "langSeparator",
        ),
      ),
    ]),
  );
  return {
    schema: 1,
    kind: old.kind === "list" ? "list" : "sell",
    from: old.version,
    sections,
    inputs,
    ...titles,
    ...(Object.keys(i18n).length ? { i18n } : {}),
    ...(old.style ? { style: structuredClone(old.style) } : {}),
    portals: structuredClone(old.portals || {}),
  };
}

/** A section's name in the list (only you see it): its heading, else its first words, else its id. @param {any} sec */
function sectionName(sec) {
  const plain = (/** @type {string} */ t) =>
    stripMd(t || "")
      .replace(/\{\{\s*(\w+)\??\s*\}\}/g, "…")
      .replace(/\s+/g, " ")
      .trim();
  const name = plain(sec.heading) || plain(sec.text) || sec.id;
  return name.length > 40 ? `${name.slice(0, 38).trim()}…` : name;
}

/** One section's text: its heading (with its icon), its body; a section the portal's form may ask for, in a condition. */
/** The contents section with the word for sleeves (the sleeves section's heading, in its language): it names them too. */
const withSleeves = (/** @type {any} */ sec, /** @type {any[]} */ all) =>
  sec.kind === "contents" ? { ...sec, sleeves: all.find((s) => s.kind === "sleeves")?.heading } : sec;

function sectionText(/** @type {any} */ sec, /** @type {(i: InputDef) => void} */ add) {
  const heading = sec.heading ? `[h]${sec.icon ? `${sec.icon} ` : ""}${md(sec.heading)}[/h]\n` : "";
  let text = sectionBody(sec, add, heading);
  const ask = /** @type {Record<string, string>} */ (ASKS)[sec.kind];
  if (ask && text) text = `[if=!${ask}]${text}[/if]`;
  return text;
}

/** @param {any} sec @param {(i: InputDef) => void} add @param {string} heading */
function sectionBody(sec, add, heading) {
  switch (sec.kind) {
    case "text":
      return heading + needs(paragraphs(sec.text || ""), sec.text || "");
    case "list":
    case "condition":
    case "payment":
      return heading + phrases(sec, add);
    case "about":
      return heading + aboutLines(sec, add);
    case "contents":
      return contents(sec, heading);
    case "sleeves": {
      const f = fmt(sec.itemFormat || "{{count}}× {{brand}} {{size}}, {{thickness?}}", sleeveMap, {}, true);
      const note = sec.note ? `\n${needs(paragraphs(sec.note), sec.note)}` : "";
      return `[if=sleeves]${heading}[each=sleeves as=sleeve][list][*]${f}[/list][/each]${note}[/if]`;
    }
    case "insert":
      return insert(sec, heading);
    case "stock": {
      const t = (/** @type {string} */ k) => (sec[k] ? needs(md(sec[k]), sec[k]) : "");
      const left = [
        t("textUnlimited") && `[if=unlimited]${t("textUnlimited")}[/if]`,
        t("textCopies") && `[if=copies>1]${t("textCopies")}[/if]`,
      ];
      const lines = [left.filter(Boolean).join("")];
      const order = t("textToOrder");
      const noDays = t("textToOrderNoDays");
      if (order || noDays) lines.push(`[if=toOrder][if=days]${order}[else]${noDays}[/if][/if]`);
      return heading + lines.filter(Boolean).join("\n");
    }
    case "price": {
      const total = md(fmt(sec.totalFormat || "{{total}}", {}));
      const bundle = sec.bundle ? `[if=bundle] ${md(fmt(sec.bundle, {}))}[/if]` : "";
      const neg = sec.negotiable ? `[if=negotiable], ${md(fmt(sec.negotiable, {}))}[/if]` : "";
      return `${heading}[if=total]${total}${bundle}${neg}[/if]`;
    }
    case "delivery":
      return heading + delivery(sec, add);
    case "exchange": {
      const mode = (/** @type {string} */ id, /** @type {string} */ k) =>
        sec[k] ? `[if=exchange=${id}]${needs(md(sec[k]), sec[k])}[/if]` : "";
      const modes = [
        mode("no", "textNo"),
        mode("yes", "textYes"),
        mode("topUp", "textTopUp"),
        mode("wishlist", "textWishlist"),
      ].join("");
      const wanted = `[if=wanted]${md(fmt(sec.wantedFormat || "{{wanted}}", {}))}[/if]`;
      return `${heading}${modes}\n${wanted}`;
    }
    case "offers":
      return heading + offers(sec);
    default:
      return heading;
  }
}

/* ---------- formats ---------- */

const itemMap = { name: "item.name", lang: "item.lang", note: "item.note", price: "item.price" };
const sleeveMap = { count: "sleeve.count", brand: "sleeve.brand", size: "sleeve.size", thickness: "sleeve.thickness" };
const insertMap = {
  name: "insert.name",
  material: "insert.material",
  fits: "insert.fits",
  sleeves: "insert.sleeves",
  url: "insert.url",
};

/**
 * A format's variables as the template's: its own names (`map`: name -> item.name), pieces with a format of their own
 * (`pieces`: " ({{lang}})" for {{lang}}, shown only when it's there), the rest the offer's. {{x?}} shows only when
 * it's there; `loose`: so does the separator before it (", {{thickness?}}"). Markdown stays (md() turns it into BBCode).
 * @param {string} text @param {Record<string, string>} map @param {Record<string, string>} [pieces] @param {boolean} [loose]
 */
function fmt(text, map, pieces = {}, loose = false) {
  return String(text ?? "").replace(
    new RegExp(`${loose ? "([,;–-]\\s*)?" : "()"}\\{\\{\\s*(\\w+)(\\?)?\\s*\\}\\}`, "g"),
    (m, sep = "", k, opt) => {
      const to = map[k] || k;
      if (pieces[k] !== undefined) return `${sep}[if=${to}]${fmt(pieces[k], { [k]: to })}[/if]`;
      return opt ? `[if=${to}]${sep}{{${to}}}[/if]` : `${sep}{{${to}}}`;
    },
  );
}

/**
 * A text that wasn't shown when a variable it needs was empty: in conditions on those variables. @param {string} bb
 * the text as BBCode @param {string} source the old text (its {{x}} without "?" are the ones it needs)
 */
function needs(bb, source) {
  const req = [
    ...new Set([...String(source).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).filter((k) => !ALWAYS.has(k))),
  ];
  return req.reduceRight((t, k) => `[if=${k}]${t}[/if]`, bb);
}

/**
 * An item's format that needs a value the item may not have ("– printed in {{material}}"): without it, the plain
 * fallback ("**{{name}}**") instead of nothing. @param {string} format the old format @param {string} bb it as the
 * template's text @param {string} fallback the fallback as the template's text @param {Record<string, string>} map
 */
function orElse(format, bb, fallback, map) {
  const req = [
    ...new Set(
      [...String(format).matchAll(/\{\{\s*(\w+)\s*\}\}/g)]
        .map((m) => m[1])
        .filter((k) => k !== "name" && !ALWAYS.has(k)),
    ),
  ];
  return req.reduceRight((t, k) => `[if=${map[k] || k}]${t}[else]${fallback}[/if]`, bb);
}

/** A phrase or line for some offer types only: in conditions leaving out the other types. @param {any} it @param {string} bb */
function forTypes(it, bb) {
  if (!it.types?.length || it.types.length >= OFFER_TYPES.length) return bb;
  if (it.types.length === 1) return `[if=${/** @type {any} */ (TYPE_VARS)[it.types[0]]}]${bb}[/if]`;
  return OFFER_TYPES.filter((t) => !it.types.includes(t)).reduceRight(
    (s, t) => `[if=!${/** @type {any} */ (TYPE_VARS)[t]}]${s}[/if]`,
    bb,
  );
}

/** A phrase that is only a fact: its input is named after it (in English; the Polish version gets its own). */
export const FACT_NAMES = { blurb: { en: "About the game (BGG's description)", pl: "O grze (opis z BGG)" } };
/** The label of a phrase's input: its words, short (an offer's page puts its facts in the {{variables}}). @param {string} text */
const labelOf = (text) => {
  const words = short(stripMd(text || "").replace(/\{\{(\w+)\?\}\}/g, "{{$1}}"));
  const only = /^\{\{(\w+)\}\}$/.exec(words.trim());
  const name = only && /** @type {any} */ (FACT_NAMES)[only[1]];
  return name ? name.en : words;
};

/* ---------- the kinds ---------- */

/** Phrases ticked per offer: a list, each in its yes / no input. */
function phrases(/** @type {any} */ sec, /** @type {(i: InputDef) => void} */ add) {
  const lines = (sec.items || []).map((/** @type {any} */ it) => {
    const id = inputId(sec.id, it.id);
    add({ id, label: labelOf(it.text || it.id), kind: "yesno", default: it.on !== false });
    return `[*][if=${id}]${forTypes(it, item(it.text || ""))}[/if]`;
  });
  return lines.length ? `[list]\n${lines.join("\n")}\n[/list]` : "";
}

/** About: lines (each in its yes / no input, on to start with), shown when what they need is there. */
function aboutLines(/** @type {any} */ sec, /** @type {(i: InputDef) => void} */ add) {
  return (sec.items || [])
    .map((/** @type {any} */ it) => {
      const id = inputId(sec.id, it.id);
      add({ id, label: labelOf(it.text || it.id), kind: "yesno", default: it.on !== false });
      return `[if=${id}]${forTypes(it, needs(md(it.text || ""), it.text || ""))}[/if]`;
    })
    .join("\n");
}

/**
 * Contents: one item alone is what the title says – a line of its own (without the heading) only with its edition's
 * language or a note; else the games, then their expansions, upgrades and accessories in groups under them (with no
 * game, one list), ALL IN, the insert and sleeves that come with it, and whether it's sold as a set.
 */
function contents(/** @type {any} */ sec, /** @type {string} */ heading) {
  const pieces = {
    lang: sec.langFormat || " ({{lang}})",
    note: sec.noteFormat || " – {{note}}",
    price: sec.priceFormat || " – {{price}}",
  };
  const line = (/** @type {string} */ as) => {
    const map = Object.fromEntries(Object.entries(itemMap).map(([k, v]) => [k, v.replace("item", as)]));
    const format = sec.itemFormat || "**{{name}}**";
    return orElse(format, md(fmt(format, map, pieces)), md(fmt("**{{name}}**", map)), map);
  };
  const each = (/** @type {string} */ list) => `[each=${list} as=item][list][*]${line("item")}[/list][/each]`;
  const group = (/** @type {string} */ list, /** @type {string} */ field) => {
    const head = String(sec[field] || "").trim();
    return head ? `[if=${list}][list][*]${md(head)}${each(list)}[/list][/if]` : each(list);
  };
  const games = [
    each("games"),
    group("expansions", "groupExpansions"),
    group("upgrades", "groupUpgrades"),
    group("accessories", "groupAccessories"),
  ];
  if (sec.allIn) games.push(`[if=allIn][list][*]${md(sec.allIn)}[/list][/if]`);
  // the insert and the sleeves are part of what's sold: named here too (their own sections say more)
  const sleeves = sec.sleeves ? `[if=sleeves][list][*][b]${md(sec.sleeves)}[/b][/list][/if]` : "";
  const inserts = `[each=inserts as=insert][list][*]Insert: [b]{{insert.name}}[/b][/list][/each]`;
  const after = [sec.setOnly && `[if=setOnly]${md(sec.setOnly)}[/if]`, sec.split && `[if=split]${md(sec.split)}[/if]`]
    .filter(Boolean)
    .join("");
  return `[if=single][if=alone]${line("alone")}[/if][else]${heading}[if=games]${games.join("")}[else]${each("others")}[/if]${inserts}${sleeves}${after ? `\n${after}` : ""}[/if]`;
}

/** The insert: one names itself in the heading, its lines a list under it; several, a line each with their lines under it. */
function insert(/** @type {any} */ sec, /** @type {string} */ heading) {
  const f = (/** @type {string} */ k) => md(fmt(sec[k] || "", insertMap));
  const lines = [
    sec.allInFormat && `[*][if=insert.allIn]${f("allInFormat")}[/if]`,
    sec.fitsFormat && `[*][if=insert.for]${f("fitsFormat")}[/if]`,
    sec.sleevesFormat && `[*][if=insert.sleeves]${f("sleevesFormat")}[/if]`,
    `[*][if=insert.url]${md(fmt(sec.linkFormat || "{{url}}", insertMap))}[/if]`,
  ].filter(Boolean);
  const note = sec.note ? `\n${needs(paragraphs(sec.note), sec.note)}` : "";
  const head = orElse(
    sec.itemFormat || "",
    md(fmt(sec.itemFormat || "**{{name}}**", insertMap)),
    md(fmt("**{{name}}**", insertMap)),
    insertMap,
  );
  const several = `${heading}[each=inserts as=insert][list][*]${head}[list]\n${lines.join("\n")}\n[/list][/list][/each]`;
  const headOne = String(sec.headingOne || "").trim();
  if (!headOne) return `[if=inserts]${several}${note}[/if]`;
  const material = sec.materialFormat ? `[*][if=insert.material]${f("materialFormat")}[/if]\n` : "";
  const one = `[h]${sec.icon ? `${sec.icon} ` : ""}${md(fmt(headOne, insertMap))}[/h]\n[list]\n${material}${lines.join("\n")}\n[/list]`;
  return `[if=inserts][if=oneInsert]${one}[else]${several}[/if]${note}[/if]`;
}

/** Delivery: the methods on (a yes / no input each), with their price (a text input each) and places under them. */
function delivery(/** @type {any} */ sec, /** @type {(i: InputDef) => void} */ add) {
  const lines = (sec.items || []).map((/** @type {any} */ m) => {
    const id = inputId(sec.id, m.id);
    const priceId = `${id}_price`;
    const name = labelOf(m.text || m.id);
    add({ id, label: name, kind: "yesno", default: m.on !== false });
    add({ id: priceId, label: name, kind: "text", default: m.price || "", price: true });
    const method = md(m.text || "");
    const priced = `[if=${priceId}]${md(fmt(sec.priceFormat || "{{method}} – {{price}}", { price: priceId }).replace(/\{\{method\}\}/g, m.text || ""))}[else]${method}[/if]`;
    const rule = m.controlled || "keep";
    const head = rule === "noPrice" ? `[if=controlled]${method}[else]${priced}[/if]` : priced;
    const places = (m.places || []).filter((/** @type {string} */ p) => String(p).trim());
    const under = places.length
      ? `[list]${places.map((/** @type {string} */ p) => `[*]${md(p)}`).join("")}[/list]`
      : "";
    const body = `[if=${id}]${head}${under}[/if]`;
    return `[*]${rule === "drop" ? `[if=!controlled]${body}[/if]` : body}`;
  });
  return lines.length ? `[list]\n${lines.join("\n")}\n[/list]` : "";
}

/** The list post's offers: an item each (the game and its price), its groups under it. */
function offers(/** @type {any} */ sec) {
  const offerMap = {
    game: "offer.game",
    title: "offer.title",
    items: "offer.items",
    total: "offer.total",
    sum: "offer.sum",
    url: "offer.url",
  };
  const head = md(fmt(sec.itemFormat || "**{{game}}**", offerMap));
  const LISTS = {
    groupExpansions: "expansions",
    groupUpgrades: "upgrades",
    groupAccessories: "accessories",
    groupInsert: "inserts",
    groupPortals: "portals",
  };
  const groups = OFFER_GROUPS.map((field) => {
    const list = `offer.${/** @type {any} */ (LISTS)[field]}`;
    const one =
      field === "groupPortals" ? md(fmt(sec.linkFormat || "{{url}}", { portal: "x.name", url: "x.url" })) : "{{x}}";
    const names = `[each=${list} as=x][list][*]${one}[/list][/each]`;
    const g = String(sec[field] || "").trim();
    return g ? `[if=${list}][list][*]${md(g)}${names}[/list][/if]` : names;
  });
  return `[each=offers as=offer][list][*]${head}${groups.join("")}[/list][/each]`;
}
