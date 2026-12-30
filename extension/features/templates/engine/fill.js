// @ts-check
// A template's tree (syntax.js) filled with data: variables replaced by their values, [each] repeated for each item,
// [if] keeping its part that's true. The result is a tree of formatting only (output.js writes it as BBCode, HTML or
// plain text). The rules that keep a post tidy:
//   - a list item with an empty variable in it is left out ("Filament: about g" says nothing), and so is an empty
//     item, a list without items and an empty heading;
//   - a repeat whose every item makes a bullet list makes one list ([each][list][*]…[/list][/each]), and lists next
//     to each other become one;
//   - a repeat or a condition on a line of its own that shows nothing takes its line with it.
import { parse as parseBB } from "../../forum-editor/tree.js";
import { inlineBB } from "../../../core/bbcode.js";
import { itemTree } from "../../../core/md.js";
import { eachArgs, ifArgs, TEMPLATE_TAGS } from "./syntax.js";

/** @typedef {import("./syntax.js").Node} Node @typedef {import("./syntax.js").TagNode} TagNode */
/** @typedef {import("../../forum-editor/tree.js").Node} OutNode */

/**
 * @typedef {{ format?: (value: any, fmt: string) => string | null, keep?: (path: string) => boolean, trace?: boolean }} FillOpts
 *   format: a value as text for a variable's format (`|plays`); null: the usual text; keep: a variable that stays one
 *   (its value only decides whether its line shows) and `trace`: a list's items say which template line they're from
 *   (`src`: { node, scope }) – what editing a record's filled text needs (models/sections/filled.js)
 */

/** A path's value in the data ("feature.title"). @param {string} path @param {any} scope */
export function valueAt(path, scope) {
  return String(path || "")
    .split(".")
    .reduce((o, k) => (o == null ? undefined : o[k]), scope);
}

/** Whether a value counts as there: not empty, not "no", a list with items. @param {any} v */
export function present(v) {
  if (Array.isArray(v)) return v.length > 0;
  if (v === false || v == null) return false;
  if (typeof v === "number") return v !== 0;
  return String(v).trim() !== "";
}

/** Whether an [if]'s test holds. @param {import("./syntax.js").IfArgs} c @param {any} scope */
export function holds(c, scope) {
  const v = valueAt(c.path, scope);
  if (c.op === "not") return !present(v);
  if (c.op === "gt") return Number(v) > Number(c.value || 0);
  if (c.op === "is") return String(v ?? "").toLowerCase() === String(c.value ?? "").toLowerCase();
  return present(v);
}

/**
 * The tree filled with the data. @param {Node[]} nodes @param {any} scope the variables' values
 * @param {FillOpts} [opts] @returns {OutNode[]}
 */
export function fill(nodes, scope, opts = {}) {
  return tidyLists(fillNodes(nodes, scope, opts, { empty: false }));
}

/** @typedef {{ empty: boolean, inItem?: boolean }} Seen  a list item's: a variable in it was empty; we're in one */

/** @param {Node[]} nodes @param {any} scope @param {FillOpts} opts @param {Seen} seen @returns {OutNode[]} */
function fillNodes(nodes, scope, opts, seen) {
  /** @type {OutNode[]} */
  const out = [];
  // a copy: taking a line break away (dropLineAfter) mustn't change the template for the next item or render
  nodes = nodes.slice();
  nodes.forEach((n, i) => {
    if (n.t === "text") return push(out, { t: "text", v: n.v });
    if (n.t === "raw") return push(out, n);
    if (n.t === "var") return varNodes(n, scope, opts, seen).forEach((x) => push(out, x));
    if (n.name === "each" || n.name === "if") {
      const own = isOwnLine(nodes, i);
      const got = n.name === "each" ? eachNodes(n, scope, opts, seen, own) : ifNodes(n, scope, opts, seen);
      if (!got.length && own) dropLineAfter(nodes, i, out);
      got.forEach((x) => push(out, x));
      return;
    }
    out.push(...tagNodes(n, scope, opts, seen));
  });
  return out;
}

/** A logic tag alone on its line (start or a line break before it, a line break or the end after it). */
function isOwnLine(/** @type {Node[]} */ nodes, /** @type {number} */ i) {
  const before = nodes[i - 1];
  const after = nodes[i + 1];
  const startsLine = !before || (before.t === "text" && /\n[ \t]*$/.test(before.v)) || isBlock(before);
  const endsLine = !after || (after.t === "text" && /^[ \t]*\n/.test(after.v)) || isBlock(after);
  return startsLine && endsLine;
}

const BLOCKS = new Set(["list", "h", "quote", "spoiler", "code"]);
const isBlock = (/** @type {Node | undefined} */ n) => n?.t === "tag" && BLOCKS.has(n.name);

/** A logic tag on its own line showed nothing: the line break that ended its line goes too. */
function dropLineAfter(/** @type {Node[]} */ nodes, /** @type {number} */ i, /** @type {OutNode[]} */ out) {
  const after = nodes[i + 1];
  if (after?.t === "text" && /^[ \t]*\n/.test(after.v)) {
    nodes[i + 1] = { ...after, v: after.v.replace(/^[ \t]*\n/, "") };
    return;
  }
  // at the end (or before a block): the line break before it
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\n[ \t]*$/, "");
}

/** @param {OutNode[]} out @param {OutNode} n */
function push(out, n) {
  const last = out[out.length - 1];
  if (n.t === "text" && last?.t === "text") last.v += n.v;
  else if (n.t !== "text" || n.v) out.push(n);
}

/** A variable's value as nodes (its markdown – **bold**, links – as formatting). */
function varNodes(
  /** @type {import("./syntax.js").VarNode} */ n,
  scope,
  /** @type {FillOpts} */ opts,
  /** @type {Seen} */ seen,
) {
  const v = valueAt(n.path, scope);
  const own = opts.format?.(v, n.fmt);
  const text = own ?? plainValue(v);
  if (!String(text).trim()) {
    seen.empty = true;
    return [];
  }
  if (opts.keep?.(n.path)) return [/** @type {any} */ (n)];
  // a list item's own "- " lines (a value on one line keeps its spaces: " (rotated)" after a size)
  return seen.inItem && /\n\s*[-•]\s/.test(String(text)) ? itemNodes(String(text)) : markdownNodes(String(text));
}

/**
 * A value in a list item: its first lines are the item's text, "- " lines a list under it (as md.js itemTree reads a
 * line of a list). @param {string} text @returns {OutNode[]}
 */
function itemNodes(text) {
  const one = (/** @type {{ text: string, sub: any[] }} */ n) => {
    const kids = markdownNodes(n.text);
    if (!n.sub.length) return kids;
    const items = n.sub.map((x) => /** @type {OutNode} */ ({ t: "tag", name: "*", arg: "", kids: one(x) }));
    return [...kids, /** @type {OutNode} */ ({ t: "tag", name: "list", arg: "", kids: items })];
  };
  return one(itemTree(text));
}

/** A value as text: a list's names joined, yes / no, a number. @param {any} v */
function plainValue(v) {
  if (v == null || v === false) return "";
  if (Array.isArray(v))
    return v.map((x) => (x && typeof x === "object" ? x.name || x.title || "" : String(x))).join(", ");
  if (v === true) return "✓";
  if (typeof v === "object") return v.name || v.title || "";
  return String(v);
}

/** Markdown from your data (**bold**, *italic*, [text](address)) as formatting nodes. @param {string} md @returns {OutNode[]} */
export function markdownNodes(md) {
  const bb = inlineBB(md).replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)/g, "[url=$2]$1[/url]");
  return parseBB(bb, { known: ["b", "i", "u", "s", "url"] });
}

/** [each]: its content once for each item. @returns {OutNode[]} */
function eachNodes(
  /** @type {TagNode} */ n,
  scope,
  /** @type {FillOpts} */ opts,
  /** @type {Seen} */ seen,
  /** @type {boolean} */ own,
) {
  const a = eachArgs(n.arg);
  const items = valueAt(a.list, scope);
  if (!Array.isArray(items) || !items.length) return [];
  const runs = items.map((item, i) =>
    trimRun(
      fillNodes(
        n.kids,
        {
          ...scope,
          [a.as]: item,
          $item: { list: a.list, as: a.as, index: i, up: scope.$item },
          $index: i + 1,
          $first: i === 0,
          $last: i === items.length - 1,
        },
        opts,
        seen,
      ),
      own,
    ),
  );
  const shown = runs.filter((r) => r.some((x) => x.t !== "text" || x.v.trim()));
  // each made a bullet list: one list
  const lists = shown.map((r) => r.filter((x) => x.t !== "text" || x.v.trim()));
  if (lists.length && lists.every((r) => r.length === 1 && r[0].t === "tag" && r[0].name === "list")) {
    const first = /** @type {import("../../forum-editor/tree.js").TagNode} */ (lists[0][0]);
    const kids = lists.flatMap((r) => /** @type {import("../../forum-editor/tree.js").TagNode} */ (r[0]).kids);
    return [{ t: "tag", name: "list", arg: first.arg, kids }];
  }
  const sep = a.sep ?? (own ? "\n" : "");
  /** @type {OutNode[]} */
  const out = [];
  shown.forEach((r, i) => {
    if (i > 0 && sep) push(out, { t: "text", v: sep });
    r.forEach((x) => push(out, x));
  });
  return out;
}

/** A repeat's item on lines of their own: without the line breaks at its edges. */
function trimRun(/** @type {OutNode[]} */ r, /** @type {boolean} */ own) {
  if (!own) return r;
  const out = r.map((x) => ({ ...x }));
  const first = out[0];
  if (first?.t === "text") first.v = first.v.replace(/^\n+/, "");
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\n+$/, "");
  return out.filter((x) => x.t !== "text" || x.v);
}

/** [if]: the part that's true (the content, or what's under "otherwise"). */
function ifNodes(/** @type {TagNode} */ n, scope, /** @type {FillOpts} */ opts, /** @type {Seen} */ seen) {
  return fillNodes(holds(ifArgs(n.arg), scope) ? n.kids : n.else || [], scope, opts, seen);
}

/** A formatting tag with its content filled; nothing when it's left empty. @returns {OutNode[]} */
function tagNodes(/** @type {TagNode} */ n, scope, /** @type {FillOpts} */ opts, /** @type {Seen} */ seen) {
  if (!TEMPLATE_TAGS.includes(n.name) && n.name !== "*") return fillNodes(n.kids, scope, opts, seen);
  const arg = n.arg.replace(/\{\{\s*([\w$.]+)\s*\}\}/g, (m, p) => {
    const v = plainValue(valueAt(p, scope));
    return v && opts.keep?.(p) ? m : v;
  });
  if (n.name === "list") {
    const items = n.kids.flatMap((k) => {
      if (k.t !== "tag" || k.name !== "*") return [];
      const mine = { empty: false, inItem: true };
      const kids = trimItem(fillNodes(k.kids, scope, opts, mine));
      return mine.empty || !hasContent(kids)
        ? []
        : [{ t: "tag", name: "*", arg: "", kids, ...(opts.trace ? { src: { node: k, scope } } : {}) }];
    });
    return items.length ? [{ t: "tag", name: "list", arg, kids: /** @type {OutNode[]} */ (items) }] : [];
  }
  const kids = fillNodes(n.kids, scope, opts, seen);
  // a heading, a link, a spoiler… with nothing left in it goes (a section of only its heading then goes too)
  if (n.name !== "code" && n.name !== "img" && !hasContent(kids)) return [];
  if (n.name === "url" && /^=\s*$/.test(arg)) return kids;
  return [{ t: "tag", name: n.name, arg, kids }];
}

/** An item's text without line breaks at its ends (the line its condition left). */
function trimItem(/** @type {OutNode[]} */ kids) {
  const out = kids.map((x) => ({ ...x }));
  const first = out[0];
  if (first?.t === "text") first.v = first.v.replace(/^\s+/, "");
  const last = out[out.length - 1];
  if (last?.t === "text") last.v = last.v.replace(/\s+$/, "");
  return out.filter((x) => x.t !== "text" || x.v);
}

/** @param {OutNode[]} kids */
const hasContent = (kids) => kids.some((k) => k.t !== "text" || k.v.replace(/\u200b/g, "").trim());

/** Lists next to each other (only blank text between) become one, at every depth. @param {OutNode[]} nodes @returns {OutNode[]} */
function tidyLists(nodes) {
  /** @type {OutNode[]} */
  const out = [];
  for (const n of nodes) {
    const m = n.t === "tag" ? { ...n, kids: tidyLists(n.kids) } : n;
    if (m.t === "tag" && m.name === "list") {
      const gap = out[out.length - 1];
      const prev = gap?.t === "text" && !gap.v.trim() ? out[out.length - 2] : gap;
      if (prev?.t === "tag" && prev.name === "list" && prev.arg === m.arg) {
        if (prev !== gap) out.pop();
        prev.kids.push(...m.kids);
        continue;
      }
    }
    out.push(m);
  }
  return out;
}
