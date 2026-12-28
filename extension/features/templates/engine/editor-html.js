// @ts-check
// A template's tree (syntax.js) drawn for the template editor: formatting as the forum's rich editor draws it
// (forum-editor/render.js), a variable as a pill with its name, a repeat or a condition as a box with its settings in a
// header (what to repeat, what to check). The header is the editor's own (data-ui: from-dom.js leaves it out), the box
// keeps its tag in data-bb / data-arg, so what you edit reads back as the template's text (readBack). What the boxes
// offer – the variables, the lists – comes from the caller, aware of the repeats a box is in.
import { escapeHtml } from "../../../core/md.js";
import { editorHtml as formatHtml } from "../../forum-editor/render.js";
import { serialize as serializeBB } from "../../forum-editor/tree.js";
import { eachArgs, ifArgs, parse, serialize } from "./syntax.js";

/** @typedef {import("./syntax.js").Node} Node @typedef {import("./syntax.js").TagNode} TagNode */
/**
 * @typedef {{ list: string, as: string }} Loop  a repeat a box or a pill is in
 * @typedef {{ path: string, label: string, type?: string, group?: string }} Choice
 * @typedef {{
 *   label: (path: string, loops: Loop[]) => string,
 *   vars: (loops: Loop[]) => Choice[],
 *   lists: (loops: Loop[]) => Choice[],
 *   words: Record<string, string>,
 * }} Catalog
 *   label: a variable's name for its pill; vars: what a condition can check; lists: what a repeat can go over;
 *   words: the header's words (repeat, between, onlyIf, otherwise, addOtherwise, remove, op_has, op_not, op_gt, op_is)
 */

const attr = (/** @type {string} */ v) => escapeHtml(String(v ?? "")).replace(/"/g, "&quot;");
const PLACE = "\ue001";

/** A variable's pill. @param {string} raw "{{path|fmt}}" @param {string} label */
export const pillHtml = (raw, label) =>
  `<span class="tvar" contenteditable="false" data-raw="${attr(raw)}">${escapeHtml(label)}</span>`;

/** The editor's HTML for a template's text. @param {string} text @param {Catalog} cat */
export function templateHtml(text, cat) {
  return drawNodes(parse(text), cat, []).replace(/(<\/(?:blockquote|pre|ul|ol|div|h3)>)<br>/g, "$1");
}

/** @param {Node[]} nodes @param {Catalog} cat @param {Loop[]} loops @returns {string} */
function drawNodes(nodes, cat, loops) {
  return nodes.map((n, i) => drawNode(n, cat, loops, nodes, i)).join("");
}

/** @param {Node} n @param {Catalog} cat @param {Loop[]} loops @param {Node[]} sibs @param {number} i @returns {string} */
function drawNode(n, cat, loops, sibs, i) {
  if (n.t === "text") return escapeHtml(n.v).replace(/\n/g, "<br>");
  if (n.t === "raw") return formatHtml([n]);
  if (n.t === "var") {
    const raw = `{{${n.path}${n.fmt ? `|${n.fmt}` : ""}}}`;
    return pillHtml(raw, cat.label(n.path, loops));
  }
  if (n.name === "each" || n.name === "if") return boxHtml(n, cat, loops, boxLook(n, sibs, i));
  if (n.name === "h") return `<h3 data-bb="h" data-arg="">${drawNodes(n.kids, cat, loops) || "<br>"}</h3>`;
  if (n.name === "list") {
    const tag = /^=\s*\S/.test(n.arg) ? "ol" : "ul";
    const items = n.kids
      .filter((k) => k.t === "tag" && k.name === "*")
      .map((k) => `<li>${drawNodes(/** @type {TagNode} */ (k).kids, cat, loops) || "<br>"}</li>`)
      .join("");
    return `<${tag} data-bb="list" data-arg="${attr(n.arg)}">${items || "<li><br></li>"}</${tag}>`;
  }
  if (n.name === "code" || n.name === "img") return formatHtml([/** @type {any} */ (n)]);
  // the forum editor's look for the tag, its content drawn here (it may hold pills and boxes)
  const shell = formatHtml([{ t: "tag", name: n.name, arg: n.arg, kids: [{ t: "text", v: PLACE }] }]);
  const inner = drawNodes(n.kids, cat, loops);
  return shell.replace(PLACE, inner || (n.name === "spoiler" || n.name === "quote" ? "<br>" : ""));
}

const BLOCK_TAGS = new Set(["list", "h", "quote", "spoiler", "code", "each", "if"]);

/**
 * How a box is drawn: "block" (a block element: alone on its line among others, or holding a list, a heading or a
 * line break), "line" (a whole line – a list's item – drawn like a block, but an inline element so no line breaks
 * are read around it) or "inline" (within a sentence). @returns {"block" | "line" | "inline"}
 */
function boxLook(/** @type {TagNode} */ n, /** @type {Node[]} */ sibs, /** @type {number} */ i) {
  if (isBlockBox(n, sibs, i)) return "block";
  const before = sibs[i - 1];
  const after = sibs[i + 1];
  const startsLine = !before || (before.t === "text" && /\n$/.test(before.v));
  const endsLine =
    !after || (after.t === "text" && /^\n/.test(after.v)) || (after.t === "tag" && BLOCK_TAGS.has(after.name));
  return startsLine && endsLine ? "line" : "inline";
}

/** A box drawn as a block element: alone on its line, or holding a list, a heading or a line break. */
function isBlockBox(/** @type {TagNode} */ n, /** @type {Node[]} */ sibs, /** @type {number} */ i) {
  const holdsBlock = (/** @type {Node[]} */ xs) =>
    xs.some((k) =>
      k.t === "text"
        ? k.v.includes("\n")
        : k.t === "tag" &&
          BLOCK_TAGS.has(k.name) &&
          (k.name !== "if" && k.name !== "each" ? true : holdsBlock(k.kids) || holdsBlock(k.else || [])),
    );
  if (holdsBlock(n.kids) || holdsBlock(n.else || [])) return true;
  const before = sibs[i - 1];
  const after = sibs[i + 1];
  const startsLine =
    !before || (before.t === "text" && /\n$/.test(before.v)) || (before.t === "tag" && BLOCK_TAGS.has(before.name));
  const endsLine =
    !after || (after.t === "text" && /^\n/.test(after.v)) || (after.t === "tag" && BLOCK_TAGS.has(after.name));
  return startsLine && endsLine && sibs.length > 1;
}

/** A part's content without the line breaks at its edges (a block box's lines are its own). @param {Node[]} kids */
function edges(kids) {
  const out = kids.map((k) => ({ ...k }));
  const first = out[0];
  if (first?.t === "text") first.v = first.v.replace(/^\n/, "");
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\n$/, "");
  return out.filter((k) => k.t !== "text" || k.v);
}

/** A repeat's or a condition's box. @param {TagNode} n @param {Catalog} cat @param {Loop[]} loops @param {"block" | "line" | "inline"} look */
function boxHtml(n, cat, loops, look) {
  const block = look === "block";
  const el = block ? "div" : "span";
  const cls = `tbox ${n.name}${look === "inline" ? " inline" : " block"}`;
  const data = `data-bb="${n.name}" data-arg="${attr(n.arg)}"`;
  const body = (/** @type {Node[]} */ kids, /** @type {Loop[]} */ ls) => {
    const html = drawNodes(block ? edges(kids) : kids, cat, ls);
    return html.replace(/(<\/(?:blockquote|pre|ul|ol|div|h3)>)<br>/g, "$1") || (block ? "<br>" : "\u200b");
  };
  if (n.name === "each") {
    const a = eachArgs(n.arg);
    const inner = [...loops, { list: a.list, as: a.as }];
    return `<${el} class="${cls}" ${data}>${eachHead(a, cat, loops, el)}${body(n.kids, inner)}</${el}>`;
  }
  const head = ifHead(ifArgs(n.arg), cat, loops, el, !!n.else?.length);
  const yes = `<${el} class="tpart then" data-bb="then" data-arg="">${body(n.kids, loops)}</${el}>`;
  const no = n.else?.length ? elsePart(body(n.else, loops), cat, el) : "";
  return `<${el} class="${cls}" ${data}>${head}${yes}${no}</${el}>`;
}

/** The "otherwise" part of a condition. @param {string} inner @param {Catalog} cat @param {string} el */
export function elsePart(inner, cat, el) {
  const w = cat.words;
  const label = `<${el} class="tlabel" contenteditable="false" data-ui="">${escapeHtml(w.otherwise || "Otherwise")}<button type="button" class="tx" data-act="dropElse" title="${attr(w.removeOtherwise || "")}">✕</button></${el}>`;
  return `<${el} class="tpart else" data-bb="else" data-arg="">${label}${inner}</${el}>`;
}

const options = (/** @type {Choice[]} */ xs, /** @type {string} */ at) => {
  const known = xs.some((x) => x.path === at);
  const own = at && !known ? [{ path: at, label: at }] : [];
  let out = "";
  let group = "";
  for (const x of [...own, ...xs]) {
    if ((x.group || "") !== group) {
      if (group) out += "</optgroup>";
      group = x.group || "";
      if (group) out += `<optgroup label="${attr(group)}">`;
    }
    out += `<option value="${attr(x.path)}"${x.path === at ? " selected" : ""}>${escapeHtml(x.label)}</option>`;
  }
  return out + (group ? "</optgroup>" : "");
};

/** A repeat's header: what it goes over, and what goes between the items. */
function eachHead(
  /** @type {import("./syntax.js").EachArgs} */ a,
  /** @type {Catalog} */ cat,
  /** @type {Loop[]} */ loops,
  /** @type {string} */ el,
) {
  const w = cat.words;
  const sep = a.sep ?? "";
  return (
    `<${el} class="thead" contenteditable="false" data-ui="">` +
    `<span class="tkw">${escapeHtml(w.repeat || "")}</span>` +
    `<select data-k="list">${options(cat.lists(loops), a.list)}</select>` +
    `<span class="tkw">${escapeHtml(w.between || "")}</span>` +
    `<input data-k="sep" value="${attr(sep)}" size="4" placeholder="${attr(w.betweenNone || "")}">` +
    `<button type="button" class="tx" data-act="unwrap" title="${attr(w.remove || "")}">✕</button>` +
    `</${el}>`
  );
}

/** A condition's header: what it checks and how. */
function ifHead(
  /** @type {import("./syntax.js").IfArgs} */ a,
  /** @type {Catalog} */ cat,
  /** @type {Loop[]} */ loops,
  /** @type {string} */ el,
  /** @type {boolean} */ hasElse,
) {
  const w = cat.words;
  const ops = ["has", "not", "gt", "is"]
    .map((op) => `<option value="${op}"${a.op === op ? " selected" : ""}>${escapeHtml(w[`op_${op}`] || op)}</option>`)
    .join("");
  const valued = a.op === "gt" || a.op === "is";
  return (
    `<${el} class="thead" contenteditable="false" data-ui="">` +
    `<span class="tkw">${escapeHtml(w.onlyIf || "")}</span>` +
    `<select data-k="path">${options(cat.vars(loops), a.path)}</select>` +
    `<select data-k="op">${ops}</select>` +
    `<input data-k="value" value="${attr(a.value)}" size="8"${valued ? "" : " hidden"}>` +
    `<button type="button" class="tlink" data-act="addElse"${hasElse ? " hidden" : ""}>${escapeHtml(w.addOtherwise || "")}</button>` +
    `<button type="button" class="tx" data-act="unwrap" title="${attr(w.remove || "")}">✕</button>` +
    `</${el}>`
  );
}

/** An empty box to put in at the caret (the selection goes in its body). @param {"each" | "if"} kind @param {string} arg @param {Catalog} cat @param {Loop[]} loops @param {"block" | "line" | "inline"} look */
export function newBoxHtml(kind, arg, cat, loops, look) {
  return boxHtml({ t: "tag", name: kind, arg, kids: [], else: [] }, cat, loops, look);
}

/**
 * What the editor shows, read back as the template's text: from-dom.js's tree (forum-editor) -> its BBCode -> the
 * template's tree -> its text (pills back to {{variables}}, a condition's parts to [if]…[else]…[/if]).
 * @param {import("../../forum-editor/tree.js").Node[]} domTree
 */
export function readBack(domTree) {
  return serialize(parse(serializeBB(domTree)))
    .replace(/\u200b/g, "")
    .replace(/\n+$/, "");
}
