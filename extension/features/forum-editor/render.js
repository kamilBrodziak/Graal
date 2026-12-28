// @ts-check
// The tree (tree.js) drawn as HTML: for the rich editor (every element says which tag it is, so editor/from-dom.js
// writes the same BBCode back) and for the "As you type" preview (the markup phpBB's prosilver style gives a post,
// so the forum's own stylesheet draws it as the forum would).
import { escapeHtml } from "../../core/md.js";
import WORDS from "./forum-words.json" with { type: "json" };

/** The words the forum puts in a post (cite, code box, spoiler), in the forum's language. @param {string} lang */
export function forumWords(lang) {
  const id = String(lang || "")
    .toLowerCase()
    .split(/[-_]/)[0];
  return { ...WORDS.en, .../** @type {Record<string, Record<string, string>>} */ (/** @type {unknown} */ (WORDS))[id] };
}

/** @typedef {import("./tree.js").Node} Node @typedef {import("./tree.js").TagNode} TagNode */
/** @typedef {{ code: string, src: string, title?: string }} Smiley */

/** Tags the "As you type" preview draws itself (any other the forum knows is drawn from what the forum made of it). */
export const PREVIEW_OWN = new Set([
  "b",
  "i",
  "u",
  "s",
  "color",
  "size",
  "url",
  "img",
  "quote",
  "code",
  "list",
  "*",
  "spoiler",
  "media",
  "smention",
]);
/** Tags drawn as blocks in the editor (the rest are inline). */
const BLOCK = new Set(["quote", "code", "list", "spoiler"]);
/** Styles the editor and the preview give phpBB's own tags. */
const INLINE_EDITOR = { b: "b", i: "i", u: "u", s: "s" };

const attr = (/** @type {string} */ v) => escapeHtml(String(v ?? "")).replace(/"/g, "&quot;");
/** An address the page may show: http(s) only. */
export const safeUrl = (/** @type {string} */ u) => (/^https?:\/\//i.test(String(u).trim()) ? String(u).trim() : "");
/** A link's address as the forum keeps it: http(s), or one without a scheme (relative); never javascript: and such. */
const safeHref = (/** @type {string} */ u) => {
  const v = String(u).trim();
  if (/^https?:\/\//i.test(v)) return v;
  return v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^\/\//.test(v) ? v : "";
};

/** How many line breaks around a block the forum leaves out: one before, up to two after (one after a spoiler). */
const BREAKS_AFTER = { list: 2, quote: 2, code: 2, spoiler: 1 };
/** Blocks whose first and last line break inside the forum leaves out too ([quote]⏎text⏎[/quote]). */
const TRIMMED_INSIDE = new Set(["quote", "spoiler", "code"]);
/** The tree with the line breaks the forum drops around its blocks taken out (the preview only). @param {Node[]} xs */
function forumBreaks(xs) {
  /** @type {Node[]} */
  const out = xs.map((n) => (n.t === "tag" ? { ...n, kids: forumBreaks(n.kids) } : { ...n }));
  for (const n of out) {
    if (n.t !== "tag" || !TRIMMED_INSIDE.has(n.name)) continue;
    const first = n.kids[0];
    if (first?.t === "text") first.v = first.v.replace(/^[ \t]*\n/, "");
    const last = n.kids[n.kids.length - 1];
    if (last?.t === "text") last.v = last.v.replace(/\n[ \t]*$/, "");
  }
  out.forEach((n, i) => {
    if (n.t !== "tag" || !(n.name in BREAKS_AFTER)) return;
    const before = out[i - 1];
    if (before?.t === "text") before.v = before.v.replace(/\n[ \t]*$/, "");
    const after = out[i + 1];
    const max = BREAKS_AFTER[/** @type {keyof typeof BREAKS_AFTER} */ (n.name)];
    if (after?.t === "text") after.v = after.v.replace(new RegExp(`^(?:[ \\t]*\\n){1,${max}}`), "");
  });
  return out;
}
/**
 * A block's content without the line break at its start and end (the forum drops them). @param {Node[]} kids
 * @returns {{ kids: Node[], lead: boolean, trail: boolean }}
 */
function edgeBreaks(kids) {
  const out = kids.map((k) => ({ ...k }));
  const first = out[0];
  const lead = first?.t === "text" && /^[ \t]*\n/.test(first.v);
  if (lead) first.v = first.v.replace(/^[ \t]*\n/, "");
  const last = out[out.length - 1];
  const trail = last?.t === "text" && /\n[ \t]*$/.test(last.v);
  if (trail) last.v = last.v.replace(/\n[ \t]*$/, "");
  return { kids: out.filter((k) => k.t !== "text" || k.v), lead, trail };
}

/** A tag's own value: "=red" -> "red", '="Jan" post_id=5' -> "Jan". */
export function argValue(/** @type {string} */ arg) {
  const m = /^=\s*(?:"([^"]*)"|'([^']*)'|(.*))/.exec(arg || "");
  if (!m) return "";
  return (m[1] ?? m[2] ?? m[3] ?? "").trim();
}
/**
 * A quote's details as the forum writes them when you quote a post: [quote="name" post_id=1 time=1700000000
 * user_id=2] (the name quoted or not). @param {string} arg
 */
export function quoteArgs(arg) {
  const m = /^=\s*(?:"([^"]*)"|'([^']*)'|(.*?))(?=\s+(?:post_id|time|user_id|msg_id)=|\s*$)/.exec(arg || "");
  const num = (/** @type {string} */ k) => Number(new RegExp(`\\b${k}=(\\d+)`).exec(arg || "")?.[1]) || 0;
  return {
    who: (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim(),
    postId: num("post_id"),
    time: num("time"),
    userId: num("user_id"),
  };
}

/** A post's time as phpBB writes it: "01 lis 2026, 18:28" (the forum's language). */
function forumDate(/** @type {number} */ seconds, /** @type {string} */ lang) {
  const d = new Date(seconds * 1000);
  const two = (/** @type {number} */ n) => String(n).padStart(2, "0");
  let month;
  try {
    month = new Intl.DateTimeFormat(lang || "en", { month: "short" }).format(d).replace(/\.$/, "");
  } catch {
    month = String(d.getMonth() + 1);
  }
  return `${two(d.getDate())} ${month} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A colour the page may use: #rgb, #rrggbb or a name. */
const safeColor = (/** @type {string} */ c) => (/^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]{3,20})$/i.test(c) ? c : "");
const textOf = (/** @type {Node[]} */ kids) => kids.map((k) => (k.t === "tag" ? textOf(k.kids) : k.v)).join("");

/**
 * Text with its smilies as pictures and line breaks as <br>. A smiley counts with a space, a line's start or end, or
 * punctuation on both sides, as phpBB matches them.
 * @param {string} v @param {Smiley[]} smilies @param {(s: Smiley) => string} img
 */
function textHtml(v, smilies, img) {
  if (!smilies.length) return escapeHtml(v).replace(/\n/g, "<br>");
  const codes = [...smilies].sort((a, b) => b.code.length - a.code.length);
  const re = new RegExp(
    `(^|[\\s.,;!?()])(${codes.map((s) => s.code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=$|[\\s.,;!?()])`,
    "g",
  );
  let out = "";
  let pos = 0;
  for (const m of v.matchAll(re)) {
    const at = (m.index ?? 0) + m[1].length;
    out += escapeHtml(v.slice(pos, at)).replace(/\n/g, "<br>");
    const s = codes.find((x) => x.code === m[2]);
    out += s ? img(s) : escapeHtml(m[2]);
    pos = at + m[2].length;
  }
  return out + escapeHtml(v.slice(pos)).replace(/\n/g, "<br>");
}

/**
 * The tree as the editor's HTML. A locked piece is a pill (contenteditable=false) holding its BBCode; a tag the
 * editor has no look for is a labelled box you can type in.
 * @param {Node[]} nodes @param {{ smilies?: Smiley[] }} [opts] @returns {string}
 */
export function editorHtml(nodes, opts = {}) {
  const smilies = opts.smilies || [];
  const smileyImg = (/** @type {Smiley} */ s) =>
    `<img class="smiley" data-smiley="${attr(s.code)}" src="${attr(s.src)}" alt="${attr(s.code)}" title="${attr(s.title || s.code)}">`;
  const pill = (/** @type {string} */ raw, /** @type {string} */ cls, /** @type {string} */ shown) =>
    `<span class="${cls}" contenteditable="false" data-raw="${attr(raw)}">${escapeHtml(shown)}</span>`;
  /** @param {Node[]} xs @returns {string} */
  const draw = (xs) => xs.map(one).join("");
  /** @param {Node} n @returns {string} */
  function one(n) {
    if (n.t === "text") return textHtml(n.v, smilies, smileyImg);
    if (n.t === "raw") {
      if (n.name === "smention") return pill(n.v, "pill mention", `@${n.v.replace(/\[[^\]]*\]/g, "")}`);
      if (n.name === "attachment" || n.name === "flash") return pill(n.v, "pill atom", n.v);
      return pill(n.v, "pill locked", n.v.length > 80 ? `${n.v.slice(0, 77)}…` : n.v);
    }
    // the line break the forum leaves out at a quote's or a spoiler's start and end isn't drawn either (an empty
    // line you can't get rid of); data-lead / data-trail keep it for from-dom.js
    const edges =
      n.name === "quote" || n.name === "spoiler" ? edgeBreaks(n.kids) : { kids: n.kids, lead: false, trail: false };
    const keep = `${edges.lead ? ' data-lead=""' : ""}${edges.trail ? ' data-trail=""' : ""}`;
    const data = `data-bb="${attr(n.name)}" data-arg="${attr(n.arg)}"${keep}`;
    const inner = draw(edges.kids);
    if (n.name in INLINE_EDITOR) return `<${INLINE_EDITOR[n.name]} ${data}>${inner}</${INLINE_EDITOR[n.name]}>`;
    switch (n.name) {
      case "color": {
        const c = safeColor(argValue(n.arg));
        return `<span ${data} style="color:${c}">${inner}</span>`;
      }
      case "size":
        return `<span ${data} style="font-size:${Math.min(Number(argValue(n.arg)) || 100, 200)}%">${inner}</span>`;
      case "url": {
        const href = safeUrl(argValue(n.arg) || textOf(n.kids));
        return `<a ${data} href="${attr(href)}">${inner}</a>`;
      }
      case "img": {
        const src = safeUrl(textOf(n.kids));
        return src
          ? `<img ${data} src="${attr(src)}" alt="">`
          : pill(`[img${n.arg}]${textOf(n.kids)}[/img]`, "pill locked", "[img]");
      }
      case "quote": {
        const { who } = quoteArgs(n.arg);
        return `<blockquote ${data}${who ? ` data-who="${attr(who)}"` : ""}>${inner || "<br>"}</blockquote>`;
      }
      case "code":
        return `<pre ${data}>${escapeHtml(textOf(n.kids))}</pre>`;
      case "list": {
        const ordered = !!argValue(n.arg);
        const tag = ordered ? "ol" : "ul";
        const items = n.kids
          .filter((k) => k.t === "tag" && k.name === "*")
          .map((k) => `<li>${draw(/** @type {TagNode} */ (k).kids) || "<br>"}</li>`)
          .join("");
        return `<${tag} ${data}>${items || "<li><br></li>"}</${tag}>`;
      }
      default: {
        const block = BLOCK.has(n.name);
        const el = block ? "div" : "span";
        const label = n.arg ? `${n.name}${n.arg}` : n.name;
        return `<${el} class="bbtag${block ? " block" : ""}" ${data} data-label="${attr(label)}">${inner || (block ? "<br>" : "")}</${el}>`;
      }
    }
  }
  // a block ends its line by itself: the line break after it isn't drawn (from-dom.js writes it back)
  return draw(nodes).replace(/(<\/(?:blockquote|pre|ul|ol|div)>)<br>/g, "$1");
}

/** A YouTube address's video id (watch?v=, youtu.be/, shorts/, embed/), else "". @param {string} url */
export function youtubeId(url) {
  const m =
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(
      String(url || ""),
    );
  return m ? m[1] : "";
}

/**
 * A tag drawn as the forum drew it when taught: the text in place of "{content}" – as HTML in the content, as
 * plain text inside a tag's attribute (a link to a member by the name). @param {string} look @param {string} inner
 * @param {string} text
 */
function lookHtml(look, inner, text) {
  const parts = look.split("{content}");
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const inTag = out.lastIndexOf("<") > out.lastIndexOf(">");
    out += (inTag ? attr(text) : inner) + parts[i];
  }
  return out;
}

/**
 * The tree as phpBB (prosilver) draws a post: the "As you type" preview, shown with the forum's stylesheet.
 * lang: the forum's language (its words – forum-words.json – and a quoted post's date); words: other words; looks:
 * what the forum makes of its own tags (profiles.js: "{content}" where the text goes).
 * @param {Node[]} nodes @param {{ smilies?: Smiley[], words?: Record<string, string>, lang?: string, looks?: Record<string, string> }} [opts]
 * @returns {string}
 */
export function previewHtml(nodes, opts = {}) {
  const smilies = opts.smilies || [];
  const words = { ...forumWords(opts.lang || ""), ...(opts.words || {}) };
  const smileyImg = (/** @type {Smiley} */ s) =>
    `<img class="smilies" src="${attr(s.src)}" alt="${attr(s.code)}" title="${attr(s.title || s.code)}">`;
  /** @param {Node[]} xs @returns {string} */
  const draw = (xs) => xs.map(one).join("");
  /** @param {Node} n @returns {string} */
  function one(n) {
    if (n.t === "text") return textHtml(n.v, smilies, smileyImg);
    if (n.t === "raw") {
      if (n.name === "smention") return `<span class="mention">@${escapeHtml(n.v.replace(/\[[^\]]*\]/g, ""))}</span>`;
      return escapeHtml(n.v).replace(/\n/g, "<br>");
    }
    const inner = draw(n.kids);
    switch (n.name) {
      case "b":
        return `<strong class="text-strong">${inner}</strong>`;
      case "i":
        return `<em class="text-italics">${inner}</em>`;
      case "u":
        return `<span style="text-decoration:underline">${inner}</span>`;
      case "s":
        return `<s>${inner}</s>`;
      case "color":
        return `<span style="color:${safeColor(argValue(n.arg))}">${inner}</span>`;
      case "size": {
        const size = Math.min(Number(argValue(n.arg)) || 100, 200);
        return `<span style="font-size:${size}%;line-height:116%">${inner}</span>`;
      }
      case "url": {
        const href = safeHref(argValue(n.arg) || textOf(n.kids));
        return href ? `<a href="${attr(href)}" class="postlink">${inner}</a>` : inner;
      }
      case "img": {
        const src = safeUrl(textOf(n.kids));
        return src
          ? `<img src="${attr(src)}" class="postimage" alt="${attr(words.image)}">`
          : escapeHtml(`[img]${textOf(n.kids)}[/img]`);
      }
      case "quote": {
        // a quoted post: its author's profile, a link up to the post and its date, as the forum adds them
        const { who, postId, time, userId } = quoteArgs(n.arg);
        const name = userId
          ? `<a href="./memberlist.php?mode=viewprofile&amp;u=${userId}">${escapeHtml(who)}</a>`
          : escapeHtml(who);
        const [pre, post = ""] = words.wrote.split("{who}");
        const up = postId
          ? ` <a href="./viewtopic.php?p=${postId}#p${postId}" data-post-id="${postId}"><i class="icon fa-arrow-circle-up fa-fw" aria-hidden="true"></i></a>`
          : "";
        const when = time ? `<span class="responsive-hide">${escapeHtml(forumDate(time, opts.lang || ""))}</span>` : "";
        const cite = who ? `<cite>${escapeHtml(pre)}${name}${escapeHtml(post)}${up}${when}</cite>` : "";
        return `<blockquote${who ? "" : ' class="uncited"'}><div>${cite}${inner}</div></blockquote>`;
      }
      case "code":
        return `<div class="codebox"><p>${escapeHtml(words.code)} <a href="#">${escapeHtml(words.selectAll)}</a></p><pre><code>${escapeHtml(textOf(n.kids))}</code></pre></div>`;
      case "list": {
        const v = argValue(n.arg);
        const tag = v ? "ol" : "ul";
        const type = v
          ? ` style="list-style-type:${/^[a-z]$/.test(v) ? "lower-alpha" : /^[A-Z]$/.test(v) ? "upper-alpha" : "decimal"}"`
          : "";
        const items = n.kids
          .filter((k) => k.t === "tag" && k.name === "*")
          .map((k) => `<li>${draw(/** @type {TagNode} */ (k).kids)}</li>`)
          .join("");
        return `<${tag}${type}>${items}</${tag}>`;
      }
      case "spoiler":
        // as the forum draws it: a title with its small Show button, the content hidden
        return `<div style="margin:20px; margin-top:5px"><div class="quotetitle"><b>${escapeHtml(words.spoiler)}</b> <input type="button" value="${attr(words.show)}" style="width:45px;font-size:10px;margin:0px;padding:0px;"></div><div class="quotecontent" style="display: none;">${inner}</div></div>`;
      case "media": {
        const href = safeUrl(textOf(n.kids));
        const video = youtubeId(href);
        // the forum's embed (s9e's mediaembed): a 16:9 box, the video's picture behind its player
        if (video)
          return `<span data-s9e-mediaembed="youtube" style="display:inline-block;width:100%;max-width:640px"><span style="display:block;overflow:hidden;position:relative;padding-bottom:56.25%"><iframe allowfullscreen="" loading="lazy" scrolling="no" style="background:url(https://i.ytimg.com/vi/${video}/hqdefault.jpg) 50% 50% / cover;border:0;height:100%;left:0;position:absolute;width:100%" src="https://www.youtube.com/embed/${video}"></iframe></span></span>`;
        return href ? `<a href="${attr(href)}" class="postlink">${escapeHtml(href)}</a>` : inner;
      }
      default: {
        const look = !n.arg && opts.looks?.[n.name];
        if (look) return lookHtml(look, inner, textOf(n.kids));
        return `<span class="bbtag" data-tag="${attr(n.name)}">${inner}</span>`;
      }
    }
  }
  return draw(forumBreaks(nodes));
}
