// @ts-check
// The preview beside what you're reading in the editor. The two aren't as tall (a spoiler is open in the editor and
// closed in the preview, the fonts and widths differ), so a share of the height drifts apart: the same pieces of text
// are found in both, and the preview goes where the piece in view is. What's in a closed spoiler is at its title.

/** @typedef {{ key: string, node: Node, end?: Node }} Piece a run of text (its nodes) or a picture */
/** @typedef {{ of: Piece[], to: Piece[] }} Pairs the same pieces in the editor and in the preview, in order */

/** How far ahead the next same piece is looked for (the forum adds words of its own, a tag may be drawn otherwise). */
const AHEAD = 40;

/**
 * The same pieces in two lists, in order: [index in a, index in b]. Texts that repeat ("More:" above every spoiler)
 * go with the nearest one, never far ahead.
 * @param {string[]} a @param {string[]} b @returns {[number, number][]}
 */
export function samePieces(a, b) {
  /** @type {[number, number][]} */
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const next = nearest(a, b, i, j);
    if (next) {
      [i, j] = next;
      out.push([i, j]);
    }
    i++;
    j++;
  }
  return out;
}

/** The closest same pieces from i and j on. @param {string[]} a @param {string[]} b @param {number} i @param {number} j */
function nearest(a, b, i, j) {
  for (let far = 0; far <= AHEAD; far++)
    for (let di = 0; di <= far; di++)
      if (i + di < a.length && a[i + di] === b[j + far - di]) return [i + di, j + far - di];
  return null;
}

/** What an element shows, in order: its runs of text (as one when typing split them) and its pictures. @param {Element} root */
function piecesOf(root) {
  /** @type {Piece[]} */
  const out = [];
  const walk = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const last = out[out.length - 1];
    if (n.nodeType === Node.TEXT_NODE) {
      if (last && (last.end || last.node) === n.previousSibling && n.previousSibling?.nodeType === Node.TEXT_NODE) {
        last.key += n.nodeValue;
        last.end = n;
      } else out.push({ key: n.nodeValue || "", node: n });
    } else if (/** @type {Element} */ (n).localName === "img")
      out.push({ key: `img ${/** @type {Element} */ (n).getAttribute("src")}`, node: n });
  }
  for (const p of out) p.key = p.key.replace(/\s+/g, " ").trim();
  return out.filter((p) => /[\p{L}\p{N}]/u.test(p.key));
}

/** @param {Element} editor @param {Element} preview @returns {Pairs} */
export function pairsOf(editor, preview) {
  const of = piecesOf(editor);
  const to = piecesOf(preview);
  const same = samePieces(
    of.map((p) => p.key),
    to.map((p) => p.key),
  );
  return { of: same.map(([i]) => of[i]), to: same.map(([, j]) => to[j]) };
}

/** A piece's top on its page's screen; in a closed spoiler: the spoiler's title. @param {Piece} p */
function topOf(p) {
  const el = p.node.nodeType === Node.TEXT_NODE ? p.node.parentElement : /** @type {Element} */ (p.node);
  let shown = null;
  for (let d = el?.closest("details:not([open])"); d; d = d.parentElement?.closest("details:not([open])")) shown = d;
  if (shown) return shown.getBoundingClientRect().top;
  if (p.node.nodeType !== Node.TEXT_NODE) return /** @type {Element} */ (p.node).getBoundingClientRect().top;
  const r = /** @type {Document} */ (p.node.ownerDocument).createRange();
  r.selectNodeContents(p.node);
  return r.getBoundingClientRect().top;
}

/**
 * Scrolls the preview to what the editor shows. The place kept level moves from the top of the view (the post's
 * start) to its bottom (its end), so both begin and end together.
 * @param {Element} editor @param {Element} preview its scrolling element @param {Pairs} pairs
 */
export function scrollAlong(editor, preview, pairs) {
  const room = editor.scrollHeight - editor.clientHeight;
  const share = room > 0 ? Math.min(1, editor.scrollTop / room) : 0;
  const level = editor.scrollTop + share * editor.clientHeight;
  const inEditor = editor.scrollTop - editor.getBoundingClientRect().top - editor.clientTop;
  const at = (/** @type {number} */ i) => topOf(pairs.of[i]) + inEditor;
  // the last piece above the level: only a few of them are measured
  let low = 0;
  let high = pairs.of.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (at(mid) <= level) low = mid + 1;
    else high = mid;
  }
  const there = (/** @type {number} */ i) => topOf(pairs.to[i]) + preview.scrollTop;
  const from = low ? [at(low - 1), there(low - 1)] : [0, 0];
  const to = low < pairs.of.length ? [at(low), there(low)] : [editor.scrollHeight, preview.scrollHeight];
  const part = to[0] > from[0] ? (level - from[0]) / (to[0] - from[0]) : 0;
  preview.scrollTop = from[1] + part * (to[1] - from[1]) - share * preview.clientHeight;
}
