// "Graal: capture this order" – injected into the current tab only when you ask (context menu,
// keyboard shortcut). Shows the review panel (shop.html) and answers its commands: the page snapshot,
// and picking a value by clicking it. It reads product names, prices and dates only (not your address),
// and never clicks anything on the shop.
(() => {
  // an older copy left in the page (an earlier capture, or the extension was reloaded / updated since): replaced,
  // so the page side is always the extension's current one (the panel reads the page again anyway)
  if (window.__mgShop) {
    try {
      window.__mgShop.dispose?.();
    } catch {}
  }
  // an amount with a currency: snapshot.js's, with the currencies the panel passed (rules/money.json)
  const MONEY = { test: (t) => (globalThis.__mgMoney?.() || /\d/).test(t) };
  // the panel's frame (core/page/panel-frame.js) and picking on the page (core/page/picker.js), injected before this
  let panel = null;
  const ours = (el) => !!panel?.ours(el);
  const P = globalThis.__mgPicker(ours);
  const { visible, pick, pickEl, elOf, sig, pathOf, general, lca, textOf, bare, query } = P;
  const linesOf = (el) =>
    (el.innerText || "")
      .split(/[\n\t]+/)
      .map((x) => x.trim())
      .filter(Boolean);

  // the page reading itself is in snapshot.js (injected before this file): globalThis.__mgSnapshot()

  /* ---------- site profiles: where this shop puts each value (taught by picking, see ../profiles.js) ---------- */
  /**
   * Products: the block that holds the picked name and price (with a second product's name picked, the
   * repeating block is the one under their common parent), plus where each part sits inside it.
   * args: { name, price, qty, tax, local, bundleName, second } tokens; { container } the existing rule when
   * only some parts are picked again. -> { container, name, nameSample, price, … } or { error }
   */
  function itemRule(a) {
    const parts = ["name", "local", "bundleName", "variant", "price", "qty", "tax"];
    let container = a.container || null;
    let box = null;
    if (elOf(a.name) && elOf(a.price)) {
      box = lca(parts.map((p) => elOf(a[p])));
      const second = elOf(a.second);
      if (second && !box.contains(second)) {
        const top = lca([box, second]);
        while (box.parentElement && box.parentElement !== top) box = box.parentElement;
      }
      if (box === document.body || box === document.documentElement)
        return { error: "The name and the price have no common block – pick them in the same product." };
      container = general(pathOf(box, document.body));
    }
    if (!container) return { error: "Pick the product's name and its price first." };
    const out = { container };
    for (const p of parts) {
      const e = elOf(a[p]);
      if (!e) continue;
      let c = box && box.contains(e) ? box : null;
      if (!c) {
        try {
          c = e.closest(bare(container));
        } catch {}
      }
      if (!c) return { error: `That value (${p}) isn't inside the product's block.` };
      out[p] = pathOf(e, c);
      out[`${p}Sample`] = textOf(e).slice(0, 120);
    }
    return out;
  }

  /** A bundle's products: one (or two, to see how they repeat) picked product names. -> { unit, name, inside, sample } */
  function memberRule(a) {
    const first = elOf(a.first);
    if (!first) return { error: "Pick a product inside the bundle." };
    let root = document.body;
    let inside = false;
    try {
      const c = a.container && first.closest(bare(a.container));
      if (c) (root = c), (inside = true);
    } catch {}
    const second = elOf(a.second);
    if (second && second !== first) {
      const top = lca([first, second]);
      let unit = first;
      while (unit.parentElement && unit.parentElement !== top) unit = unit.parentElement;
      return {
        unit: `${pathOf(top, root) || ":scope"} > ${sig(unit)}`,
        name: pathOf(first, unit),
        inside,
        sample: textOf(first).slice(0, 120),
      };
    }
    return { unit: general(pathOf(first, root)), name: "", inside, sample: textOf(first).slice(0, 120) };
  }

  /** A value of the order (total, shipping…): where it is, and the label before it ("Razem") as a fallback. */
  function fieldRule({ token }) {
    const e = elOf(token);
    if (!e) return { error: "Pick the value on the page." };
    return { sel: pathOf(e, document.body), label: labelBefore(e), sample: textOf(e).slice(0, 120) };
  }
  // the nearest text before the value that's words, not an amount
  function labelBefore(e) {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    w.currentNode = e;
    for (let n = w.previousNode(), k = 0; n && k < 40; n = w.previousNode(), k++) {
      const t = (n.nodeValue || "").trim();
      if (!t || e.contains(n) || ours(n.parentElement) || MONEY.test(t) || !/\p{L}{3}/u.test(t)) continue;
      return t.slice(0, 60);
    }
    return "";
  }

  /* ---------- what isn't the order (../capture/exclusions.js) ---------- */
  /**
   * The block to leave out for a clicked element: the one holding everything like it (other products of the same
   * list, with their heading), or `up` steps wider / narrower. It's outlined.
   * -> { up, max, sel, label (its heading or first words), heading (the clicked heading's text, else "") }
   */
  function excludeRule({ token, up = null }) {
    const el = elOf(token);
    if (!el) return null;
    const chain = [];
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) chain.push(e);
    if (!chain.length) return null;
    const alike = (e) =>
      !!e.parentElement &&
      [...e.parentElement.children].some((c) => c !== e && c.tagName === e.tagName && c.className === e.className);
    const isHead = (e) => /^H[1-6]$/.test(e.tagName) || e.getAttribute("role") === "heading";
    let at = up;
    if (at == null) {
      // the outermost repeated block that still fits in a part of the page, then the list around it
      const big = (e) => e.getBoundingClientRect().height > document.documentElement.scrollHeight * 0.6;
      const k = chain.findIndex((e) => alike(e) && linesOf(e).length > 1);
      at = k >= 0 && k + 1 < chain.length ? k + 1 : 0;
      // the list with the heading over it
      const over = chain[at + 1];
      if (
        over &&
        !big(over) &&
        [...over.children].some((c) => isHead(c) || (c !== chain[at] && c.querySelector("h1,h2,h3,h4,h5,h6")))
      )
        at++;
      if (at > 0 && big(chain[at])) at--;
    }
    at = Math.max(0, Math.min(at, chain.length - 1));
    const block = chain[at];
    outline({ el: block });
    const head = block.querySelector("h1,h2,h3,h4,h5,h6,[role=heading]");
    const clicked = el.closest("h1,h2,h3,h4,h5,h6,[role=heading]");
    return {
      up: at,
      max: chain.length - 1,
      sel: pathOf(block, document.body),
      label: (textOf(head) || linesOf(block)[0] || "").split("\n")[0].slice(0, 60),
      heading: clicked ? textOf(clicked).split("\n")[0].slice(0, 60) : "",
    };
  }

  let lines = [];
  let fade = 0;
  /**
   * Outlines a block on the page (null: none), scrolled to: `el`, the ones a selector finds, or a heading with a
   * text. `briefly`: only for a moment. -> how many
   */
  function outline(at) {
    clearTimeout(fade);
    lines.forEach((l) => l.remove());
    lines = [];
    if (!at) return 0;
    const has = (h) => (h.innerText || "").toLowerCase().includes(String(at.text).toLowerCase());
    const els = at.el
      ? [at.el]
      : at.sel
        ? query(document.body, at.sel, true)
        : [...document.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]")].filter(has);
    const shown = els.filter((e) => !ours(e) && visible(e));
    lines = shown.map((e) => {
      const r = e.getBoundingClientRect();
      const o = document.createElement("div");
      o.dataset.mgUi = "1";
      Object.assign(o.style, {
        position: "absolute",
        pointerEvents: "none",
        border: "3px dashed #b45309",
        background: "rgba(180,83,9,.12)",
        borderRadius: "4px",
        boxSizing: "border-box",
        zIndex: "2147483645",
        left: `${r.left + scrollX}px`,
        top: `${r.top + scrollY}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      });
      document.documentElement.appendChild(o);
      return o;
    });
    const r = shown[0]?.getBoundingClientRect();
    if (r && (r.bottom < 0 || r.top > innerHeight)) shown[0].scrollIntoView({ block: "center" });
    if (at.briefly) fade = setTimeout(() => outline(null), 4000);
    return shown.length;
  }

  /** A layout applied to this page: the raw texts (lib/profile.js readWithProfile parses them). */
  function applyLayout({ exclude = [], ...layout }) {
    const it = layout.item || {};
    const out = exclude.flatMap((sel) => query(document.body, sel, true));
    let boxes = it.container ? query(document.body, it.container, true).filter((b) => !ours(b) && visible(b)) : [];
    boxes = boxes.filter((b) => !out.some((o) => o.contains(b)));
    boxes = boxes.filter((b) => !boxes.some((o) => o !== b && o.contains(b))); // nested matches: the outer one
    const part = (b, p) => (it[p] ? textOf(query(b, it[p])) : null);
    const items = boxes.map((b) => ({
      lines: linesOf(b).slice(0, 80),
      name: part(b, "name"),
      local: part(b, "local"),
      bundleName: part(b, "bundleName"),
      variant: part(b, "variant"),
      price: part(b, "price"),
      qty: part(b, "qty"),
      tax: part(b, "tax"),
      members: [],
    }));
    const m = it.members;
    if (m?.unit) {
      const nameIn = (u) => textOf(m.name ? query(u, m.name) : u);
      if (m.inside) boxes.forEach((b, i) => (items[i].members = query(b, m.unit, true).map(nameIn).filter(Boolean)));
      else
        for (const u of query(document.body, m.unit, true)) {
          // a product listed after a bundle's block belongs to the last block before it
          let k = -1;
          boxes.forEach((b, i) => (b.compareDocumentPosition(u) & Node.DOCUMENT_POSITION_FOLLOWING ? (k = i) : 0));
          const n = nameIn(u);
          if (k >= 0 && n) items[k].members.push(n);
        }
    }
    const fields = {};
    for (const [f, r] of Object.entries(layout.fields || {}))
      fields[f] = r?.sel ? textOf(query(document.body, r.sel)) : null;
    return { items, fields };
  }

  /* ---------- panel ---------- */
  const COMMANDS = {
    snapshot: (a) => {
      if (typeof globalThis.__mgSnapshot !== "function")
        throw new Error(
          "The page reader isn't loaded: reload the extension (chrome://extensions) and this page, then capture again.",
        );
      return globalThis.__mgSnapshot(a);
    },
    pick: () => pick(),
    pickEl: () => pickEl(),
    itemRule,
    memberRule,
    fieldRule,
    applyLayout,
    excludeRule,
    outline: (a) => outline(a),
  };
  function show() {
    if (panel?.frame() && document.documentElement.contains(panel.frame())) return;
    panel = globalThis.__mgPanelFrame({
      src: `features/orders/capture/capture.html?href=${encodeURIComponent(location.href)}`,
      mark: "modelMakerShop",
      name: "shop",
      rectKey: "shopPanelRect",
      onCommand: (cmd, a) => (COMMANDS[cmd] ? COMMANDS[cmd](a) : null),
      onClose: () => (P.stop(), outline(null)),
    });
  }

  window.__mgShop = {
    show,
    // false once the extension was reloaded (this copy can't talk to it any more)
    ok: () => !!chrome.runtime?.id,
    dispose: () => {
      P.stop();
      outline(null);
      panel?.close();
      panel = null;
    },
  };
  show();
})();
