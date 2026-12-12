// Copying and pasting in the rich editor. Copying gives other editors the formatting (HTML) and plain-text boxes the
// BBCode (the forum's own box, a reply in another tab without Graal). Pasting keeps what BBCode can say – bold,
// italic, underline, strikethrough, links, lists, quotes, code, colours, what this editor drew – and drops the rest
// (fonts, a page's colours and spacing): the pasted HTML is only read, never shown.
import { serialize } from "../tree.js";
import { fromDom } from "../from-dom.js";

/** Elements whose text isn't part of what you copied. */
const DROP = "script, style, template, noscript, head, title, meta, link, svg, iframe, object, embed, canvas";

/** HTML on the clipboard -> its BBCode. @param {string} html @returns {string} */
export function bbcodeOfHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(DROP).forEach((n) => n.remove());
  tidy(doc.body);
  collapseSpaces(doc.body);
  // the line breaks around what you copied are the clipboard's, not lines you copied
  return serialize(fromDom(doc.body))
    .replace(/^\s*\n/, "")
    .replace(/\n\s*$/, "");
}

const BLOCK_TAGS =
  /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BODY|DD|DIV|DL|DT|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
/**
 * The HTML source's own line breaks and indents are no text (a browser shows none of them): runs of spaces become
 * one, and spaces only between blocks or at a block's edge go. Code keeps its spaces. @param {Element} root
 */
function collapseSpaces(root) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
  const isBlock = (/** @type {Node | null} */ n) => !n || (n.nodeType === 1 && BLOCK_TAGS.test(n.nodeName));
  for (const t of texts) {
    if (t.parentElement?.closest("pre, code, [data-raw]")) continue;
    const v = (t.nodeValue || "").replace(/[ \t\r\n\f]+/g, " ");
    if (v === " " && (isBlock(t.previousSibling) || isBlock(t.nextSibling))) t.remove();
    else t.nodeValue = v;
  }
}

/** What you copied -> { html, text: its BBCode }. @param {DocumentFragment} frag */
export function copyOf(frag) {
  const box = document.createElement("div");
  box.append(frag);
  const html = box.innerHTML;
  return { html, text: serialize(fromDom(box)) };
}

/**
 * A page's formatting written as styles (Google Docs, Word, a browser's copy) -> the elements the editor reads; the
 * other styles, classes and a page's own colours go. What this editor drew (data-bb, data-raw, data-smiley) stays.
 * @param {Element} root
 */
function tidy(root) {
  for (const el of [...root.querySelectorAll("*")].reverse()) {
    if (!(el instanceof HTMLElement)) continue;
    const ours = el.hasAttribute("data-bb") || el.hasAttribute("data-raw") || el.hasAttribute("data-smiley");
    const st = el.style;
    if (!ours) {
      const weight = st.fontWeight;
      const bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600;
      const plain = weight === "normal" || (Number(weight) > 0 && Number(weight) < 600);
      // Google Docs puts everything in <b style="font-weight:normal">
      if (plain && (el.tagName === "B" || el.tagName === "STRONG")) {
        el.replaceWith(...el.childNodes);
        continue;
      }
      const deco = `${st.textDecorationLine || ""} ${st.textDecoration || ""}`;
      const wrapIn = [];
      if (bold && el.tagName !== "B" && el.tagName !== "STRONG" && !/^H[1-6]$/.test(el.tagName)) wrapIn.push("b");
      if (st.fontStyle === "italic" && el.tagName !== "I" && el.tagName !== "EM") wrapIn.push("i");
      if (/underline/.test(deco) && el.tagName !== "U" && el.tagName !== "A") wrapIn.push("u");
      if (/line-through/.test(deco) && !["S", "STRIKE", "DEL"].includes(el.tagName)) wrapIn.push("s");
      for (const tag of wrapIn) {
        const w = el.ownerDocument.createElement(tag);
        w.append(...el.childNodes);
        el.append(w);
      }
      // a heading reads as bold
      if (/^H[1-6]$/.test(el.tagName)) {
        const w = el.ownerDocument.createElement("b");
        w.append(...el.childNodes);
        el.append(w);
      }
      el.removeAttribute("style");
      el.removeAttribute("color");
    }
    el.removeAttribute("class");
  }
}
