// "MyGrail: capture this order" – injected into the current tab only when you ask (context menu,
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
    document.querySelectorAll("iframe[data-mg-shop], div[data-mg-grip]").forEach((e) => e.remove());
  }
  // an amount with a currency: snapshot.js's, with the currencies the panel passed (rules/money.json)
  const MONEY = { test: (t) => (globalThis.__mgMoney?.() || /\d/).test(t) };
  let frame = null;

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
  };
  const ours = (el) => frame && (el === frame || frame.contains(el));
  const linesOf = (el) =>
    (el.innerText || "")
      .split(/[\n\t]+/)
      .map((x) => x.trim())
      .filter(Boolean);

  // the page reading itself is in snapshot.js (injected before this file): globalThis.__mgSnapshot()

  /* ---------- picking a value by clicking it ---------- */
  let picking = null;
  let lastPicked = null;
  const box = document.createElement("div");
  box.dataset.mgUi = "1";
  Object.assign(box.style, {
    position: "fixed",
    pointerEvents: "none",
    border: "2px solid #1f6f5c",
    background: "rgba(31,111,92,.12)",
    zIndex: "2147483645",
    borderRadius: "4px",
    display: "none",
  });
  function onMove(e) {
    const t = e.target;
    if (ours(t)) return (box.style.display = "none");
    const r = t.getBoundingClientRect();
    Object.assign(box.style, {
      display: "block",
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
  }
  function stopPick(value) {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    box.style.display = "none";
    const p = picking;
    picking = null;
    p?.(value);
  }
  function onClick(e) {
    if (ours(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    lastPicked = e.target;
    stopPick((e.target.innerText || e.target.textContent || "").trim().slice(0, 300));
  }
  const onKey = (e) => e.key === "Escape" && stopPick(null);
  function pick() {
    return new Promise((resolve) => {
      if (picking) stopPick(null);
      picking = resolve;
      document.documentElement.appendChild(box);
      document.addEventListener("mousemove", onMove, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("keydown", onKey, true);
    });
  }

  /* ---------- site profiles: where this shop puts each value (taught by picking, see lib/profile.js) ---------- */
  // picked elements by token, while the page is open (the panel keeps the tokens until the profile is saved)
  const tokens = new Map();
  let tokenSeq = 0;
  async function pickEl() {
    const text = await pick();
    if (text == null || !lastPicked) return null;
    const token = `t${++tokenSeq}`;
    tokens.set(token, lastPicked);
    return { token, text };
  }
  const elOf = (t) => (t ? tokens.get(t) || null : null);

  // one step of a selector: an id that isn't generated, else the tag with up to 3 plain classes (+ its position
  // among its siblings when they look the same)
  const plainClass = (c) => /^[A-Za-z_-][\w-]*$/.test(c) && !/\d{3,}/.test(c) && c.length < 40;
  function sig(e) {
    if (e.id && /^[A-Za-z][\w-]*$/.test(e.id) && !/\d{3,}/.test(e.id)) return `#${CSS.escape(e.id)}`;
    return (
      e.tagName.toLowerCase() +
      [...e.classList]
        .filter(plainClass)
        .slice(0, 3)
        .map((c) => `.${CSS.escape(c)}`)
        .join("")
    );
  }
  const matches = (e, s) => {
    try {
      return e.matches(s);
    } catch {
      return false;
    }
  };
  function step(e) {
    const s = sig(e);
    const p = e.parentElement;
    if (s.startsWith("#") || !p) return s;
    const kids = [...p.children];
    if (kids.filter((c) => matches(c, s)).length < 2) return s;
    return `${s}:nth-of-type(${kids.filter((c) => c.tagName === e.tagName).indexOf(e) + 1})`;
  }
  /** The shortest selector for el inside root (":scope …"); "" when el is root. */
  function pathOf(el, root) {
    if (el === root) return "";
    const parts = [];
    for (let e = el; e && e !== root; e = e.parentElement) {
      parts.unshift(step(e));
      const sel = `:scope ${parts.join(" > ")}`;
      try {
        const found = root.querySelectorAll(sel);
        if (found.length === 1 && found[0] === el) return sel;
      } catch {}
    }
    return `:scope > ${parts.join(" > ")}`;
  }
  // the same selector without the last step's position: all the blocks that repeat like this one
  const general = (sel) => sel.replace(/:nth-of-type\(\d+\)$/, "");
  function lca(els) {
    const list = els.filter(Boolean);
    if (!list.length) return null;
    let a = list[0];
    for (const b of list.slice(1)) while (a && !a.contains(b)) a = a.parentElement;
    return a;
  }
  const textOf = (e) => (e ? (e.innerText || e.textContent || "").trim().slice(0, 400) : null);
  const bare = (sel) => String(sel || "").replace(/^:scope\s*>?\s*/, "");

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

  const query = (root, sel, all = false) => {
    try {
      return all ? [...root.querySelectorAll(sel)] : root.querySelector(sel);
    } catch {
      return all ? [] : null;
    }
  };
  /** A layout applied to this page: the raw texts (lib/profile.js readWithProfile parses them). */
  function applyLayout(layout) {
    const it = layout?.item || {};
    let boxes = it.container ? query(document.body, it.container, true).filter((b) => !ours(b) && visible(b)) : [];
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
    for (const [f, r] of Object.entries(layout?.fields || {}))
      fields[f] = r?.sel ? textOf(query(document.body, r.sel)) : null;
    return { items, fields };
  }

  /* ---------- panel ---------- */
  function show() {
    if (frame && document.documentElement.contains(frame)) return;
    frame = document.createElement("iframe");
    frame.dataset.mgShop = "1";
    frame.src = chrome.runtime.getURL(`features/orders/capture/capture.html?href=${encodeURIComponent(location.href)}`);
    Object.assign(frame.style, {
      position: "fixed",
      border: "1px solid #3b3641",
      borderRadius: "14px",
      boxShadow: "0 10px 40px rgba(0,0,0,.45)",
      zIndex: "2147483646",
      background: "#17151a",
      colorScheme: "normal",
    });
    placeDefault();
    document.documentElement.appendChild(frame);
    addGrips();
    // the size and place you left it at (every shop: the extension's storage, not the page's)
    chrome.storage.local
      .get(RECT_KEY)
      .then((x) => x[RECT_KEY] && place(x[RECT_KEY]))
      .catch(() => {});
  }

  /* ---------- where the panel is and how big: drag the header, resize from the corner, ↺ resets ---------- */
  const RECT_KEY = "shopPanelRect";
  const MIN_W = 440;
  const MIN_H = 420;
  function placeDefault() {
    Object.assign(frame.style, {
      left: "auto",
      top: "auto",
      // in the window's bottom-right corner, no gap
      right: "0",
      bottom: "0",
      width: "min(520px, calc(100vw - 2px))",
      height: "min(920px, calc(100vh - 2px))",
      maxHeight: "none",
    });
    moveGrips();
  }
  /* resize grips in the page, over the panel's bottom corners (left and right) */
  const grips = [];
  function addGrips() {
    for (const side of ["left", "right"]) {
      const g = document.createElement("div");
      g.dataset.mgGrip = side;
      g.title = "Drag to resize (remembered)";
      const line = "rgba(173,165,181,.85)";
      Object.assign(g.style, {
        position: "fixed",
        width: "18px",
        height: "18px",
        zIndex: "2147483647",
        cursor: side === "left" ? "nesw-resize" : "nwse-resize",
        background: `linear-gradient(${side === "left" ? "225deg" : "135deg"}, transparent 50%, ${line} 50%, ${line} 56%, transparent 56%, transparent 68%, ${line} 68%, ${line} 74%, transparent 74%)`,
      });
      g.addEventListener("mousedown", (e) => {
        e.preventDefault();
        startResize({ x: e.clientX, y: e.clientY, side });
      });
      document.documentElement.appendChild(g);
      grips.push(g);
    }
    moveGrips();
  }
  function moveGrips() {
    if (!frame || !grips.length) return;
    const r = frame.getBoundingClientRect();
    const [l, rt] = grips;
    Object.assign(l.style, { left: `${r.left + 4}px`, top: `${r.bottom - 22}px` });
    Object.assign(rt.style, { left: `${r.right - 22}px`, top: `${r.bottom - 22}px` });
  }
  const removeGrips = () => grips.splice(0).forEach((g) => g.remove());
  /**
   * Your size and place: its distance from the window's bottom-right corner (as the default), so a window that changes
   * – the dev tools opened, zoomed in or out – keeps it in its corner and on screen. null: the default.
   */
  let saved = null;
  addEventListener("resize", () => {
    if (frame && saved) place(saved);
    else moveGrips();
  });
  /** A saved rectangle ({ right, bottom, width, height }; an older { left, top, … } too), kept on screen. */
  function place(r) {
    const width = Math.max(MIN_W, Math.min(Number(r.width) || 0, innerWidth - 16));
    const height = Math.max(MIN_H, Math.min(Number(r.height) || 0, innerHeight - 16));
    const right = r.right != null ? Number(r.right) : innerWidth - (Number(r.left) || 0) - width;
    const bottom = r.bottom != null ? Number(r.bottom) : innerHeight - (Number(r.top) || 0) - height;
    saved = { right, bottom, width: Number(r.width) || width, height: Number(r.height) || height };
    Object.assign(frame.style, {
      left: "auto",
      top: "auto",
      // kept on screen with its border
      right: `${Math.min(Math.max(0, right || 0), Math.max(0, innerWidth - width - 2 * frame.clientLeft))}px`,
      bottom: `${Math.min(Math.max(0, bottom || 0), Math.max(0, innerHeight - height - 2 * frame.clientLeft))}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    moveGrips();
  }
  /** After a drag or a resize: remembered (every shop), and anchored to the corner again. */
  function saveRect() {
    if (!frame) return;
    const r = frame.getBoundingClientRect();
    // its size without the border (the frame's width and height don't count it)
    const border = 2 * frame.clientLeft;
    const rect = {
      right: Math.round(innerWidth - r.right),
      bottom: Math.round(innerHeight - r.bottom),
      width: Math.round(r.width - border),
      height: Math.round(r.height - border),
    };
    place(rect);
    chrome.storage.local.set({ [RECT_KEY]: rect }).catch(() => {});
  }
  function resetRect() {
    saved = null;
    chrome.storage.local.remove(RECT_KEY).catch(() => {});
    placeDefault();
  }
  /** Resize from a bottom corner (side: left | right): a cover over the page follows the mouse until it's released. */
  /** x, y: where the press was, in the page's pixels (screen pixels differ when the page is zoomed) */
  function startResize({ x = null, y = null, side = "right" }) {
    const r = frame.getBoundingClientRect();
    Object.assign(frame.style, { left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto" });
    const cover = document.createElement("div");
    Object.assign(cover.style, { position: "fixed", inset: "0", zIndex: "2147483647", cursor: "nwse-resize" });
    document.documentElement.appendChild(cover);
    cover.style.cursor = side === "left" ? "nesw-resize" : "nwse-resize";
    cover.addEventListener("mousemove", (ev) => {
      if (x === null) [x, y] = [ev.clientX, ev.clientY];
      const dx = ev.clientX - x;
      const height = Math.max(MIN_H, Math.min(r.height + ev.clientY - y, innerHeight - r.top - 4));
      if (side === "left") {
        // the right edge stays: the left edge follows the mouse
        const width = Math.max(MIN_W, Math.min(r.width - dx, r.right - 4));
        Object.assign(frame.style, { left: `${r.right - width}px`, width: `${width}px`, height: `${height}px` });
      } else {
        const width = Math.max(MIN_W, Math.min(r.width + dx, innerWidth - r.left - 4));
        Object.assign(frame.style, { width: `${width}px`, height: `${height}px` });
      }
      moveGrips();
    });
    cover.addEventListener("mouseup", () => (cover.remove(), saveRect()));
  }

  window.addEventListener("message", async (e) => {
    if (!frame || e.source !== frame.contentWindow || !e.data?.modelMakerShop) return;
    const { id, cmd } = e.data;
    if (cmd === "close") {
      stopPick(null);
      frame.remove();
      frame = null;
      removeGrips();
      return;
    }
    if (cmd === "dragStart") return startDrag(e.data.args);
    if (cmd === "dragMove") return dragMove(e.data.args);
    if (cmd === "dragEnd") return endDrag();
    if (cmd === "resizeStart") return startResize(e.data.args);
    if (cmd === "resetRect") return resetRect();
    const a = e.data.args || {};
    // a failure goes back to the panel (it shows it) instead of leaving it waiting
    let result;
    try {
      if (cmd === "snapshot" && typeof globalThis.__mgSnapshot !== "function")
        throw new Error(
          "The page reader isn't loaded: reload the extension (chrome://extensions) and this page, then capture again.",
        );
      result =
        cmd === "snapshot"
          ? await globalThis.__mgSnapshot(a)
          : cmd === "pick"
            ? await pick()
            : cmd === "pickEl"
              ? await pickEl()
              : cmd === "itemRule"
                ? itemRule(a)
                : cmd === "memberRule"
                  ? memberRule(a)
                  : cmd === "fieldRule"
                    ? fieldRule(a)
                    : cmd === "applyLayout"
                      ? applyLayout(a)
                      : null;
    } catch (err) {
      result = { __error: err?.message || String(err) };
    }
    frame?.contentWindow?.postMessage({ modelMakerShop: true, id, result }, new URL(chrome.runtime.getURL("")).origin);
  });

  /** Move the panel: a see-through cover over the page follows the mouse until it's released. */
  /**
   * Dragging the header: the press and the moves come from the panel's frame (it keeps the mouse while the button is
   * down) as points inside it; a cover over the page takes the moves that reach the page. Either way the panel's
   * corner follows the pointer at the spot you pressed – in the page's pixels, so zoom doesn't matter.
   */
  let drag = null;
  function startDrag({ cx = 0, cy = 0 } = {}) {
    const r = frame.getBoundingClientRect();
    Object.assign(frame.style, { left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto" });
    const cover = document.createElement("div");
    Object.assign(cover.style, { position: "fixed", inset: "0", zIndex: "2147483647", cursor: "move" });
    document.documentElement.appendChild(cover);
    const border = frame.clientLeft;
    drag = { cx, cy, cover };
    cover.addEventListener("mousemove", (ev) => dragTo(ev.clientX - border - cx, ev.clientY - border - cy));
    cover.addEventListener("mouseup", endDrag);
  }
  /** a move inside the panel's frame: the pointer is at (cx, cy) in it, so its corner moves by what that differs */
  function dragMove({ cx, cy }) {
    if (!drag) return;
    const r = frame.getBoundingClientRect();
    dragTo(r.left + cx - drag.cx, r.top + cy - drag.cy);
  }
  function dragTo(left, top) {
    Object.assign(frame.style, {
      left: `${Math.min(Math.max(0, left), innerWidth - 60)}px`,
      top: `${Math.min(Math.max(0, top), innerHeight - 40)}px`,
    });
    moveGrips();
  }
  function endDrag() {
    if (!drag) return;
    drag.cover.remove();
    drag = null;
    saveRect();
  }

  window.__mgShop = {
    show,
    // false once the extension was reloaded (this copy can't talk to it any more)
    ok: () => !!chrome.runtime?.id,
    dispose: () => {
      stopPick(null);
      frame?.remove();
      frame = null;
      removeGrips();
    },
  };
  show();
})();
