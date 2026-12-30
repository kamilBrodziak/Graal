// @ts-check
// A name for a link: the title of the page it goes to, without the site's name (its HTML's og:title or <title>), or
// one made of the address itself ("…/brass-birmingham" -> "Brass Birmingham"). core/link-name.js reads the page.

/** The longest name; a longer title is cut at a word. */
const MAX = 80;
/** Titles of pages shown instead of the one asked for: a bot check, an error, a consent wall. */
const NOT_THE_PAGE =
  /^(just a moment|attention required|access denied|before you continue|are you a robot|robot check|page not found|forbidden|error\b|\d{3}\b.*(error|not found|forbidden))/i;
/** Words of an address that say nothing about its page. */
const EMPTY_WORDS = new Set(["index", "default", "home", "viewtopic", "viewforum", "watch", "view", "item", "product"]);
/** Small words inside an English title. */
const SMALL = new Set(["a", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);

/** @type {Record<string, string>} */
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…" };
/** @param {string} s */
const plain = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();

/** A <meta>'s content by its property or name. @param {string} html @param {string} name */
function meta(html, name) {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const get = (/** @type {string} */ k) => {
      const m = new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
      return m ? (m[1] ?? m[2]) : "";
    };
    if ((get("property") || get("name")).toLowerCase() === name) return plain(get("content"));
  }
  return "";
}

/** "www.example.co" -> "exampleco": names compared without spaces and signs. @param {string} s */
const bare = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const hostOf = (/** @type {string} */ url) => new URL(url).hostname.replace(/^www\./, "");

/** Cut at a word when it's too long. @param {string} s */
function short(s) {
  if (s.length <= MAX) return s;
  const cut = s.slice(0, MAX);
  return `${cut.slice(0, cut.lastIndexOf(" ") > MAX / 2 ? cut.lastIndexOf(" ") : MAX).replace(/[\s,;:.–-]+$/, "")}…`;
}

/**
 * The page's title without the site's name; "" when the page says none, or isn't the one asked for (a bot check).
 * @param {string} html @param {string} url
 */
export function titleOf(html, url) {
  const tag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = meta(html, "og:title") || plain(tag?.[1] || "");
  if (!title || NOT_THE_PAGE.test(title)) return "";
  const host = hostOf(url);
  // the site as titles name it: og:site_name, "example.com", "example"
  const sites = [meta(html, "og:site_name"), host, host.split(".").slice(0, -1).join("."), host.split(".").at(-2) || ""]
    .map(bare)
    .filter(Boolean);
  const isSite = (/** @type {string} */ s) => sites.includes(bare(s));
  let parts = title.split(/(\s+(?:[|·•–—-]|::)\s+)/); // text, separator, text…
  while (parts.length > 1 && isSite(parts[parts.length - 1])) parts = parts.slice(0, -2);
  while (parts.length > 1 && isSite(parts[0])) parts = parts.slice(2);
  const name = parts.join("").trim();
  // a site's front page is named by the site
  return short(name);
}

/** A name from the address: its last part with words in it, else the site ("example.com"). @param {string} url */
export function nameFromUrl(url) {
  const { pathname } = new URL(url);
  const host = hostOf(url);
  for (const part of pathname.split("/").reverse()) {
    let text = part;
    try {
      text = decodeURIComponent(part);
    } catch {
      // (a stray % in it: as it is)
    }
    const words = text
      .replace(/\.[a-z0-9]{2,5}$/i, "")
      .split(/[-_+\s]+/)
      .filter((w) => w && !/^\d{4,}$/.test(w) && !/^(?=.*\d)[a-z\d]{8,}$/i.test(w));
    if (!words.some((w) => /\p{L}{3}/u.test(w)) || words.every((w) => EMPTY_WORDS.has(w.toLowerCase()))) continue;
    // Polish titles have a capital only at the start
    const each = !host.endsWith(".pl");
    const cap = (/** @type {string} */ w) => w[0].toUpperCase() + w.slice(1);
    return short(words.map((w, i) => (i === 0 || (each && !SMALL.has(w.toLowerCase())) ? cap(w) : w)).join(" "));
  }
  return host;
}
