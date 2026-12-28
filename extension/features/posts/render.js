// @ts-check
// Posts · a post written with its template for the place it goes to: the forum (BBCode), Facebook (plain text: it has
// no formatting) or BGG's forums (BGG's own markup). Each section in the post's language, filled with its variables
// (scope.js); one left with nothing but its heading isn't there.
import { tr, BASE } from "../../core/lang.js";
import { bbcodeToHtml } from "../../core/bbcode.js";
import { escapeHtml } from "../../core/md.js";
import { argValue } from "../forum-editor/render.js";
import { parse } from "../templates/engine/syntax.js";
import { fill } from "../templates/engine/fill.js";
import { fillSections } from "../templates/sections.js";
import { toBBCode, toStyledText } from "../templates/engine/output.js";
import { DEFAULT_STYLE } from "../sell/template/defaults.js";

/** @typedef {import("../forum-editor/tree.js").Node} OutNode @typedef {import("../forum-editor/tree.js").TagNode} TagNode */

/** Where a post can go. @type {{ id: string, name: string, format: "bbcode" | "text" | "bgg" }[]} */
export const PLACES = [
  { id: "forum", name: "Forum", format: "bbcode" },
  { id: "facebook", name: "Facebook", format: "text" },
  { id: "bgg", name: "BGG", format: "bgg" },
];

const GAME_URL = /^https:\/\/boardgamegeek\.com\/boardgame\/(\d+)$/;
const hrefOf = (/** @type {TagNode} */ n) => argValue(n.arg);

/** Plain text puts a link's address after its words: a list of games would be mostly addresses, so theirs go. @param {OutNode[]} nodes @returns {OutNode[]} */
const withoutGameLinks = (nodes) =>
  nodes.flatMap((n) => {
    if (n.t !== "tag") return [n];
    const kids = withoutGameLinks(n.kids);
    return n.name === "url" && GAME_URL.test(hrefOf(n)) ? kids : [{ ...n, kids }];
  });

/**
 * BGG's markup: bold, italic, underline and links as BBCode, a game's link as [thing=id], lists as lines with a
 * bullet; other formatting keeps only its words. BGG drops a text from its "<" on, so there's none in it.
 * @param {OutNode[]} nodes
 */
export function toBgg(nodes) {
  const walk = (/** @type {OutNode[]} */ xs, /** @type {number} */ depth) =>
    xs.map((n) => (n.t === "tag" ? tag(n, depth) : n.v.replace(/</g, "‹"))).join("");
  /** @param {TagNode} n @param {number} depth @returns {string} */
  const tag = (n, depth) => {
    if (n.name === "list") {
      const items = n.kids.filter((k) => k.t === "tag" && k.name === "*");
      const lines = items.map(
        (k, i) =>
          `${"    ".repeat(depth)}${argValue(n.arg) ? `${i + 1}.` : depth ? "–" : "•"} ${walk(/** @type {TagNode} */ (k).kids, depth + 1).trim()}`,
      );
      return `\n${lines.join("\n")}\n`;
    }
    const inner = walk(n.kids, depth);
    if (n.name === "h") return `\n\n[b]${inner}[/b]\n`;
    if (["b", "i", "u"].includes(n.name)) return `[${n.name}]${inner}[/${n.name}]`;
    if (n.name !== "url") return inner;
    const id = GAME_URL.exec(hrefOf(n))?.[1];
    return id ? `[thing=${id}]${inner}[/thing]` : `[url=${hrefOf(n) || inner}]${inner}[/url]`;
  };
  return walk(nodes, 0)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/(\[\/b\]\n)\n+(?=•|1\.)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** One section as a place gets it, and as Graal's preview draws it. @param {OutNode[]} nodes @param {string} format */
function written(nodes, format) {
  if (format === "text") {
    const text = toStyledText(withoutGameLinks(nodes), DEFAULT_STYLE);
    return { text, html: `<div class="txt">${escapeHtml(text)}</div>` };
  }
  const bb = toBBCode(nodes);
  return { text: format === "bgg" ? toBgg(nodes) : bb, html: bbcodeToHtml(bb) };
}

/**
 * The post: { title, format, blocks: [{ id, text, html }], text }. @param {any} template @param {Record<string, any>} scope
 * @param {{ place: string, lang: string }} to
 */
export function renderPost(template, scope, { place, lang }) {
  const { format } = PLACES.find((p) => p.id === place) || PLACES[0];
  const base = template.lang || BASE;
  const blocks = fillSections({}, template, scope, { site: place, lang: lang === base ? "" : lang })
    .map((s) => ({ id: s.id, ...written(s.nodes, format) }))
    .filter((b) => b.text);
  const title = toStyledText(fill(parse(tr(template, "title", lang) || ""), scope), DEFAULT_STYLE);
  return { title: title.replace(/\s+/g, " ").trim(), format, blocks, text: blocks.map((b) => b.text).join("\n\n") };
}
