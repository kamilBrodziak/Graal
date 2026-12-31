// @ts-check
// Section templates · an offer (or a list post) written with its template for a portal: the sections it shows –
// for the offer's type, on that portal, not switched off by the offer –, each in the portal's language (the
// section's version in it, else every language's), filled with the offer's variables (scope.js); in the portal's
// format: plain text in the template's text style (the portal's own where it has one), BBCode or HTML. A section of
// one line goes after its heading ("💰 Price: 250 zł"). A portal in several languages gets the description once per
// language, the template's separator before each; the title is in the first one. A text with the game's facts from BGG
// ends with a line naming it (games/credit.js).
import { BASE } from "../../../core/lang.js";
import { escapeHtml } from "../../../core/md.js";
import { fillSections } from "../../templates/sections.js";
import { toBBCode, toHtml, toStyledText, splitIcon } from "../../templates/engine/output.js";
import { offerScope, listScope } from "./scope.js";
import { bggCredit } from "../../games/credit.js";
import { DEFAULT_STYLE } from "../template/defaults.js";
import { sellTitle, listTitle, langHeading } from "../template/render.js";

/** @typedef {import("../../forum-editor/tree.js").Node} OutNode @typedef {import("../../forum-editor/tree.js").TagNode} TagNode */

/** The most a list of short items may take to go on one line ("Przelew, BLIK, Gotówka przy odbiorze"). */
const INLINE_LIST = 60;

/** The variables BGG fills in: a text with one of them, not typed by you, names BGG as its source. */
const BGG_VARS = ["blurb", "players", "playtime", "age", "year", "designer", "publisher", "bggUrl"];

/** The text style a portal gets (the template's, with the portal's own changes). @param {any} template @param {any} [portal] */
export const styleFor = (template, portal) => ({
  ...DEFAULT_STYLE,
  ...(template.style || {}),
  ...((portal && template.portals?.[portal.id]?.style) || {}),
});

/**
 * The sections an offer (a list post, with a list template) shows on a portal, in a language: [{ id, nodes }].
 * @param {any} record @param {any} template
 * @param {{ portal?: any, lang?: string, ctx?: any, onVar?: (path: string) => void }} [opts] onVar: templates/sections.js
 */
export function sellSections(record, template, { portal = null, lang = BASE, ctx = {}, onVar } = {}) {
  const list = template.kind === "list";
  const scope = list
    ? listScope(
        record,
        template,
        {
          ...ctx,
          title: (/** @type {any} */ o) =>
            offerTitle(o, ctx.offerTemplate, { lang, portal: portal && { ...portal, titleMax: 0 }, ctx }),
        },
        { portal, lang },
      )
    : offerScope(record, template, ctx, { portal, lang });
  const type = record.type || "game";
  return fillSections(record, template, scope, {
    site: portal?.id || "",
    lang: lang === (template.lang || BASE) ? "" : lang,
    keep: (sec) => list || !sec.types?.length || sec.types.includes(type),
    onVar,
  });
}

/** Whether a node is a block (it starts a line of its own). @param {OutNode} n */
const isBlock = (n) => n.t === "tag" && ["list", "h", "quote", "spoiler", "code"].includes(n.name);
const plain = (/** @type {OutNode[]} */ xs) => xs.map((n) => (n.t === "tag" ? plain(n.kids) : n.v)).join("");

/**
 * A section of one line put on the line of its heading ("💰 **Price:** 250 zł"; in capitals where plain text's headings
 * are): one paragraph line, one list item, or a few short items without lines under them (joined with commas – a dot
 * when one has a comma of its own). Else as it is. @param {OutNode[]} nodes @param {any} style @param {string} format
 */
export function inlined(nodes, style, format) {
  const xs = nodes.filter((n) => n.t !== "text" || n.v.trim());
  const [h, ...rest] = xs;
  if (!h || h.t !== "tag" || h.name !== "h" || !rest.length) return nodes;
  /** @type {OutNode[] | null} */
  let line = null;
  if (rest.length === 1 && rest[0].t === "tag" && rest[0].name === "list") {
    const items = rest[0].kids
      .filter((k) => k.t === "tag" && k.name === "*")
      .map((k) => /** @type {TagNode} */ (k).kids);
    const flat = items.every(
      (k) => !k.some((x) => x.t === "tag" && x.name === "list") && !plain(k).trim().includes("\n"),
    );
    if (items.length && flat) {
      const texts = items.map((k) => plain(k).trim());
      const sep = texts.some((t) => t.includes(",")) ? " · " : ", ";
      if (items.length === 1 || [...texts.join(sep)].length <= INLINE_LIST)
        line = items.flatMap((k, i) => [
          ...(i ? [/** @type {OutNode} */ ({ t: "text", v: sep })] : []),
          ...trimNodes(k),
        ]);
    }
  } else if (!rest.some(isBlock)) {
    const body = trimNodes(nodes.slice(nodes.indexOf(h) + 1));
    if (!plain(body).includes("\n")) line = body;
  }
  if (!line) return nodes;
  const { icon, words } = splitIcon(plain(/** @type {TagNode} */ (h).kids).trim());
  const own = words.replace(/:\s*$/, "");
  const head = format === "text" && (style.headings || "upper") === "upper" ? own.toLocaleUpperCase() : own;
  return /** @type {OutNode[]} */ ([
    { t: "text", v: style.icons && icon ? `${icon} ` : "" },
    { t: "tag", name: "b", arg: "", kids: [{ t: "text", v: `${head}:` }] },
    { t: "text", v: " " },
    ...line,
  ]);
}

/** Nodes without the blank text at their ends. @param {OutNode[]} xs */
function trimNodes(xs) {
  const out = xs.map((x) => ({ ...x }));
  while (out[0]?.t === "text" && !out[0].v.trim()) out.shift();
  while (out.length && out[out.length - 1].t === "text" && !(/** @type {any} */ (out[out.length - 1]).v.trim()))
    out.pop();
  if (out[0]?.t === "text") out[0].v = out[0].v.replace(/^\s+/, "");
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\s+$/, "");
  return out;
}

/** A heading's icon left out where the text style says so (BBCode, HTML: plain text does it itself). @param {OutNode[]} nodes @param {any} style */
const withoutIcons = (nodes, style) =>
  style.icons
    ? nodes
    : nodes.map((n) =>
        n.t === "tag" && n.name === "h"
          ? /** @type {OutNode} */ ({ ...n, kids: [{ t: "text", v: splitIcon(plain(n.kids).trim()).words }] })
          : n,
      );

/** One section in the portal's format. @param {OutNode[]} nodes @param {string} format @param {any} style */
export function formatSection(nodes, format, style) {
  const xs = inlined(nodes, style, format);
  if (format === "bbcode") return toBBCode(withoutIcons(xs, style));
  if (format === "html") return toHtml(withoutIcons(xs, style));
  return toStyledText(xs, style);
}

/** The line naming BGG, in the portal's format (a section of its own, without an id: there's none to open). @param {string} lang @param {string} format */
const credit = (lang, format) => (format === "html" ? `<p>${escapeHtml(bggCredit(lang))}</p>` : bggCredit(lang));

/** The heading between two languages of one description. @param {string} text @param {string} format */
function separator(text, format) {
  if (format === "bbcode") return `[b]${text}[/b]`;
  if (format === "html") return `<p><strong>${escapeHtml(text)}</strong></p>`;
  return text;
}

/** The template's titles as the title functions read them: its inputs as variables, an offer's inputs as its values. @param {any} template */
const titleTemplate = (template) => ({
  ...template,
  vars: (template?.inputs || [])
    .filter((/** @type {any} */ i) => i.kind === "text")
    .map((/** @type {any} */ i) => ({ id: i.id, default: i.default ?? "" })),
});
const titleRecord = (/** @type {any} */ r) => ({ ...r, vars: r.inputs || {} });

/** An offer's title in a language for a portal (template/render.js sellTitle). @param {any} offer @param {any} template @param {any} [opts] */
export const offerTitle = (offer, template, opts = {}) =>
  template ? sellTitle(titleRecord(offer), titleTemplate(template), opts) : offer.game || "";

/**
 * The offer (or a list post, with a list template) as a portal gets it: { title, text, format, langs, parts: [{ lang,
 * sections: [{ id, text }] }], titleOver, textOver }. `ctx.inLang(lang, offer)` -> { offer, ctx }: the offer and the
 * context in one language (names translated); without it every language gets the same.
 * @param {any} record @param {any} template @param {any} portal @param {{ lang?: string, ctx?: any }} [opts]
 */
export function renderSell(record, template, portal, { lang = BASE, ctx = {} } = {}) {
  const langs = portal?.langs?.length ? portal.langs : [lang];
  const format = portal?.format || "text";
  const style = styleFor(template, portal);
  const at = (/** @type {string} */ l) => (ctx.inLang ? ctx.inLang(l, record) : { offer: record, ctx });
  const parts = langs.map((/** @type {string} */ l) => {
    const x = at(l);
    let fromBgg = false;
    const onVar = (/** @type {string} */ v) => {
      if (BGG_VARS.includes(v) && !x.offer.typed?.[v]) fromBgg = true;
    };
    const sections = sellSections(x.offer, template, { lang: l, portal, ctx: x.ctx, onVar })
      .map((s) => ({ id: s.id, text: formatSection(s.nodes, format, style) }))
      .filter((s) => s.text);
    if (fromBgg) sections.push({ id: "", text: credit(l, format) });
    return { lang: l, sections };
  });
  const bodies = parts.map((p) => {
    const body = p.sections.map((s) => s.text).join(format === "html" ? "" : "\n\n");
    if (langs.length < 2) return body;
    const sep = separator(langHeading(template, p.lang), format);
    return format === "html" ? sep + body : `${sep}\n\n${body}`;
  });
  const text = bodies.join(format === "html" ? "" : "\n\n");
  const first = at(langs[0]);
  const opts = { lang: langs[0], portal, ctx: first.ctx };
  const title =
    template.kind === "list"
      ? listTitle(titleRecord(first.offer), titleTemplate(template), opts)
      : offerTitle(first.offer, template, opts);
  return {
    title,
    text,
    format,
    langs,
    parts,
    titleOver: !!portal?.titleMax && [...title].length > portal.titleMax,
    textOver: !!portal?.textMax && [...text].length > portal.textMax,
  };
}
