// Reading an insert by its link, in the Graal tab: Printables and MakerWorld through their APIs (sources.js), a shop's
// page fetched and read like the right-click reads an open tab (grab.js -> shop.js; a Shopify shop's product JSON
// instead). A shop needs access to its pages, asked with your click (askShopAccess). A shop that refuses Graal's
// request (a bot check: Etsy and others) is read from its open tab instead: the right-click item.
import { fetchTimeout } from "../../core/net.js";
import { moduleLabels, format } from "../../core/ui/component/labels.js";
import { sourceOf, siteIdOf, applyFetched } from "./insert.js";
import { readPrintables, readMakerworld } from "./sources.js";
import { grab } from "./grab.js";
import { SHOPS, fromReading, fromShopify, shopifyJsonUrl } from "./shop.js";

const labels = await moduleLabels(import.meta.url);

/** Access to a shop's pages, asked from a click (Chrome wants one). -> "ok" | "refused" | "noUrl" */
export async function askShopAccess(url) {
  if (sourceOf(url) !== "shop") return "ok";
  const origin = new URL(url).origin;
  if (await chrome.permissions.contains({ origins: [`${origin}/*`] })) return "ok";
  return (await chrome.permissions.request({ origins: [`${origin}/*`] })) ? "ok" : "refused";
}

/** An insert's link -> its draft (insert.js newInsert / applyFetched take it). Throws with a message to show. */
export async function readLink(url) {
  const source = sourceOf(url);
  if (!source) throw new Error(labels.notALink);
  if (source === "printables" || source === "makerworld") {
    const id = siteIdOf(url);
    if (!id) throw new Error(format(labels.noModelId, { site: source === "printables" ? "Printables" : "MakerWorld" }));
    return source === "printables" ? readPrintables(id) : readMakerworld(id);
  }
  return readShop(url);
}

/** A shop's product page, fetched and read. */
async function readShop(url) {
  let res;
  try {
    res = await fetchTimeout(url, { credentials: "omit" });
  } catch (e) {
    throw new Error(format(labels.cantFetch, { error: e.message }));
  }
  if (!res.ok) throw new Error(format(labels.refused, { status: res.status }));
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const reading = grab(SHOPS, doc, res.url || url);
  if (SHOPS.platforms[reading.platform]?.productJson) {
    const j = await fetchTimeout(shopifyJsonUrl(res.url || url))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (j?.product) return withFallbacks(fromShopify(j.product, url), fromReading(reading));
  }
  return fromReading(reading);
}

/** A draft from a shop's JSON, with what it lacks from the page (its currency, a description). */
function withFallbacks(draft, page) {
  if (draft.price && !draft.price.currency) draft.price.currency = page.price?.currency || "PLN";
  if (!draft.description) draft.description = page.description;
  if (!draft.images.length) draft.images = page.images;
  return draft;
}

/**
 * ↻ Sync: other people's Printables and MakerWorld inserts read again (their counts, photos, files, profiles; your
 * fields stay). `inserts`: inserts.json's object. -> { read, updated: those the site changed since, failed, list: each one
 * as { id, title, updated } or { id, title, error } }
 * @param {Record<string, any>} inserts @param {(text: string) => void} [report]
 */
export async function refreshSiteInserts(inserts, report = () => {}) {
  const list = Object.values(inserts).filter(
    (i) => !i.trashed && (i.source === "printables" || i.source === "makerworld"),
  );
  /** @type {{ read: number, updated: number, failed: number, list: any[] }} */
  const out = { read: 0, updated: 0, failed: 0, list: [] };
  for (const [n, ins] of list.entries()) {
    report(format(labels.readingInsert, { n: n + 1, total: list.length }));
    try {
      const before = ins.updated;
      applyFetched(ins, await readLink(ins.url));
      out.read++;
      const updated = Boolean(before && ins.updated && ins.updated > before);
      if (updated) out.updated++;
      out.list.push({ id: ins.id, title: ins.title || ins.url, updated });
    } catch (e) {
      out.failed++;
      out.list.push({ id: ins.id, title: ins.title || ins.url, error: e.message });
    }
  }
  return out;
}
