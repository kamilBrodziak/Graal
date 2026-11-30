// The page reading for order capture: injected (with shop.js, or alone by the Orders page's "Recheck all orders")
// into the shop's tab. Defines globalThis.__mgSnapshot() -> { rows, lines, url, title }: for every visible bit of
// text with a price, the block it belongs to (a table row, a list item, or the element whose parent repeats it), in
// page order; plus the page's text lines. Bundles whose product list is collapsed ("show products (4)", Gamefound
// only builds the list when it's opened) are expanded first: that link only shows the list, it changes nothing.
// It reads product names, prices and dates only (no address is kept by the reader) and never clicks anything else.
(() => {
  // currency signs: the panel passes rules/money.json's (`sym`); this default is only for a call without them
  const DEFAULT_SYM = String.raw`zł|zl|PLN|EUR|USD|GBP|CZK|Kč|€|\$|£`;
  /** An amount with a currency next to it. shop.js uses the same one (globalThis.__mgMoney). */
  const moneyRe = (sym = DEFAULT_SYM) =>
    new RegExp(String.raw`(?:${sym})\s?\d|\d(?:[\d \u00a0\u202f.,]*\d)?\s?(?:${sym})`, "i");
  let MONEY = moneyRe();
  globalThis.__mgMoney = () => MONEY;
  const SHOW = /^\s*\^?\s*(show|pokaż)\s+(products?|produkty?)\s*\(\d+\)\s*$/i;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
  };
  // MyGrail's own elements on the page (the panel, its grips, the pick highlight)
  const ours = (el) => !!el?.closest?.("[data-mg-shop], [data-mg-grip], [data-mg-ui]");
  const linesOf = (el) =>
    (el.innerText || "")
      .split(/[\n\t]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Open collapsed bundle lists: the innermost link / button of each "show products (N)". -> how many. */
  function expandBundles() {
    let n = 0;
    for (const el of document.querySelectorAll("a, button, [role=button]")) {
      if (ours(el) || !SHOW.test(el.textContent || "") || !visible(el)) continue;
      if ([...el.querySelectorAll("a, button, [role=button]")].some((c) => SHOW.test(c.textContent || ""))) continue; // an inner one is the toggle
      el.click();
      n++;
    }
    return n;
  }

  function rowOf(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.tagName === "TR" || e.tagName === "LI") return e;
      const p = e.parentElement;
      if (!p) break;
      const same = [...p.children].filter((c) => c !== e && c.tagName === e.tagName && c.className === e.className);
      const text = (e.innerText || "").length;
      // a block with nothing but a price is one line of a card (Amazon: title, seller, price are sibling divs)
      const onlyMoney = !/\p{L}{2,}/u.test((e.innerText || "").replace(/zł|zl|PLN|EUR|USD|GBP|CZK|Kč/gi, ""));
      if (same.length && text < 700 && e !== el && !onlyMoney) return e;
      if (text > 700) break;
    }
    return el.parentElement || el;
  }

  globalThis.__mgSnapshot = async ({ expand = true, sym = null } = {}) => {
    if (sym) MONEY = moneyRe(sym);
    let expanded = 0;
    if (expand) {
      expanded = expandBundles();
      if (expanded) await wait(900);
    }
    // the heading a block sits under ("Other users added", "Order summary"…): the nearest one before it
    const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,[role=heading]")].filter((h) => !ours(h) && visible(h));
    const sectionOf = (row) => {
      let best = "";
      for (const h of heads)
        if (h.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING && !h.contains(row))
          best = (h.innerText || "").trim().slice(0, 80);
      return best;
    };
    const rows = [];
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.nodeValue || "";
      const elText = (e) => (e?.innerText || "").trim();
      const near = (re) =>
        re.test(text) || re.test(elText(n.parentElement)) || re.test(elText(n.parentElement?.parentElement));
      // a product card without a price ("Quantity: 1": a bundle's product)
      const qtyOnly =
        !MONEY.test(text) &&
        /^\s*(quantity|ilość|qty)\b/i.test(text) &&
        near(/^\s*(quantity|ilość|qty)\s*:?\s*\d+\s*$/i);
      // "show / hide products (9)": the line before it is a bundle (the toggle can sit outside the price's block)
      // Gamefound splits it: "show " <span>products</span> (<span>4</span>)
      const mark =
        /^\s*\^?\s*(show|hide|pokaż|ukryj)\b/i.test(text) &&
        near(/(show|hide|pokaż|ukryj)\s+(products?|produkty?)\s*\(\d+\)/i);
      if (!MONEY.test(text) && !qtyOnly && !mark) continue;
      const leaf = n.parentElement;
      if (!leaf || ours(leaf) || !visible(leaf)) continue;
      if (mark) {
        rows.push({ lines: [text.trim()], mark: true });
        continue;
      }
      const row = rowOf(leaf);
      if (!row || seen.has(row)) continue;
      if (qtyOnly && MONEY.test(row.innerText || "")) continue; // part of a priced block: read with it
      seen.add(row);
      rows.push({
        lines: linesOf(row).slice(0, 80),
        img: !!row.querySelector("img"),
        section: sectionOf(row),
        ...(qtyOnly ? { member: true } : {}),
      });
    }
    const lines = (document.body.innerText || "")
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 4000);
    return { rows, lines, url: location.href, title: document.title, expanded };
  };
})();
