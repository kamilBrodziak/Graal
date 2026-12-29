// @ts-check
// A template's text and its tree. A template is BBCode (what the forum's rich editor writes: [b], [list], [url=…],
// [spoiler]…) with a few tags of its own:
//   {{feature.title}}  a variable (`|plays` after the name: a format)
//   [h]…[/h]           a heading (bold on the forum, a heading on Printables / MakerWorld)
//   [each=features as=feature sep=", "]…[/each]   repeated for each item of a list (`sep`: between the items)
//   [if=sleeves]…[else]…[/if]                     only if (and otherwise); =!x not, =x>3 more than, =site=forum is
// The tree is tree.js's (text / tag nodes) with variables as their own nodes and an [if]'s otherwise part in `else`.
import { parse as parseBB } from "../../forum-editor/tree.js";

/**
 * @typedef {{ t: "text", v: string }} TextNode
 * @typedef {{ t: "var", path: string, fmt: string }} VarNode
 * @typedef {{ t: "raw", v: string, name: string }} RawNode
 * @typedef {{ t: "tag", name: string, arg: string, kids: Node[], else?: Node[], lead?: string, trail?: string }} TagNode
 * @typedef {TextNode | VarNode | RawNode | TagNode} Node
 */

/** The formatting a template may use (the forum's tags and the templates' own). */
export const TEMPLATE_TAGS = [
  "b",
  "i",
  "u",
  "s",
  "url",
  "list",
  "quote",
  "spoiler",
  "color",
  "size",
  "code",
  "img",
  "h",
];
/** The templates' own tags, besides the formatting. */
export const LOGIC_TAGS = ["each", "if", "then", "else"];

const VAR = /\{\{\s*([\w$]+(?:\.[\w$]+)*)\s*(?:\|\s*(\w+)\s*)?\}\}/g;

/** A template's text -> its tree. @param {string} text @returns {Node[]} */
export function parse(text) {
  const nodes = /** @type {Node[]} */ (parseBB(String(text ?? ""), { known: [...TEMPLATE_TAGS, ...LOGIC_TAGS] }));
  return normalize(nodes);
}

/** @param {Node[]} nodes @returns {Node[]} */
function normalize(nodes) {
  /** @type {Node[]} */
  const out = [];
  for (const n of nodes) {
    if (n.t === "text") out.push(...splitVars(n.v));
    else if (n.t === "raw") out.push(...(/^\{\{/.test(n.v) ? splitVars(n.v) : [n]));
    else if (n.t === "tag" && n.name === "if") out.push(ifNode(n));
    // a condition's part outside a condition (the browser copied it into a new line): its content as it is
    else if (n.t === "tag" && (n.name === "then" || n.name === "else")) out.push(...normalize(n.kids));
    else if (n.t === "tag") out.push({ ...n, kids: normalize(n.kids) });
    else out.push(n);
  }
  return out;
}

/** Text with its {{variables}} as nodes. @param {string} v @returns {Node[]} */
function splitVars(v) {
  /** @type {Node[]} */
  const out = [];
  let pos = 0;
  for (const m of v.matchAll(VAR)) {
    const at = m.index ?? 0;
    if (at > pos) out.push({ t: "text", v: v.slice(pos, at) });
    out.push({ t: "var", path: m[1], fmt: m[2] || "" });
    pos = at + m[0].length;
  }
  if (pos < v.length) out.push({ t: "text", v: v.slice(pos) });
  return out;
}

/**
 * An [if]: its "then" and "otherwise" parts – written [if=x]…[else]…[/if], or as the editor's DOM reads back
 * ([if=x][then]…[/then][else]…[/else][/if]). @param {TagNode} n @returns {TagNode}
 */
function ifNode(n) {
  const thenPart = n.kids.find((k) => k.t === "tag" && k.name === "then");
  const elsePart = n.kids.find((k) => k.t === "tag" && k.name === "else");
  if (thenPart || elsePart) {
    return {
      t: "tag",
      name: "if",
      arg: n.arg,
      kids: normalize(trimEdges(/** @type {TagNode} */ (thenPart)?.kids || [])),
      else: normalize(trimEdges(/** @type {TagNode} */ (elsePart)?.kids || [])),
    };
  }
  /** @type {Node[]} */
  const yes = [];
  /** @type {Node[] | null} */
  let no = null;
  for (const k of n.kids) {
    const at = k.t === "text" && no === null ? k.v.indexOf("[else]") : -1;
    if (at < 0) {
      (no ?? yes).push(k);
      continue;
    }
    const t = /** @type {TextNode} */ (k);
    if (at > 0) yes.push({ t: "text", v: t.v.slice(0, at) });
    no = [];
    const rest = t.v.slice(at + "[else]".length);
    if (rest) no.push({ t: "text", v: rest });
  }
  return { t: "tag", name: "if", arg: n.arg, kids: normalize(yes), else: normalize(no || []) };
}

/** A part without the line break the editor puts at its edges. @param {Node[]} kids */
function trimEdges(kids) {
  const out = kids.map((k) => ({ ...k }));
  const first = out[0];
  if (first?.t === "text") first.v = first.v.replace(/^\n/, "");
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\n$/, "");
  return out.filter((k) => k.t !== "text" || k.v);
}

/** The tree -> the template's text. @param {Node[]} nodes @returns {string} */
export function serialize(nodes) {
  let out = "";
  for (const n of nodes || []) {
    if (n.t === "text" || n.t === "raw") out += n.v;
    else if (n.t === "var") out += `{{${n.path}${n.fmt ? `|${n.fmt}` : ""}}}`;
    else if (n.name === "if")
      out += `[if${n.arg}]${serialize(n.kids)}${n.else?.length ? `[else]${serialize(n.else)}` : ""}[/if]`;
    else if (n.name === "list") out += listText(n);
    else out += `[${n.name}${n.arg}]${serialize(n.kids)}[/${n.name}]`;
  }
  return out;
}

/** @param {TagNode} n */
function listText(n) {
  const items = n.kids.filter((k) => k.t === "tag" && k.name === "*");
  if (!items.length) return `[list${n.arg}]${serialize(n.kids)}[/list]`;
  const body = items
    .map((it) => `[*]${serialize(/** @type {TagNode} */ (it).kids)}${/** @type {TagNode} */ (it).trail ?? "\n"}`)
    .join("");
  return `[list${n.arg}]${n.lead ?? "\n"}${body}[/list]`;
}

/* ---------- the logic tags' settings ---------- */

/**
 * @typedef {{ list: string, as: string, sep: string | null }} EachArgs
 * @typedef {{ path: string, op: "has" | "not" | "gt" | "is", value: string }} IfArgs
 */

/** [each=features as=feature sep=", "] -> its settings. @param {string} arg @returns {EachArgs} */
export function eachArgs(arg) {
  const m = /^=\s*([\w$.]+)(?:\s+as=(\w+))?(?:\s+sep="([^"]*)")?/.exec(arg || "");
  const list = m?.[1] || "";
  return { list, as: m?.[2] || itemName(list), sep: m?.[3] ?? null };
}

/** @param {EachArgs} a */
export const eachArg = (a) =>
  `=${a.list} as=${a.as || itemName(a.list)}${a.sep != null ? ` sep="${a.sep.replace(/"/g, "")}"` : ""}`;

/** The name an item of a list gets ("features" -> "feature"). @param {string} list */
export function itemName(list) {
  const last =
    String(list || "item")
      .split(".")
      .pop() || "item";
  const one = last.replace(/ies$/, "y").replace(/s$/, "");
  return one && one !== last ? one : "item";
}

/** [if=!sleeves] / [if=plays>3] / [if=site=forum] -> its settings. @param {string} arg @returns {IfArgs} */
export function ifArgs(arg) {
  const m = /^=\s*(!?)([\w$.]+)\s*(?:(>|=)\s*(.*))?$/.exec(arg || "");
  if (!m) return { path: "", op: "has", value: "" };
  if (m[1]) return { path: m[2], op: "not", value: "" };
  if (m[3] === ">") return { path: m[2], op: "gt", value: (m[4] || "0").trim() };
  if (m[3] === "=") return { path: m[2], op: "is", value: (m[4] || "").trim() };
  return { path: m[2], op: "has", value: "" };
}

/** @param {IfArgs} a */
export function ifArg(a) {
  const value = String(a.value ?? "").replace(/[\]\n]/g, "");
  if (a.op === "not") return `=!${a.path}`;
  if (a.op === "gt") return `=${a.path}>${Number(value) || 0}`;
  if (a.op === "is") return `=${a.path}=${value}`;
  return `=${a.path}`;
}

/** The variables a template's text uses (their paths, each once). @param {Node[]} nodes @returns {string[]} */
export function varsIn(nodes) {
  /** @type {string[]} */
  const out = [];
  const add = (/** @type {string} */ p) => {
    if (p && !out.includes(p)) out.push(p);
  };
  const walk = (/** @type {Node[]} */ xs) => {
    for (const n of xs || []) {
      if (n.t === "var") add(n.path);
      if (n.t !== "tag") continue;
      if (n.name === "each") add(eachArgs(n.arg).list);
      if (n.name === "if") add(ifArgs(n.arg).path);
      if (n.name === "url") for (const m of n.arg.matchAll(/\{\{\s*([\w$.]+)\s*\}\}/g)) add(m[1]);
      walk(n.kids);
      if (n.else) walk(n.else);
    }
  };
  walk(nodes);
  return out;
}
