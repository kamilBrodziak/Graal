// Picking an element on a site's page by clicking it (a box follows the mouse; Esc stops), and the selectors that
// find it again. The click is swallowed: the page never gets it, so picking a button doesn't press it. A classic
// script (no imports), injected before the page script that uses it: globalThis.__mgPicker(ours), where ours(el)
// says el is the panel (never picked). Used by the order capture panel (features/orders/page/shop.js) and the sale
// portal teaching panel (features/sell/page/teach.js).
(() => {
  globalThis.__mgPicker = function picker(ours = () => false) {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };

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
    // the press before the click is swallowed too: some forms act on mousedown / pointerdown
    const swallow = (e) => {
      if (ours(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const EVENTS = ["mousedown", "pointerdown", "mouseup", "pointerup"];
    function stop(value) {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      EVENTS.forEach((n) => document.removeEventListener(n, swallow, true));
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
      stop(e.target);
    }
    const onKey = (e) => e.key === "Escape" && stop(null);
    /** The element you click (Esc: null). */
    function pickTarget() {
      return new Promise((resolve) => {
        if (picking) stop(null);
        picking = resolve;
        document.documentElement.appendChild(box);
        document.addEventListener("mousemove", onMove, true);
        document.addEventListener("click", onClick, true);
        document.addEventListener("keydown", onKey, true);
        EVENTS.forEach((n) => document.addEventListener(n, swallow, true));
      });
    }
    /** The text of the element you click (Esc: null). */
    const pick = async () => {
      const el = await pickTarget();
      return el ? (el.innerText || el.textContent || "").trim().slice(0, 300) : null;
    };

    // picked elements by token, while the page is open (a panel keeps the tokens until it saves)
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
    const plainId = (id) => !!id && /^[A-Za-z][\w-]*$/.test(id) && !/\d{3,}/.test(id);
    function sig(e) {
      if (plainId(e.id)) return `#${CSS.escape(e.id)}`;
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
    const query = (root, sel, all = false) => {
      try {
        return all ? [...root.querySelectorAll(sel)] : root.querySelector(sel);
      } catch {
        return all ? [] : null;
      }
    };

    return {
      visible,
      pick,
      pickTarget,
      pickEl,
      elOf,
      stop: () => stop(null),
      plainId,
      sig,
      pathOf,
      general,
      lca,
      textOf,
      bare,
      query,
    };
  };
})();
