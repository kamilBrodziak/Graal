// @ts-check
// A shop's product page (as grab.js read it) -> an insert draft: its name, description, photos and price. Read from,
// best first: the platform's own JSON on the page (shops.json `json`), the JSON-LD Product most shops publish for
// search engines, the platform's places on the page (shops.json `description` / `price` / `gallery`), OpenGraph tags.
// A Shopify shop's product JSON (`<address>.json`) has everything: fromShopify.
import SHOPS from "./shops.json" with { type: "json" };
import { htmlToMd, textToMd } from "./insert.js";

export { SHOPS };

/** At most this many photos are kept from a page. */
const MAX_PHOTOS = 30;

/** JSON text read safely (null when it isn't JSON). @param {string} text */
function parseJson(text) {
  try {
    return JSON.parse(String(text || "").trim());
  } catch {
    return null;
  }
}

/** Every node of a JSON-LD block (its @graph and lists flattened). @param {any} j @returns {any[]} */
function nodes(j) {
  if (!j || typeof j !== "object") return [];
  if (Array.isArray(j)) return j.flatMap(nodes);
  return [j, ...(Array.isArray(j["@graph"]) ? j["@graph"].flatMap(nodes) : [])];
}

const isProduct = (/** @type {any} */ n) => [].concat(n?.["@type"] || []).some((t) => /(^|\/)Product$/.test(String(t)));

/** The page's JSON-LD Products, merged (a page may describe one product in several blocks). @param {string[]} blocks */
export function productOf(blocks) {
  /** @type {any} */
  const out = {};
  for (const n of (blocks || []).flatMap((b) => nodes(parseJson(b))).filter(isProduct))
    for (const [k, v] of Object.entries(n)) if (out[k] === undefined || out[k] === "") out[k] = v;
  return Object.keys(out).length ? out : null;
}

/** A JSON-LD image value (text, list, ImageObject) as addresses. @param {any} v @returns {string[]} */
const imagesOf = (v) =>
  []
    .concat(v || [])
    .flatMap((x) => (typeof x === "string" ? [x] : x?.url ? [x.url] : x?.contentUrl ? [x.contentUrl] : []));

/** A JSON-LD offer's price. @param {any} offers -> { amount, currency } or null */
function offerPrice(offers) {
  const list = [].concat(offers || []).flatMap((o) => (o?.offers ? [].concat(o.offers) : [o]));
  for (const o of list) {
    const amount = parseAmount(o?.price ?? o?.lowPrice ?? o?.priceSpecification?.price);
    if (amount) return { amount, currency: String(o.priceCurrency || o.priceSpecification?.priceCurrency || "") };
  }
  return null;
}

/** "1 299,00 zł", "$45.00", "41.42" -> the number (null when there's none). @param {any} v */
export function parseAmount(v) {
  if (typeof v === "number") return v > 0 ? v : null;
  const m = String(v ?? "")
    .replace(/\u00a0/g, " ")
    .match(/\d[\d\s.,]*/);
  if (!m) return null;
  let s = m[0].trim().replace(/\s/g, "");
  // the last separator followed by two digits is the decimal one
  const dec = s.match(/[.,](\d{1,2})$/);
  s = dec ? `${s.slice(0, -dec[0].length).replace(/[.,]/g, "")}.${dec[1]}` : s.replace(/[.,]/g, "");
  const n = Number(s);
  return n > 0 ? n : null;
}

/** The currency a price text or a shop's address points to. @param {string} text @param {string} host */
export function currencyOf(text, host = "") {
  const t = String(text || "").toLowerCase();
  for (const [sign, code] of Object.entries(SHOPS.currencies)) if (t.includes(sign)) return code;
  for (const [end, code] of Object.entries(SHOPS.hostCurrencies)) if (String(host).endsWith(end)) return code;
  return "";
}

/** A platform's own JSON on the page (shops.json `json`): photos and variants. @param {any} reading */
function platformJson(reading) {
  const spec = SHOPS.platforms[reading.platform]?.json || {};
  const base = reading.url;
  const abs = (/** @type {string} */ u) => {
    try {
      return new URL(u, base).href;
    } catch {
      return "";
    }
  };
  /** @type {{ photos: string[], variants: { name: string, amount: number }[] }} */
  const out = { photos: [], variants: [] };
  const photos = spec.photos && parseJson(reading.json?.photos);
  if (photos) out.photos = Object.values(photos).map((p) => abs(typeof p === "string" ? p : p?.[spec.photos.url]));
  const variants = spec.variants && parseJson(reading.json?.variants);
  if (variants)
    out.variants = Object.values(variants)
      .map((v) => ({ name: String(v?.[spec.variants.name] || ""), amount: parseAmount(v?.[spec.variants.price]) || 0 }))
      .filter((v) => v.amount > 0);
  out.photos = out.photos.filter(Boolean);
  return out;
}

/** A page's title without the shop's name after it ("Insert – Shop"). @param {string} t */
const cleanTitle = (t) =>
  String(t || "")
    .replace(/\s+[|–—-]\s+[^|–—-]+$/, "")
    .trim();

/**
 * A product page as grab.js read it -> an insert draft { source: "shop", url, shop, title, author, description,
 * images, price, variants }.
 * @param {any} reading
 */
export function fromReading(reading) {
  const r = reading || {};
  const meta = (/** @type {string} */ k) => r.metas?.[k]?.[0] || "";
  const product = productOf(r.jsonld);
  const own = platformJson(r);
  const title = String(product?.name || "").trim() || meta("og:title") || r.h1 || cleanTitle(r.title) || r.host || "";
  const description = r.descriptionHtml
    ? htmlToMd(r.descriptionHtml)
    : product?.description
      ? textToMd(product.description)
      : textToMd(meta("og:description") || meta("description"));
  // the first source with several photos, else everything found
  const sources = [
    own.photos,
    imagesOf(product?.image),
    r.gallery || [],
    r.metas?.["og:image"] || [],
    r.bigImages || [],
  ];
  const several = sources.find((s) => s.length > 1);
  const images = [...new Set((several || sources.flat()).filter((u) => /^https?:\/\//.test(u)))].slice(0, MAX_PHOTOS);
  const variants = own.variants;
  const fromOffer = offerPrice(product?.offers);
  // the page's first variant is the one it shows (its default)
  const amount = variants.length
    ? variants[0].amount
    : fromOffer?.amount ||
      parseAmount(r.priceText) ||
      parseAmount(meta("product:price:amount") || meta("og:price:amount"));
  const currency =
    fromOffer?.currency ||
    meta("product:price:currency") ||
    meta("og:price:currency") ||
    currencyOf(r.priceText, r.host) ||
    currencyOf("", r.host) ||
    "PLN";
  const brand = product?.brand;
  return {
    source: "shop",
    url: r.url || "",
    shop: r.host || "",
    title: String(title).trim(),
    author: (typeof brand === "string" ? brand : brand?.name) || meta("og:site_name") || "",
    description,
    images,
    price: amount ? { amount, currency: String(currency).toUpperCase() } : null,
    variants,
  };
}

/** A Shopify product (`<product address>.json`'s `product`) -> an insert draft. @param {any} p @param {string} url */
export function fromShopify(p, url) {
  const host = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const variants = (p.variants || [])
    .map((/** @type {any} */ v) => ({
      name: v.title === "Default Title" ? "" : v.title || "",
      amount: parseAmount(v.price) || 0,
    }))
    .filter((/** @type {any} */ v) => v.amount > 0);
  const amount = variants.length ? variants[0].amount : null;
  return {
    source: "shop",
    url,
    shop: host,
    title: p.title || "",
    author: p.vendor || "",
    description: htmlToMd(p.body_html || ""),
    tags:
      typeof p.tags === "string"
        ? p.tags
            .split(",")
            .map((/** @type {string} */ t) => t.trim())
            .filter(Boolean)
        : p.tags || [],
    images: (p.images || [])
      .map((/** @type {any} */ i) => i.src)
      .filter(Boolean)
      .slice(0, MAX_PHOTOS),
    price: amount ? { amount, currency: currencyOf("", host) || "" } : null,
    variants: variants.length > 1 ? variants : [],
  };
}

/** The address of a Shopify product's JSON (its page's address + .json). @param {string} url */
export function shopifyJsonUrl(url) {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  return `${u.href.replace(/\/$/, "")}.json`;
}
