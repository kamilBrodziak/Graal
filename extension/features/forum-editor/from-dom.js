// @ts-check
// The rich editor's content (its DOM) -> the tree (tree.js), written to the forum's message box as BBCode. What
// render.js drew carries its tag (data-bb, data-arg, a pill's data-raw, a smiley's data-smiley); what the browser
// made while you typed (Enter's <div>, Ctrl+B's <b>, a colour's <font>) is read by its element. Only the node's plain
// properties are used, so the unit tests give it simple objects. The template editor (features/templates) reads its
// content with it too: its boxes' headers are marked data-ui and left out, its headings are <h3 data-bb="h">.

/** @typedef {import("./tree.js").Node} Node @typedef {import("./tree.js").TagNode} TagNode */
/**
 * @typedef {{ nodeType: number, nodeName: string, nodeValue?: string | null, childNodes: ArrayLike<DomLike>,
 *   getAttribute?: (name: string) => string | null, style?: { color?: string, fontSize?: string } }} DomLike
 */

const BY_ELEMENT = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", S: "s", STRIKE: "s", DEL: "s" };
/** Elements that start and end a line of their own. */
const BLOCKS = new Set(["DIV", "P", "BLOCKQUOTE", "PRE", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6"]);

const get = (/** @type {DomLike} */ el, /** @type {string} */ a) => el.getAttribute?.(a) ?? null;

/** rgb(255, 0, 0) -> #ff0000 (a colour the browser wrote), other values as they are. */
export function hexColor(/** @type {string} */ c) {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(c || "");
  if (!m) return c;
  return `#${[m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * The editor's root -> the tree. @param {DomLike} root @returns {Node[]}
 */
export function fromDom(root) {
  const out = kidsOf(root);
  // the line a last block ends isn't a line of the post
  const last = out[out.length - 1];
  if (last?.t === "text") {
    last.v = last.v.replace(/\n$/, "");
    if (!last.v) out.pop();
  }
  return out;
}

/** @param {DomLike} el @returns {Node[]} */
function kidsOf(el) {
  /** @type {Node[]} */
  const out = [];
  // an editor's own controls (a box's header: data-ui) aren't part of the text
  const kids = Array.from(el.childNodes || []).filter((k) => !(k.nodeType === 1 && get(k, "data-ui") != null));
  kids.forEach((k, i) => {
    const block = k.nodeType === 1 && BLOCKS.has(k.nodeName) && !get(k, "data-bb");
    const bbBlock = k.nodeType === 1 && ["BLOCKQUOTE", "PRE", "UL", "OL", "DIV", "H3"].includes(k.nodeName);
    // a block starts its own line
    if ((block || bbBlock) && i > 0 && !endsLine(out)) push(out, { t: "text", v: "\n" });
    for (const n of nodeOf(k)) push(out, n);
    // and the next text goes on the next line (a <br> ending the block already did)
    if ((block || bbBlock) && i < kids.length - 1 && !endsLine(out)) push(out, { t: "text", v: "\n" });
  });
  return out;
}

/** @param {Node[]} out */
const endsLine = (out) => {
  const last = out[out.length - 1];
  return !last || (last.t === "text" && last.v.endsWith("\n"));
};

/** @param {Node[]} out @param {Node} n */
function push(out, n) {
  const last = out[out.length - 1];
  if (n.t === "text" && last?.t === "text") last.v += n.v;
  else if (n.t !== "text" || n.v) out.push(n);
}

/** @param {DomLike} el @returns {Node[]} */
function nodeOf(el) {
  if (el.nodeType === 3)
    return [
      {
        t: "text",
        v: String(el.nodeValue || "")
          .replace(/\u00a0/g, " ")
          .replace(/\u200b/g, ""),
      },
    ];
  if (el.nodeType !== 1) return [];
  const raw = get(el, "data-raw");
  if (raw != null) return [{ t: "raw", v: raw, name: /^\[([a-z0-9_*]+)/i.exec(raw)?.[1]?.toLowerCase() || "" }];
  const smiley = get(el, "data-smiley");
  if (smiley != null) return [{ t: "text", v: smiley }];
  const name = el.nodeName;
  if (name === "BR") return [{ t: "text", v: "\n" }];
  const bb = get(el, "data-bb");
  const arg = get(el, "data-arg") ?? "";
  if (name === "IMG") {
    const src = get(el, "src") || "";
    return /^https?:\/\//i.test(src)
      ? [{ t: "tag", name: "img", arg: bb === "img" ? arg : "", kids: [{ t: "text", v: src }] }]
      : [];
  }
  if (name === "PRE" || bb === "code")
    return [{ t: "tag", name: "code", arg: bb === "code" ? arg : "", kids: textKids(el) }];
  if (name === "UL" || name === "OL") return [listOf(el, bb === "list" ? arg : name === "OL" ? "=1" : "")];
  if (bb === "url" || name === "A") {
    const href = get(el, "href") || "";
    const kids = kidsOf(el);
    if (bb === "url") return [{ t: "tag", name: "url", arg, kids }];
    // (a template's link can go to a variable: {{tipLink}})
    if (!/^(https?:\/\/|\{\{[\w$.]+\}\}$)/i.test(href)) return kids;
    const same = kids.length === 1 && kids[0].t === "text" && kids[0].v === href;
    return [{ t: "tag", name: "url", arg: same ? "" : `=${href}`, kids }];
  }
  if (bb) {
    const kids = kidsOf(el);
    // the line breaks render.js didn't draw at a quote's start and end (the forum leaves them out)
    if (get(el, "data-lead") != null) kids.unshift({ t: "text", v: "\n" });
    if (get(el, "data-trail") != null) kids.push({ t: "text", v: "\n" });
    return [{ t: "tag", name: bb, arg, kids: joinText(kids) }];
  }
  if (name in BY_ELEMENT)
    return [{ t: "tag", name: BY_ELEMENT[/** @type {keyof typeof BY_ELEMENT} */ (name)], arg: "", kids: kidsOf(el) }];
  if (name === "BLOCKQUOTE") return [{ t: "tag", name: "quote", arg: "", kids: kidsOf(el) }];
  // a colour the browser put in (<font color>, a pasted span's style)
  const color = get(el, "color") || el.style?.color || "";
  if (color) return [{ t: "tag", name: "color", arg: `=${hexColor(color)}`, kids: kidsOf(el) }];
  return kidsOf(el);
}

/** Text nodes side by side made one. @param {Node[]} kids */
function joinText(kids) {
  /** @type {Node[]} */
  const out = [];
  for (const k of kids) push(out, k.t === "text" ? { ...k } : k);
  return out;
}

/** @param {DomLike} el @returns {Node[]} */
function textKids(el) {
  const text = (/** @type {DomLike} */ n) =>
    n.nodeType === 3
      ? String(n.nodeValue || "")
      : n.nodeName === "BR"
        ? "\n"
        : Array.from(n.childNodes || [])
            .map(text)
            .join("");
  const v = text(el).replace(/\u00a0/g, " ");
  return v ? [{ t: "text", v }] : [];
}

/** <ul> / <ol> -> [list] with an item per <li>; text outside the items stays before them. @returns {TagNode} */
function listOf(/** @type {DomLike} */ el, /** @type {string} */ arg) {
  /** @type {TagNode} */
  const list = { t: "tag", name: "list", arg, kids: [] };
  for (const k of Array.from(el.childNodes || [])) {
    if (k.nodeType === 1 && k.nodeName === "LI") {
      const kids = kidsOf(k);
      const last = kids[kids.length - 1];
      if (last?.t === "text") {
        last.v = last.v.replace(/\n+$/, "");
        if (!last.v) kids.pop();
      }
      list.kids.push({ t: "tag", name: "*", arg: "", kids });
    } else if (k.nodeType === 1 && (k.nodeName === "UL" || k.nodeName === "OL")) {
      // a list nested straight in a list (Tab in Chrome): it belongs to the item before
      const prev = /** @type {TagNode | undefined} */ (list.kids[list.kids.length - 1]);
      const sub = listOf(
        k,
        get(k, "data-bb") === "list" ? (get(k, "data-arg") ?? "") : k.nodeName === "OL" ? "=1" : "",
      );
      if (prev) prev.kids.push({ t: "text", v: "\n" }, sub);
      else list.kids.push({ t: "tag", name: "*", arg: "", kids: [sub] });
    }
  }
  return list;
}
