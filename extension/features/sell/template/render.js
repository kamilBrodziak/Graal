// @ts-check
// Sell offer templates · rendering an offer for a portal: blocks (one per section), then the portal's format – plain
// text styled with the template's text style (headings, icons, bullets), BBCode (the forum) or HTML – once per
// language the portal is set to, with the template's separator between them; and the title for the offer's type,
// shortened to the portal's limit. A list post template (kind "list", template/list.js) renders the same way: its
// Offers section is an item per offer still for sale (the game, its price, and under it its expansions, upgrades,
// insert and the portals it's listed on) and its title names the games.
import { fillVars, escapeHtml, itemTree } from "../../../core/md.js";
import { BASE, langLabel, localizeTemplate, tr } from "../../../core/lang.js";
import { blocksToBBCode, blocksToHtml } from "../../models/template/render.js";
import { portalAsks } from "../portals.js";
import { DEFAULT_STYLE, EXCHANGE_MODES, TITLE_FIELDS, forType } from "./defaults.js";
import { copiesLeft, soldOut } from "../stock.js";
import { OFFER_GROUPS } from "./list.js";

/** What each kind falls back to when its format needs a value the offer doesn't have. */
const FALLBACK = {
  contents: "**{{name}}**",
  sleeves: "{{count?}}× {{brand?}} {{size?}}, {{thickness?}}",
  insert: "**{{name}}**",
};

/** The heading of each group of items under the game in Contents (a section field). */
const GROUP_FIELDS = { expansion: "groupExpansions", upgrade: "groupUpgrades", accessory: "groupAccessories" };

/** A text with its {{variables}} filled, or null when a variable it needs is empty. */
const fill = (text, vars) => fillVars(text, vars);
const filled = (text, vars) => (fill(text, vars) ?? "").trim();
/** A piece of a line (its spaces kept: " (PL)"). */
const piece = (text, vars) => fill(text, vars) ?? "";
const tidy = (s) =>
  s
    .replace(/\s{2,}/g, " ")
    .replace(/^[×\s]+$/, "")
    .replace(/[\s,;–-]+$/, "")
    .trim();

/** The template's texts for a portal: its own title patterns and style where it has them. @param {any} template @param {any} portal @param {string} lang */
function portalTexts(template, portal, lang) {
  const own = portal ? template.portals?.[portal.id] : null;
  return {
    field: (key) => (own && String(tr(own, key, lang) ?? "").trim()) || "",
    style: { ...DEFAULT_STYLE, ...(template.style || {}), ...(own?.style || {}) },
  };
}

/** The text style a portal gets (the template's, with the portal's own changes). @param {any} template @param {any} [portal] */
export const styleFor = (template, portal) => portalTexts(template, portal, BASE).style;

/** A text cut to `max` characters with "…". @param {string} text @param {number} max */
const cut = (text, max) =>
  [...text].length <= max
    ? text
    : `${[...text]
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`;

/** A list post's variables: your template's defaults, the post's own values, the games still for sale and how many. */
function listVars(list, t, ctx) {
  const vars = {};
  for (const v of t.vars || []) vars[v.id] = v.default ?? "";
  const open = (list.offers || []).filter((o) => !soldOut(o));
  const games = [...new Set(open.map((o) => ctx.gameNames?.[o.game] || o.game).filter(Boolean))];
  Object.assign(vars, { games: games.join(", "), count: String(open.length) });
  for (const [k, v] of Object.entries(list.vars || {})) if (v !== undefined && v !== null && v !== "") vars[k] = v;
  for (const [k, v] of Object.entries(ctx.sampleVars || {})) if (!String(vars[k] ?? "").trim()) vars[k] = v;
  return vars;
}

/** The offer's variables: your template's defaults, the offer's own values, the game's facts, its items and total. */
function offerVars(offer, t, ctx) {
  const vars = {};
  for (const v of t.vars || []) vars[v.id] = v.default ?? "";
  const names = (offer.items || []).filter((x) => x.kind !== "game").map((x) => x.name);
  Object.assign(vars, offer.about || {}, {
    game: ctx.gameNames?.[offer.game] || offer.game || "",
    items: names.join(", "),
    total: offer.price?.total || "",
    copies: String(copiesLeft(offer) ?? ""),
    days: offer.toOrder && Number(offer.days) > 0 ? String(offer.days) : "",
  });
  for (const [k, v] of Object.entries(offer.vars || {})) if (v !== undefined && v !== null && v !== "") vars[k] = v;
  // the template page's sample: your variables still empty get a made-up value
  for (const [k, v] of Object.entries(ctx.sampleVars || {})) if (!String(vars[k] ?? "").trim()) vars[k] = v;
  return vars;
}

/** The items of an item section this offer has on (the ones for its type): its own ticks, else the template's defaults. */
const itemsOn = (sec, st, type) =>
  (sec.items || []).filter((it) => forType(it, type) && (st.items?.[it.id] ?? it.on !== false));

/**
 * Contents: the game first, then its expansions, upgrades and accessories as groups under it (or, with no game, one
 * list). One item alone is what the title already says: left out, or – with its edition's language or a note – a
 * line without the heading (`alone`).
 */
function contentsParts(offer, sec, vars) {
  const line = (it) => {
    const pieces = {
      ...vars,
      name: it.name,
      lang: it.lang ? piece(sec.langFormat || " ({{lang}})", { lang: it.lang }) : "",
      note: it.note ? piece(sec.noteFormat || " – {{note}}", { note: it.note }) : "",
      price: it.price && !offer.setOnly ? piece(sec.priceFormat || " – {{price}}", { price: it.price }) : "",
    };
    return fill(sec.itemFormat || FALLBACK.contents, pieces) ?? filled(FALLBACK.contents, pieces);
  };
  const items = offer.items || [];
  if (items.length === 1 && !offer.allIn) {
    const it = items[0];
    return it.lang || it.note ? [{ p: line({ ...it, price: null }), alone: true }] : [];
  }
  const games = items.filter((x) => x.kind === "game");
  const rest = items.filter((x) => x.kind !== "game");
  const list = [];
  if (games.length) {
    list.push(...games.map(line));
    for (const kind of ["expansion", "upgrade", "accessory"]) {
      const group = rest.filter((x) => x.kind === kind);
      if (!group.length) continue;
      const head = filled(sec[GROUP_FIELDS[kind]] || "", vars);
      if (head) list.push([head, ...group.map((x) => `- ${line(x)}`)].join("\n"));
      else list.push(...group.map(line));
    }
    if (offer.allIn && sec.allIn) list.push(filled(sec.allIn, vars));
  } else list.push(...rest.map(line));
  /** @type {({ list: string[] } | { p: string, alone?: boolean })[]} */
  const parts = [{ list }];
  const several = items.length > 1;
  if (several && offer.setOnly && sec.setOnly) parts.push({ p: filled(sec.setOnly, vars) });
  else if (several && offer.setOnly === false && sec.split) parts.push({ p: filled(sec.split, vars) });
  return parts;
}

/** Delivery: the methods on, each with its price (or the offer's), and its places as a list under it. */
function deliveryParts(offer, sec, st, vars, portal) {
  const controlled = portal?.delivery === "controlled";
  const list = [];
  for (const m of itemsOn(sec, st, offer.type)) {
    const rule = controlled ? m.controlled || "keep" : "keep";
    if (rule === "drop") continue;
    const method = filled(m.text, vars);
    if (!method) continue;
    const price = rule === "noPrice" ? "" : (st.prices?.[m.id] ?? m.price ?? "");
    const head = price ? filled(sec.priceFormat || "{{method}} – {{price}}", { ...vars, method, price }) : method;
    const places = (m.places || []).map((p) => filled(p, vars)).filter(Boolean);
    list.push([head, ...places.map((p) => `- ${p}`)].join("\n"));
  }
  return [{ list }];
}

/**
 * A list post's offers still for sale (sold ones are left out), an item each: the game and its price (`itemFormat`),
 * and under it a group per kind of thing it has – expansions, upgrades, accessories, the insert, the portals it's
 * listed on (not this one: the post is there) – the group's heading with its names (links) under it; a group
 * without a heading puts its names straight under the game.
 */
function offersParts(list, sec, vars, portal, lang, ctx) {
  const list_ = (list.offers || [])
    .filter((offer) => !soldOut(offer))
    .map((offer) => {
      const own = offerVars(offer, { vars: [] }, { gameNames: ctx.gameNames });
      const listed = Object.entries(offer.listings || {}).filter(([id, l]) => l?.url && id !== portal?.id);
      const v = {
        ...vars,
        game: own.game,
        // the offer's title as the offer template makes it for this portal (without its title limit)
        title: ctx.offerTemplate
          ? sellTitle(offer, ctx.offerTemplate, { lang, portal: portal && { ...portal, titleMax: 0 }, ctx })
          : own.game,
        items: own.items,
        total: offer.price?.total || "",
        sum: offer.price?.sum || "",
        url: listed[0]?.[1].url || "",
      };
      const names = (kind) => (offer.items || []).filter((x) => x.kind === kind).map((x) => x.name);
      const groups = {
        groupExpansions: names("expansion"),
        groupUpgrades: names("upgrade"),
        groupAccessories: names("accessory"),
        groupInsert: (offer.inserts || []).map((x) => x.name),
        groupPortals: listed.map(([id, l]) =>
          filled(sec.linkFormat || "{{url}}", { ...vars, portal: ctx.portalNames?.[id] || id, url: l.url }),
        ),
      };
      const lines = [(fill(sec.itemFormat || "**{{game}}**", v) ?? filled("**{{game}}**", v)).trim()];
      for (const field of OFFER_GROUPS) {
        const xs = groups[field].filter(Boolean);
        if (!xs.length) continue;
        const head = filled(sec[field] || "", vars);
        if (head) lines.push(`- ${head}`, ...xs.map((x) => `  - ${x}`));
        else lines.push(...xs.map((x) => `- ${x}`));
      }
      return lines.join("\n");
    });
  return [{ list: list_ }];
}

/** One section's parts for this offer (empty: the section isn't shown). */
function sectionParts(offer, sec, st, vars, portal, lang = BASE, ctx = {}) {
  const lines = (xs) => xs.map((x) => fill(x, vars)).filter((x) => x !== null && x.trim());
  switch (sec.kind) {
    case "text":
      return [{ p: filled(typeof st.text === "string" ? st.text : sec.text, vars) }];
    case "list":
    case "condition":
    case "payment":
      return [{ list: lines([...itemsOn(sec, st, offer.type).map((it) => it.text), ...(st.custom || [])]) }];
    case "about":
      return [{ p: lines(itemsOn(sec, st, offer.type).map((it) => it.text)).join("\n") }];
    case "contents":
      return contentsParts(offer, sec, vars);
    case "sleeves": {
      const list = (offer.sleeves || []).map((s) => {
        // {{thickness}}: "70 µm", or empty (the separator before it goes too)
        const v = { ...vars, ...s, thickness: Number(s.microns) > 0 ? `${s.microns} µm` : "" };
        return tidy(fill(sec.itemFormat, v) ?? filled(FALLBACK.sleeves, v));
      });
      return list.length ? [{ list }, { p: filled(sec.note, vars) }] : [];
    }
    case "insert": {
      const inserts = offer.inserts || [];
      // what it holds: the game and the expansions the insert model is for (or all of them), its sleeves, its link
      const about = (x) => {
        const fits = [vars.game, ...(x.fits || [])].filter(Boolean).join(", ");
        const v = { ...vars, ...x, fits, sleeves: String(tr(x, "sleeves", lang) ?? "") };
        const lines = [
          x.allIn ? filled(sec.allInFormat || "", v) : x.fits ? filled(sec.fitsFormat || "", v) : "",
          v.sleeves ? filled(sec.sleevesFormat || "", v) : "",
          x.url ? filled(sec.linkFormat || "{{url}}", v) : "",
        ];
        return { v, lines: lines.filter(Boolean) };
      };
      const note = { p: filled(sec.note, vars) };
      // one insert: the heading names it ("Insert for <game>"), its lines one list under it
      const one = inserts.length === 1 && filled(sec.headingOne || "", { ...vars, ...inserts[0] });
      if (one) {
        const { v, lines } = about(inserts[0]);
        const material = inserts[0].material ? filled(sec.materialFormat || "", v) : "";
        return [{ list: [material, ...lines].filter(Boolean), heading: one }, note];
      }
      const list = inserts.map((x) => {
        const { v, lines } = about(x);
        const head = fill(sec.itemFormat, v) ?? filled(FALLBACK.insert, v);
        return [head, ...lines.map((l) => `- ${l}`)].join("\n");
      });
      return list.length ? [{ list }, note] : [];
    }
    case "stock": {
      // how many are left (unlimited: you can get or make more), made to order and how soon
      const left = copiesLeft(offer);
      const out = [
        left === null ? filled(sec.textUnlimited || "", vars) : left > 1 ? filled(sec.textCopies || "", vars) : "",
      ];
      if (offer.toOrder) out.push(filled((vars.days ? sec.textToOrder : sec.textToOrderNoDays) || "", vars));
      return [{ p: out.filter(Boolean).join("\n") }];
    }
    case "price": {
      const p = offer.price || {};
      if (!p.total) return [];
      const v = { ...vars, total: p.total, sum: p.sum || "" };
      // one line: "250 zł together, 290 zł separately, negotiable"
      const total = [filled(sec.totalFormat || "{{total}}", v)];
      if (p.sum && p.sum !== p.total) total.push(filled(sec.bundle, v));
      const out = [total.filter(Boolean).join(" ")];
      if (p.negotiable) out.push(filled(sec.negotiable, v));
      return [{ p: out.filter(Boolean).join(", ") }];
    }
    case "delivery":
      return deliveryParts(offer, sec, st, vars, portal);
    case "offers":
      return offersParts(offer, sec, vars, portal, lang, ctx);
    case "exchange": {
      const field = EXCHANGE_MODES[offer.exchange];
      if (!field) return [];
      const out = [filled(sec[field], vars)];
      if (offer.wanted && offer.exchange !== "no")
        out.push(filled(sec.wantedFormat || "{{wanted}}", { ...vars, wanted: offer.wanted }));
      return [{ p: out.filter(Boolean).join("\n") }];
    }
    default:
      return [];
  }
}

/**
 * The offer as blocks, in one language for one portal: { sid, kind, heading, icon, parts: [{ p } | { list }] }.
 * A section is left out where the portal's form asks for what it says (a price…), where the template leaves it out
 * for that portal, or where the offer switched it off.
 * @param {any} offer @param {any} template
 * @param {{ lang?: string, portal?: any, ctx?: { gameNames?: Record<string, string>, sampleVars?: Record<string, string> } }} [opts]
 */
export function sellBlocks(offer, template, { lang = BASE, portal = null, ctx = {} } = {}) {
  const t = localizeTemplate(template, lang);
  const vars = template.kind === "list" ? listVars(offer, t, ctx) : offerVars(offer, t, ctx);
  const out = [];
  for (const sec of t.sections) {
    if (template.kind !== "list" && !forType(sec, offer.type || "game")) continue;
    if (portal && (sec.off || []).includes(portal.id)) continue;
    if (portalAsks(sec.kind, portal)) continue;
    const st = offer.sections?.[sec.id] || {};
    if (st.off) continue;
    // { p } or { list }; a Contents line alone is { p, alone }
    const parts = /** @type {any[]} */ (sectionParts(offer, sec, st, vars, portal, lang, ctx)).filter((x) =>
      x.p !== undefined ? String(x.p).trim() : x.list.length,
    );
    if (!parts.length) continue;
    // a line standing alone (one item of Contents) goes without the section's heading; one insert names its own
    const alone = parts.some((x) => x.alone);
    const own = parts.find((x) => x.heading)?.heading;
    out.push({
      sid: sec.id,
      kind: sec.kind,
      heading: alone ? "" : own || filled(sec.heading, vars),
      icon: alone ? "" : sec.icon || "",
      parts,
    });
  }
  return out;
}

/* ---------- plain text ---------- */

/** Inline markdown as plain text: bold and italics go, a link keeps its address. */
export function plainInline(text) {
  return String(text ?? "")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => (label === url ? url : `${label}: ${url}`))
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, "$1$2");
}

/**
 * Blocks as plain text for portals without formatting: headings in capitals, plain or underlined (with the section's
 * icon before them), items with the style's bullet, the lines under an item indented.
 * @param {any[]} blocks @param {{ headings?: string, icons?: boolean, bullet?: string }} [style]
 */
export function blocksToText(blocks, style = DEFAULT_STYLE) {
  const { headings = "upper", icons = true, bullet = "•" } = style;
  // the bullets of the lists under an item, a level each
  const subs = [bullet === "–" ? "·" : "–", "◦"];
  /** An item's lines under it, indented a level each. @param {{ text: string, sub: any[] }} n @param {number} depth */
  const under = (n, depth) =>
    n.sub.flatMap((x) => [
      `${"    ".repeat(depth)}${subs[Math.min(depth, subs.length) - 1]} ${plainInline(x.text)}`,
      ...under(x, depth + 1),
    ]);
  return blocks
    .map((b) => {
      const lines = [];
      if (b.heading) {
        const h = plainInline(b.heading);
        const icon = icons && b.icon ? `${b.icon} ` : "";
        lines.push(icon + (headings === "upper" ? h.toLocaleUpperCase() : h));
        if (headings === "line") lines.push("━".repeat(Math.min(32, Math.max(8, [...(icon + h)].length))));
      }
      for (const x of b.parts) {
        if (x.p !== undefined) {
          lines.push(plainInline(x.p).replace(/\n{3,}/g, "\n\n"));
          continue;
        }
        for (const item of x.list) {
          const it = itemTree(item);
          lines.push(`${bullet} ${plainInline(it.text)}`, ...under(it, 1));
        }
      }
      return lines.join("\n");
    })
    .join("\n\n");
}

/* ---------- the offer for a portal ---------- */

/** Blocks with the section's icon put before its heading (BBCode, HTML). */
const withIcons = (blocks, style) =>
  blocks.map((b) => ({
    ...b,
    heading: b.heading && style.icons && b.icon ? `${b.icon} ${b.heading}` : b.heading,
    spoiler: false,
  }));

/** The most a list of short items may take to go on one line ("Przelew, BLIK, Gotówka przy odbiorze"). */
const INLINE_LIST = 60;

/**
 * A section with one line of its own as that line after its heading: "Price: 250 zł", "Payment: transfer, BLIK, cash"
 * (a list of a few short items, without lines under them); else null – it keeps its heading above it.
 * @param {any} b a block
 */
export function inlineLine(b) {
  if (!b.heading || b.parts.length !== 1) return null;
  const [x] = b.parts;
  if (x.p !== undefined) return /\n/.test(String(x.p).trim()) ? null : String(x.p).trim();
  const items = x.list.map(String);
  if (!items.length || items.some((it) => it.includes("\n"))) return null;
  if (items.length === 1) return items[0];
  // a phrase with its own comma reads apart with a dot
  const joined = items.join(items.some((it) => it.includes(",")) ? " · " : ", ");
  return [...joined].length <= INLINE_LIST ? joined : null;
}

/**
 * Blocks with a section of one line put on the line of its heading ("💰 **Price:** 250 zł"; in capitals where plain
 * text's headings are). @param {any[]} blocks @param {any} style @param {string} format
 */
const inlined = (blocks, style, format) =>
  blocks.map((b) => {
    const line = inlineLine(b);
    if (line === null) return b;
    const own = String(b.heading).replace(/:\s*$/, "");
    const head = format === "text" && (style.headings || "upper") === "upper" ? own.toLocaleUpperCase() : own;
    const icon = style.icons && b.icon ? `${b.icon} ` : "";
    return { ...b, heading: "", icon: "", parts: [{ p: `${icon}**${head}:** ${line}` }] };
  });

/** Blocks in the portal's format. @param {any[]} blocks @param {string} format @param {any} style */
export function formatBlocks(blocks, format, style) {
  const bs = inlined(blocks, style, format);
  if (format === "bbcode") return blocksToBBCode(withIcons(bs, style));
  if (format === "html") return blocksToHtml(withIcons(bs, style));
  return blocksToText(bs, style);
}

/** The line before a language's part of a description in several languages, as text. @param {any} template @param {string} lang */
export const langHeading = (template, lang) =>
  filled(tr(template, "langSeparator", lang) || "{{lang}}", { lang: langLabel(lang) });

/** The heading between two languages of one description. */
function separator(text, format) {
  if (format === "bbcode") return `[b]${text}[/b]`;
  if (format === "html") return `<p><strong>${escapeHtml(text)}</strong></p>`;
  return text;
}

/**
 * The offer's title in a language: the pattern for its type (the portal's own, else the template's), with
 * {{expansions}} (names, or how many when the title would be too long; ALL IN), {{insert}}, {{sleeves}}, {{items}}.
 * Over the portal's title limit it drops what it can (the sleeves, then the insert), then is cut with "…".
 * @param {any} offer @param {any} template @param {{ lang?: string, portal?: any, ctx?: any }} [opts]
 */
export function sellTitle(offer, template, { lang = BASE, portal = null, ctx = {} } = {}) {
  const t = localizeTemplate(template, lang);
  const P = portalTexts(template, portal, lang);
  const field = TITLE_FIELDS[offer.type] || TITLE_FIELDS.game;
  const pattern = P.field(field) || t[field] || "{{game}}";
  const vars = offerVars(offer, t, ctx);
  const exps = (offer.items || []).filter((x) => x.kind === "expansion").map((x) => x.name);
  const long = offer.allIn
    ? t.titleAllIn || ""
    : exps.length
      ? piece(t.titleExpansions || "", { names: exps.join(" + "), n: exps.length })
      : "";
  const short = offer.allIn ? long : exps.length ? piece(t.titleExpansionsShort || "", { n: exps.length }) : "";
  const parts = {
    expansions: long,
    insert: offer.type !== "insert" && offer.inserts?.length ? t.titleWithInsert || "" : "",
    sleeves: offer.sleeves?.length ? t.titleWithSleeves || "" : "",
  };
  // a title is never left out: a value the offer doesn't have is just empty
  const loose = pattern.replace(/\{\{\s*(\w+)\s*\}\}/g, "{{$1?}}");
  const make = () => tidy(filled(loose, { ...vars, ...parts }));
  const max = Number(portal?.titleMax) || 0;
  let title = make();
  if (!max) return title;
  for (const step of [() => (parts.expansions = short), () => (parts.sleeves = ""), () => (parts.insert = "")]) {
    if ([...title].length <= max) return title;
    step();
    title = make();
  }
  return cut(title, max);
}

/**
 * A list post's title in a language: its pattern (the portal's own, else the template's) with {{games}} (the games
 * still for sale) and {{count}}; over the portal's title limit the short pattern, then cut with "…".
 * @param {any} list @param {any} template @param {{ lang?: string, portal?: any, ctx?: any }} [opts]
 */
export function listTitle(list, template, { lang = BASE, portal = null, ctx = {} } = {}) {
  const t = localizeTemplate(template, lang);
  const P = portalTexts(template, portal, lang);
  const vars = listVars(list, t, ctx);
  const make = (field) =>
    tidy(filled((P.field(field) || t[field] || "{{games}}").replace(/\{\{\s*(\w+)\s*\}\}/g, "{{$1?}}"), vars));
  const max = Number(portal?.titleMax) || 0;
  const title = make("titleList");
  if (!max || [...title].length <= max) return title;
  return cut(make("titleListShort"), max);
}

/**
 * The offer (or a list post, with a list template) as a portal gets it: { title, text, format, langs, blocks: [{ lang, blocks }], titleOver, textOver }. The
 * description has a part per language the portal is set to (`langs`, else `lang`), the template's separator between
 * them; the title is in the first one. `ctx.inLang(lang, offer)` -> { offer, ctx }: the offer and the context in one
 * language (names translated: the Sell page's offers); without it every language gets the same.
 * @param {any} offer @param {any} template @param {any} portal @param {{ lang?: string, ctx?: any }} [opts]
 */
export function renderOffer(offer, template, portal, { lang = BASE, ctx = {} } = {}) {
  const langs = portal?.langs?.length ? portal.langs : [lang];
  const format = portal?.format || "text";
  const style = styleFor(template, portal);
  /** @param {string} l */
  const at = (l) => (ctx.inLang ? ctx.inLang(l, offer) : { offer, ctx });
  const per = langs.map((l) => {
    const x = at(l);
    return { lang: l, blocks: sellBlocks(x.offer, template, { lang: l, portal, ctx: x.ctx }) };
  });
  const bodies = per.map((x) => {
    const body = formatBlocks(x.blocks, format, style);
    if (langs.length < 2) return body;
    const sep = langHeading(template, x.lang);
    return format === "html" ? separator(sep, format) + body : `${separator(sep, format)}\n\n${body}`;
  });
  const text = bodies.join(format === "html" ? "" : "\n\n");
  const first = at(langs[0]);
  const title = (template.kind === "list" ? listTitle : sellTitle)(first.offer, template, {
    lang: langs[0],
    portal,
    ctx: first.ctx,
  });
  return {
    title,
    text,
    format,
    langs,
    blocks: per,
    titleOver: !!portal?.titleMax && [...title].length > portal.titleMax,
    textOver: !!portal?.textMax && [...text].length > portal.textMax,
  };
}
