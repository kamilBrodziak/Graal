// @ts-check
// A filled template (fill.js: formatting only) written for where it goes: BBCode for the forum, HTML for Printables
// and MakerWorld, plain text for a portal without formatting. A site's look says how a heading shows (`heading`: "bold"
// – a bold line, "big" – larger and bold) – the same text, styled the way each site takes it.
import { escapeHtml } from "../../../core/md.js";
import { serialize } from "../../forum-editor/tree.js";
import { argValue, safeUrl } from "../../forum-editor/render.js";

/** @typedef {import("../../forum-editor/tree.js").Node} OutNode @typedef {import("../../forum-editor/tree.js").TagNode} TagNode */
/** @typedef {{ heading?: "bold" | "big" }} Look */

/** Up to one blank line between blocks, nothing at the ends. @param {string} s */
const tidy = (s) =>
  s
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** BBCode (the forum): headings as the look says, a blank line before each. @param {OutNode[]} nodes @param {Look} [look] */
export function toBBCode(nodes, look = {}) {
  const map = (/** @type {OutNode[]} */ xs) =>
    xs.map((n) => {
      if (n.t !== "tag") return n;
      if (n.name !== "h") return { ...n, kids: map(n.kids) };
      const inner = serialize(map(n.kids));
      const v = look.heading === "big" ? `[size=150][b]${inner}[/b][/size]` : `[b]${inner}[/b]`;
      return /** @type {OutNode} */ ({ t: "text", v: `\n\n${v}\ue000` });
    });
  // a heading ends its line (the text after it starts the next one, however it was written)
  const text = serialize(map(nodes)).replace(/\ue000\n?/g, "\n");
  return tidy(text.replace(/\n*(\[list[^\]]*\])/g, "\n$1"));
}

/** HTML (Printables, MakerWorld): paragraphs, <br> for a line break, headings, lists, links. @param {OutNode[]} nodes */
export function toHtml(nodes) {
  return blocksHtml(nodes);
}

const BLOCK = new Set(["list", "h", "quote", "spoiler", "code"]);

/** Nodes as HTML blocks: the inline content between blocks makes paragraphs (a blank line starts a new one). */
function blocksHtml(/** @type {OutNode[]} */ nodes) {
  let out = "";
  let para = "";
  const flush = () => {
    const p = para.replace(/^(<br>)+|(<br>)+$/g, "").trim();
    if (p) out += `<p>${p}</p>`;
    para = "";
  };
  for (const n of nodes) {
    if (n.t === "text" || n.t === "raw") {
      const parts = n.v.split(/\n[ \t]*\n+/);
      parts.forEach((part, i) => {
        if (i > 0) flush();
        para += escapeHtml(part).replace(/\n/g, "<br>");
      });
    } else if (BLOCK.has(n.name)) {
      flush();
      out += blockHtml(n);
    } else para += inlineHtml(n);
  }
  flush();
  return out;
}

function blockHtml(/** @type {TagNode} */ n) {
  if (n.name === "h") return `<h3>${inlineOf(n.kids)}</h3>`;
  if (n.name === "list") {
    const tag = argValue(n.arg) ? "ol" : "ul";
    const items = n.kids
      .filter((k) => k.t === "tag" && k.name === "*")
      .map((k) => `<li>${itemHtml(/** @type {TagNode} */ (k).kids)}</li>`);
    return items.length ? `<${tag}>${items.join("")}</${tag}>` : "";
  }
  if (n.name === "quote") return `<blockquote>${blocksHtml(n.kids)}</blockquote>`;
  if (n.name === "code") return `<pre>${escapeHtml(textOf(n.kids))}</pre>`;
  // a spoiler: the sites have none, its content shows
  return blocksHtml(n.kids);
}

/** A list item: its text, and a list inside it. */
function itemHtml(/** @type {OutNode[]} */ kids) {
  let out = "";
  let text = "";
  const flush = () => {
    const t = text.replace(/^(<br>)+|(<br>)+$/g, "").trim();
    if (t) out += `<p>${t}</p>`;
    text = "";
  };
  for (const k of kids) {
    if (k.t === "tag" && k.name === "list") {
      flush();
      out += blockHtml(k);
    } else text += k.t === "tag" ? inlineHtml(k) : escapeHtml(k.v).replace(/\n/g, "<br>");
  }
  flush();
  return out;
}

const inlineOf = (/** @type {OutNode[]} */ kids) =>
  kids.map((k) => (k.t === "tag" ? inlineHtml(k) : escapeHtml(k.v).replace(/\n/g, "<br>"))).join("");

function inlineHtml(/** @type {TagNode} */ n) {
  const inner = inlineOf(n.kids);
  switch (n.name) {
    case "b":
      return `<strong>${inner}</strong>`;
    case "i":
      return `<em>${inner}</em>`;
    case "u":
      return `<u>${inner}</u>`;
    case "s":
      return `<s>${inner}</s>`;
    case "url": {
      const href = safeUrl(argValue(n.arg) || textOf(n.kids));
      return href
        ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${inner}</a>`
        : inner;
    }
    case "img": {
      const src = safeUrl(textOf(n.kids));
      return src ? `<img src="${escapeHtml(src)}" alt="">` : "";
    }
    default:
      // a colour or a size: the sites keep the words, not the look
      return inner;
  }
}

const textOf = (/** @type {OutNode[]} */ kids) => kids.map((k) => (k.t === "tag" ? textOf(k.kids) : k.v)).join("");

/** Plain text (a portal without formatting): headings on their own line, "• " items, a link's address after it. @param {OutNode[]} nodes */
export function toText(nodes) {
  const walk = (/** @type {OutNode[]} */ xs, /** @type {string} */ pad) =>
    xs
      .map((n) => {
        if (n.t !== "tag") return n.v;
        if (n.name === "h") return `\n\n${walk(n.kids, pad)}\ue000`;
        if (n.name === "list")
          return `\ue001${n.kids
            .filter((k) => k.t === "tag" && k.name === "*")
            .map((k) => `${pad}• ${walk(/** @type {TagNode} */ (k).kids, `${pad}  `).trim()}`)
            .join("\n")}\n`;
        if (n.name === "url") {
          const href = argValue(n.arg);
          const text = walk(n.kids, pad);
          return href && href !== text ? `${text} (${href})` : text;
        }
        return walk(n.kids, pad);
      })
      .join("");
  // a heading ends its line and a list starts on a line of its own, however the text around them was written
  return tidy(
    walk(nodes, "")
      .replace(/\ue000\n?/g, "\n")
      .replace(/\n?\ue001/g, "\n"),
  );
}

/**
 * @typedef {{ headings?: string, icons?: boolean, bullet?: string }} TextStyle
 *   headings: "upper" (in capitals), "plain" or "line" (underlined); icons: a heading's icon kept; bullet: the items'
 */

/** A heading's icon (the emoji it starts with) and its words. @param {string} text */
export function splitIcon(text) {
  const m = /^((?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\u200d|\ufe0f|\u20e3)+)\s*/u.exec(text);
  return m ? { icon: m[1], words: text.slice(m[0].length) } : { icon: "", words: text };
}

/**
 * Plain text in a portal's text style (a portal without formatting): headings in capitals, plain or underlined (their
 * icon kept or not), the style's bullet before an item, the lines under an item indented a level each; bold and
 * italics go, a link keeps its address ("label: address"). @param {OutNode[]} nodes @param {TextStyle} [style]
 */
export function toStyledText(nodes, style = {}) {
  const { headings = "upper", icons = true, bullet = "•" } = style;
  const subs = [bullet === "–" ? "·" : "–", "◦"];
  const inline = (/** @type {OutNode[]} */ xs) =>
    xs
      .map((n) => {
        if (n.t !== "tag") return n.v;
        if (n.name === "url") {
          const href = argValue(n.arg);
          const text = inline(n.kids);
          return href && href !== text ? `${text}: ${href}` : text;
        }
        if (n.name === "list") return "";
        return inline(n.kids);
      })
      .join("");
  /** a list's items, each with its lines under it @param {TagNode} list @param {number} depth */
  const items = (list, depth) =>
    list.kids
      .filter((k) => k.t === "tag" && k.name === "*")
      .flatMap((k) => {
        const kids = /** @type {TagNode} */ (k).kids;
        const mark = depth ? `${"    ".repeat(depth)}${subs[Math.min(depth, subs.length) - 1]}` : bullet;
        const text = inline(kids.filter((x) => !(x.t === "tag" && x.name === "list"))).trim();
        const under = kids
          .filter((x) => x.t === "tag" && x.name === "list")
          .flatMap((x) => items(/** @type {TagNode} */ (x), depth + 1));
        return [`${mark} ${text}`, ...under];
      });
  let out = "";
  for (const n of nodes) {
    if (n.t !== "tag") out += n.v;
    else if (n.name === "h") {
      const { icon, words } = splitIcon(inline(n.kids).trim());
      const head = (icons && icon ? `${icon} ` : "") + (headings === "upper" ? words.toLocaleUpperCase() : words);
      out += `\ue010${head}${headings === "line" ? `\n${"━".repeat(Math.min(32, Math.max(8, [...head].length)))}` : ""}\ue011`;
    } else if (n.name === "list") out += `\ue011${items(n, 0).join("\n")}\ue011`;
    else if (n.name === "quote" || n.name === "spoiler" || n.name === "code")
      out += `\ue011${toStyledText(n.kids, style)}\ue011`;
    else out += inline([n]);
  }
  // a heading has a blank line before it, its content none; a list is on lines of its own, however the text around them was written
  return tidy(out.replace(/\s*\ue010\s*/g, "\n\n").replace(/[ \t]*(?:\n*\ue011\n*)+/g, "\n"));
}
