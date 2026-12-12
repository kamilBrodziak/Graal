// @ts-check
// A forum post's BBCode as a tree, and back to the same BBCode: what the rich editor (editor/) shows and edits. The
// tags the forum knows become editable nodes; a tag it doesn't (or that isn't taught yet) stays a locked piece,
// written back as it was, so nothing in your post is lost. Smilies stay text here (render.js draws them).

/**
 * @typedef {{ t: "text", v: string }} TextNode
 * @typedef {{ t: "raw", v: string, name: string }} RawNode  a tag kept as it was (unknown, or one shown as a pill)
 * @typedef {{ t: "tag", name: string, arg: string, kids: Node[], lead?: string, trail?: string }} TagNode
 *   arg: what follows the name in the opening tag, as written ("=red", '="Jan" post_id=5', " u=12"); lead: a
 *   list's text before its first item; trail: an item's whitespace before the next one
 * @typedef {TextNode | RawNode | TagNode} Node
 */

/** phpBB's own tags (besides the forum's buttons); [img] / [url] / [flash] only when the page allows them. */
export const CORE_TAGS = ["b", "i", "u", "quote", "code", "list", "img", "url", "email", "size", "color"];
/** Tags shown as a locked pill though the forum knows them (what's inside isn't text you edit). */
export const ATOMIC_TAGS = ["smention", "attachment", "flash"];
/** What's inside is written as it is: no tags. */
const LITERAL = new Set(["code"]);

const TOKEN = /\[(\/?)([a-z][a-z0-9_]*|\*)((?:=|\s)[^\]\n]*)?\]/gi;

/**
 * @typedef {{ close: boolean, name: string, arg: string, at: number, end: number }} Token
 * @param {string} s @returns {Token[]}
 */
function tokens(s) {
  /** @type {Token[]} */
  const out = [];
  for (const m of s.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    out.push({ close: !!m[1], name: m[2].toLowerCase(), arg: m[3] || "", at, end: at + m[0].length });
  }
  return out;
}

/**
 * BBCode -> the tree. known: the tags the forum renders (lower case); a tag outside it that is closed later stays a
 * locked piece (a raw node); a tag never closed is text, as the forum shows it.
 * @param {string} bb @param {{ known: Iterable<string> }} opts @returns {Node[]}
 */
export function parse(bb, { known }) {
  const s = String(bb ?? "").replace(/\r\n?/g, "\n");
  const knownSet = new Set([...known].map((k) => k.toLowerCase()));
  const toks = tokens(s);
  return parseRange(s, toks, 0, toks.length, 0, s.length, knownSet);
}

/** The index of the token closing toks[i] (same name, nesting counted), or -1. */
function closeOf(toks, i, end) {
  const name = toks[i].name;
  let depth = 0;
  for (let j = i + 1; j < end; j++) {
    const t = toks[j];
    if (t.name !== name) continue;
    if (!t.close) depth++;
    else if (depth === 0) return j;
    else depth--;
  }
  return -1;
}

/** Nodes for the text s[from, to), whose tags are toks[i0, i1). */
function parseRange(s, toks, i0, i1, from, to, known) {
  /** @type {Node[]} */
  const out = [];
  let pos = from;
  const text = (/** @type {number} */ until) => {
    if (until > pos) pushText(out, s.slice(pos, until));
  };
  for (let i = i0; i < i1; i++) {
    const t = toks[i];
    if (t.close || t.name === "*") continue;
    const c = closeOf(toks, i, i1);
    if (c < 0) continue;
    const close = toks[c];
    text(t.at);
    if (ATOMIC_TAGS.includes(t.name) || !known.has(t.name)) {
      out.push({ t: "raw", v: s.slice(t.at, close.end), name: t.name });
    } else if (LITERAL.has(t.name)) {
      out.push({ t: "tag", name: t.name, arg: t.arg, kids: textKids(s.slice(t.end, close.at)) });
    } else if (t.name === "list") {
      out.push(listNode(s, toks, i, c, known));
    } else {
      out.push({ t: "tag", name: t.name, arg: t.arg, kids: parseRange(s, toks, i + 1, c, t.end, close.at, known) });
    }
    pos = close.end;
    i = c;
  }
  text(to);
  return out;
}

/** [list…]…[/list]: its items ([*]), each up to the next item at the same depth. @returns {TagNode} */
function listNode(s, toks, i, c, known) {
  const open = toks[i];
  /** @type {number[]} the [*] tokens of this list (not of a list inside it) */
  const stars = [];
  for (let j = i + 1; j < c; j++) {
    const t = toks[j];
    if (t.name === "*" && !t.close) stars.push(j);
    else if (!t.close && t.name !== "*") {
      const cj = closeOf(toks, j, c);
      if (cj > 0) j = cj;
    }
  }
  const end = toks[c].at;
  if (!stars.length) return { t: "tag", name: "list", arg: open.arg, kids: textKids(s.slice(open.end, end)), lead: "" };
  /** @type {TagNode} */
  const list = { t: "tag", name: "list", arg: open.arg, kids: [], lead: s.slice(open.end, toks[stars[0]].at) };
  stars.forEach((j, k) => {
    const from = toks[j].end;
    const nextAt = k + 1 < stars.length ? toks[stars[k + 1]].at : end;
    // a [/*] some editors write ends the item's text
    let to = nextAt;
    let lastTok = k + 1 < stars.length ? stars[k + 1] : c;
    const closeStar = toks.slice(j + 1, lastTok).findIndex((t) => t.close && t.name === "*");
    if (closeStar >= 0) {
      to = toks[j + 1 + closeStar].at;
      lastTok = j + 1 + closeStar;
    }
    const body = s.slice(from, to);
    const trail = /\s*$/.exec(body)?.[0] || "";
    const kids = parseRange(s, toks, j + 1, lastTok, from, to - trail.length, known);
    list.kids.push({ t: "tag", name: "*", arg: "", kids, trail: s.slice(to - trail.length, nextAt) });
  });
  return list;
}

/** @param {string} v @returns {Node[]} */
const textKids = (v) => (v ? [{ t: "text", v }] : []);

/** @param {Node[]} out @param {string} v */
function pushText(out, v) {
  const last = out[out.length - 1];
  if (last?.t === "text") last.v += v;
  else out.push({ t: "text", v });
}

/** The tree -> BBCode. @param {Node[]} nodes @returns {string} */
export function serialize(nodes) {
  let out = "";
  for (const n of nodes || []) {
    if (n.t === "text" || n.t === "raw") out += n.v;
    else if (n.name === "list") out += listBB(n);
    else out += `[${n.name}${n.arg}]${serialize(n.kids)}[/${n.name}]`;
  }
  return out;
}

/** @param {TagNode} n */
function listBB(n) {
  const items = n.kids.filter((k) => k.t === "tag" && k.name === "*");
  if (!items.length) return `[list${n.arg}]${serialize(n.kids)}[/list]`;
  const body = items
    .map((it) => {
      const item = /** @type {TagNode} */ (it);
      return `[*]${serialize(item.kids)}${item.trail ?? "\n"}`;
    })
    .join("");
  return `[list${n.arg}]${n.lead ?? "\n"}${body}[/list]`;
}

/**
 * The tags left locked because the forum doesn't know them (yet): the names, each once, in the order they're
 * written. Pills (ATOMIC_TAGS) aren't among them, nor tags already found unsupported (they stay locked quietly).
 * @param {Node[]} nodes @param {Iterable<string>} [unsupported] @returns {string[]}
 */
export function unknownTags(nodes, unsupported = []) {
  const skip = new Set([...ATOMIC_TAGS, ...unsupported]);
  /** @type {string[]} */
  const out = [];
  const walk = (/** @type {Node[]} */ xs) => {
    for (const n of xs) {
      if (n.t === "raw" && !skip.has(n.name) && !out.includes(n.name)) out.push(n.name);
      if (n.t === "tag") walk(n.kids);
    }
  };
  walk(nodes);
  return out;
}

/**
 * The first opening tag of each name, as written (for testing it on the forum: "[color=red]").
 * @param {Node[]} nodes @param {string[]} names @returns {Record<string, string>}
 */
export function openingTags(nodes, names) {
  /** @type {Record<string, string>} */
  const out = {};
  const walk = (/** @type {Node[]} */ xs) => {
    for (const n of xs) {
      if (n.t === "raw" && names.includes(n.name) && !out[n.name])
        out[n.name] = /^\[[^\]]*\]/.exec(n.v)?.[0] || `[${n.name}]`;
      if (n.t === "tag") walk(n.kids);
    }
  };
  walk(nodes);
  return out;
}

/**
 * The tags the editor treats as the forum's: phpBB's own (less what this page turns off), the page's buttons and
 * the tags taught as working.
 * @param {{ tags?: string[], img?: boolean, url?: boolean, flash?: boolean }} page what the page offers
 * @param {Record<string, boolean>} [taught] @returns {Set<string>}
 */
export function knownTags(page, taught = {}) {
  const off = new Set();
  if (page.img === false) off.add("img");
  if (page.url === false) off.add("url");
  const out = new Set(CORE_TAGS.filter((t) => !off.has(t)));
  for (const t of page.tags || []) out.add(t.toLowerCase());
  if (page.flash) out.add("flash");
  for (const [t, ok] of Object.entries(taught)) if (ok) out.add(t);
  return out;
}
