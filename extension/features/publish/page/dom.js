// Publish page script · DOM helpers: finding visible controls and texts, setting values the way a user would, flashing what was filled.
// Loaded before main.js (see its header); shares globalThis.__mgPublish.
(() => {
  const MG = (globalThis.__mgPublish ||= {});

  /* ---------- DOM helpers ---------- */

  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Text that describes a form control: its label, placeholder, aria, name and nearby text. */
  function describe(el) {
    const bits = [
      el.getAttribute("aria-label"),
      el.getAttribute("placeholder"),
      el.name,
      el.id,
      el.getAttribute("data-testid"),
    ];
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) bits.push(l.textContent);
    }
    const lab = el.closest("label");
    if (lab) bits.push(lab.textContent);
    const lb = el.getAttribute("aria-labelledby");
    if (lb) for (const id of lb.split(/\s+/)) bits.push(document.getElementById(id)?.textContent);
    // nearby text: walk up a few levels and take short texts
    let p = el.parentElement;
    for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      const t = (p.firstElementChild && p.firstElementChild !== el ? p.firstElementChild.textContent : "") || "";
      if (t && t.length < 80) bits.push(t);
    }
    return bits.filter(Boolean).join(" | ").toLowerCase();
  }

  function findControl(selector, words, avoid = []) {
    let best = null;
    let score = 0;
    for (const el of document.querySelectorAll(selector)) {
      if (!visible(el) || el.closest("iframe")) continue;
      const d = describe(el);
      if (avoid.some((w) => d.includes(w))) continue;
      let s = 0;
      words.forEach((w, i) => d.includes(w) && (s += words.length - i));
      if (s > score) (best = el), (score = s);
    }
    return best;
  }

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function flash(el) {
    if (!el?.style) return;
    const o = el.style.outline;
    el.style.outline = "3px solid #f59e0b";
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => (el.style.outline = o), 1600);
  }

  const CLICKABLE =
    'label, button, [role="radio"], [role="option"], [role="menuitem"], [role="checkbox"], [role="tab"], [role="treeitem"], li, a, span, div, p';
  // question texts can also sit in headings / legends / bold text
  const LABELISH = `${CLICKABLE}, h1, h2, h3, h4, h5, h6, legend, strong, b, dt, th, small`;
  const CONTROL =
    'select, [role="combobox"], [aria-haspopup], input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"]), button';
  const norm = (t) => (t || "").replace(/\s+/g, " ").trim();
  /**
   * The site's final buttons (its whole label): MyGrail never presses them (choose.js press refuses), it only
   * watches your click on them to record the publish (main.js).
   */
  const FINAL_BUTTON =
    /^(publish|publish model|publish now|save|save changes|save and publish|update|update model|submit|confirm|wyślij|opublikuj|zapisz)$/i;
  /** The button `el` is in (or is), when it's one of the site's final buttons; else null. */
  const finalButton = (el) => {
    const b = el?.closest?.('button, input[type="submit"], [role="button"]');
    if (!b) return null;
    const text = (b.value || b.textContent || "").replace(/\s+/g, " ").trim();
    return FINAL_BUTTON.test(text) ? b : null;
  };

  const insidePanel = (el) => {
    const frame = MG.panelFrame?.();
    return !!frame && (el === frame || frame.contains(el));
  };

  Object.assign(MG, {
    visible,
    sleep,
    describe,
    findControl,
    setNativeValue,
    flash,
    CLICKABLE,
    LABELISH,
    CONTROL,
    norm,
    insidePanel,
    FINAL_BUTTON,
    finalButton,
  });
})();
