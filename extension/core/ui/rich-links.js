// The links in a rich text area (rich-surface.js): the one the caret is in or right after, where it goes, and changing
// or taking it away; and the same for a picture you click. Each change is one step for undo. <g-link-bubble> is the box
// under them.

/** An address typed without its https:// ("test.com", "www.test.com/a?b", "test.com:8080"); not an email. */
const NO_SCHEME = /^(?:\/\/)?(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/u;

/**
 * A link's address as an editor keeps it: http(s) – https:// is added to one typed without it – or a template's
 * variable ({{tipLink}}); else "". @param {string} v
 */
export function linkAddress(v) {
  let url = String(v || "").trim();
  if (/^\{\{[\w$.]+\}\}$/.test(url)) return url;
  if (NO_SCHEME.test(url)) url = `https://${url.replace(/^\/\//, "")}`;
  // brackets would end a BBCode tag early
  return /^https?:\/\/[^\s]+$/i.test(url) ? url.replace(/\[/g, "%5B").replace(/\]/g, "%5D") : "";
}

const words = (/** @type {Element} */ a) => (a.textContent || "").replace(/\u200b/g, "");
/** Where a link goes, as the editor keeps it. @param {HTMLElement} a */
export const addressOf = (a) =>
  (a.dataset.arg || "").replace(/^=/, "").replace(/^"(.*)"$/, "$1") || a.getAttribute("href") || words(a).trim();
/** A link's text, or null when there's more in it than text (a picture, a variable, something bold). @param {HTMLElement} a */
export const textOf = (a) => (a.children.length ? null : words(a));

/** The link the caret is in, or the link or picture just before it. @param {import("./rich-surface.js").RichSurface} rich @returns {HTMLElement | null} */
export function linkAtCaret(rich) {
  const r = rich.range();
  if (!r || rich.pickedBlock()) return null;
  const at = r.startContainer;
  const el = at.nodeType === 1 ? /** @type {Element} */ (at) : at.parentElement;
  const inside = el?.closest("a");
  if (inside && rich.el?.contains(inside)) return /** @type {HTMLElement} */ (inside);
  if (!r.collapsed) return null;
  const text =
    at.nodeType === 3
      ? String(at.nodeValue)
          .slice(0, r.startOffset)
          .replace(/\u200b/g, "")
      : "";
  const before = at.nodeType === 3 ? (text ? null : at.previousSibling) : at.childNodes[r.startOffset - 1];
  if (before?.nodeType !== 1) return null;
  return before.nodeName === "A" ? /** @type {HTMLElement} */ (before) : pictureOf(/** @type {Element} */ (before));
}

/** The caret right after a node. @param {import("./rich-surface.js").RichSurface} rich @param {Node} node */
function caretAfter(rich, node) {
  rich.el?.focus({ preventScroll: true });
  const r = document.createRange();
  r.setStartAfter(node);
  r.collapse(true);
  rich.select(r);
}

/**
 * Where a link goes, and its text (null: left as it is; "": the address itself).
 * @param {import("./rich-surface.js").RichSurface} rich @param {HTMLElement} a
 * @param {{ url: string, text: string | null }} to
 */
export function changeLink(rich, a, { url, text }) {
  if (text !== null) a.textContent = text.trim() || url;
  a.setAttribute("href", url);
  a.dataset.bb = "url";
  // [url]address[/url] when it shows its own address
  a.dataset.arg = textOf(a) === url ? "" : `=${url}`;
  caretAfter(rich, a);
  rich.changed();
}

/** The link goes, its text stays. @param {import("./rich-surface.js").RichSurface} rich @param {HTMLElement} a */
export function removeLink(rich, a) {
  const last = a.lastChild;
  a.replaceWith(...a.childNodes);
  if (last) caretAfter(rich, last);
  rich.changed();
}

/* ---------- pictures ---------- */

/** [img]…[/img] whose address isn't one (a placeholder to fill in): a locked piece in the editor. */
const IMG_TAG = /^\[img([^\]]*)\]([\s\S]*)\[\/img\]$/i;

/** The picture (or an [img] without an address) a click landed on; not a smiley. @param {Element | null} target @returns {HTMLElement | null} */
export function pictureOf(target) {
  const el = /** @type {HTMLElement | null} */ (target?.closest?.("img, [data-raw]") || null);
  if (!el) return null;
  const raw = el.dataset.raw;
  if (raw !== undefined) return IMG_TAG.test(raw) ? el : null;
  return el.nodeName === "IMG" && el.dataset.smiley === undefined ? el : null;
}

/** A picture's address, as it's written. @param {HTMLElement} pic */
export const pictureAddress = (pic) =>
  pic.dataset.raw !== undefined ? (IMG_TAG.exec(pic.dataset.raw)?.[2] || "").trim() : pic.getAttribute("src") || "";

/** The link a picture is in, or null. @param {HTMLElement} pic @returns {HTMLElement | null} */
export const pictureLink = (pic) => pic.closest("a");

/** The only picture in a link with nothing else in it, or null. @param {Element} a @returns {HTMLElement | null} */
export const onlyPicture = (a) => (!words(a).trim() && a.children.length === 1 ? pictureOf(a.children[0]) : null);

/** A picture with the link that's only around it. @param {HTMLElement} pic @returns {HTMLElement} */
function wholePicture(pic) {
  const a = pictureLink(pic);
  return a && a.querySelectorAll("img, [data-raw]").length === 1 && (pic.dataset.raw !== undefined || !words(a).trim())
    ? a
    : pic;
}

/** The picture selected with its link: Delete takes both away, cutting takes both along. @param {import("./rich-surface.js").RichSurface} rich @param {HTMLElement} pic */
export function selectPicture(rich, pic) {
  const r = document.createRange();
  r.selectNode(wholePicture(pic));
  rich.select(r);
}

/**
 * Another picture in its place, and where a click on it goes ("": nowhere).
 * @param {import("./rich-surface.js").RichSurface} rich @param {HTMLElement} pic @param {{ url: string, link: string }} to
 */
export function changePicture(rich, pic, { url, link }) {
  let img = pic;
  if (url !== pictureAddress(pic)) {
    img = document.createElement("img");
    img.dataset.bb = "img";
    img.dataset.arg = pic.dataset.raw !== undefined ? IMG_TAG.exec(pic.dataset.raw)?.[1] || "" : pic.dataset.arg || "";
    img.setAttribute("alt", "");
    img.setAttribute("src", url);
    pic.replaceWith(img);
  }
  let a = pictureLink(img);
  if (a && !link) {
    a.replaceWith(...a.childNodes);
    a = null;
  } else if (link) {
    if (!a) {
      a = document.createElement("a");
      img.replaceWith(a);
      a.append(img);
    }
    a.setAttribute("href", link);
    a.dataset.bb = "url";
    a.dataset.arg = `=${link}`;
  }
  caretAfter(rich, a || img);
  rich.changed();
}

/** @param {import("./rich-surface.js").RichSurface} rich @param {HTMLElement} pic */
export function removePicture(rich, pic) {
  const whole = wholePicture(pic);
  const r = document.createRange();
  r.setStartBefore(whole);
  r.collapse(true);
  whole.remove();
  rich.el?.focus({ preventScroll: true });
  rich.select(r);
  rich.changed();
}
