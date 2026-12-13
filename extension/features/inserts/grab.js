// A shop's product page read into plain data (features/inserts/shop.js makes an insert of it). One function with
// nothing from outside: background.js runs it on the tab you right-clicked (chrome.scripting, `func`), the app on a
// page it fetched (DOMParser). `config` is shops.json; `doc` and `href` default to the tab's own page.
export function grab(config, doc = document, href = location.href) {
  const abs = (u) => {
    try {
      return u ? new URL(u, href).href : "";
    } catch {
      return "";
    }
  };
  const host = (() => {
    try {
      return new URL(href).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const html = doc.documentElement ? doc.documentElement.outerHTML : "";
  const platforms = config?.platforms || {};
  let platform = "";
  for (const [name, p] of Object.entries(platforms)) {
    const byHost = (p.hosts || []).some((h) => host === h || host.endsWith(`.${h}`));
    const bySign = (p.signs || []).some((s) => html.toLowerCase().includes(String(s).toLowerCase()));
    if (byHost || bySign) {
      platform = name;
      break;
    }
  }
  const hints = platforms[platform] || {};
  const first = (sel) => {
    if (!sel) return null;
    try {
      return doc.querySelector(sel);
    } catch {
      return null;
    }
  };
  const all = (sel) => {
    if (!sel) return [];
    try {
      return Array.from(doc.querySelectorAll(sel));
    } catch {
      return [];
    }
  };
  // the biggest picture an <img> or a link offers
  const pictureOf = (el) => {
    if (el.tagName === "A") return abs(el.getAttribute("href"));
    const set = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
    const best = set
      .split(",")
      .map((s) => s.trim().split(/\s+/))
      .filter((p) => p[0])
      .sort((a, b) => (parseFloat(b[1]) || 0) - (parseFloat(a[1]) || 0))[0];
    return abs(
      el.getAttribute("data-zoom-image") ||
        el.getAttribute("data-large") ||
        el.getAttribute("data-full") ||
        best?.[0] ||
        el.getAttribute("data-src") ||
        el.getAttribute("src"),
    );
  };
  const metas = {};
  for (const m of all("meta[property], meta[name], meta[itemprop]")) {
    const k = (m.getAttribute("property") || m.getAttribute("name") || m.getAttribute("itemprop") || "").toLowerCase();
    const v = m.getAttribute("content");
    if (k && v) (metas[k] ||= []).push(v);
  }
  const json = {};
  for (const [key, spec] of Object.entries(hints.json || {})) {
    const el = first(spec.sel);
    if (el) json[key] = el.textContent || "";
  }
  const desc = hints.description
    ? String(hints.description)
        .split(",")
        .map((s) => first(s.trim()))
        .find((el) => el && el.textContent.trim())
    : null;
  const price = hints.price
    ? String(hints.price)
        .split(",")
        .map((s) => first(s.trim()))
        .find((el) => el && /\d/.test(el.textContent))
    : null;
  // in the tab: the pictures shown big enough to be the product's (a fetched page has no sizes)
  const big = all("img")
    .filter((i) => (i.naturalWidth || 0) >= 400 && (i.naturalHeight || 0) >= 300)
    .map(pictureOf);
  return {
    url: href,
    host,
    platform,
    title: doc.title || "",
    h1: (first("h1")?.textContent || "").trim().replace(/\s+/g, " "),
    lang: doc.documentElement?.getAttribute("lang") || "",
    metas,
    jsonld: all('script[type="application/ld+json"]').map((s) => s.textContent || ""),
    json,
    descriptionHtml: desc ? desc.innerHTML : "",
    priceText: price ? price.textContent.trim().replace(/\s+/g, " ") : "",
    gallery: [...new Set(all(hints.gallery).map(pictureOf).filter(Boolean))],
    bigImages: [...new Set(big.filter(Boolean))],
  };
}
