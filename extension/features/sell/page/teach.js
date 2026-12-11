// Teaching a sale portal: injected into the portal's tab (Settings › Portals › Teach…: background.js, again at every
// page load of that tab) after core/page/panel-frame.js and core/page/picker.js. Shows the teaching panel
// (../teach/teach.html) and answers its commands: the field or button you click (the click never reaches the page,
// so picking a button doesn't press it), trying a field with a sample value (typing it, or handing the photo field a
// made-up picture, choosing a list's option or a category's path by its text), and showing where a taught field is.
// With page/fill-mode.js before it, it opens the fill panel instead (../fill/fill.html: an offer put up on the
// portal), which fills the same way – your photos instead of the made-up picture – and presses a screen's "next".
// Its only click is press(), which refuses a button that looks like the form's final one (teaching.js FINAL_WORDS):
// a try never publishes.
(() => {
  if (window.__mgTeach) {
    try {
      window.__mgTeach.dispose?.();
    } catch {}
  }
  let panel = null;
  const ours = (el) => !!panel?.ours(el) || !!el?.closest?.("[data-mg-ui]");
  const P = globalThis.__mgPicker(ours);
  const { visible, pickTarget, pathOf, plainId, query, textOf } = P;

  const TEXT_CONTROL =
    'input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"]';
  const CHOICE_CONTROL = 'select, [role="combobox"], [role="listbox"], [aria-haspopup], button, [role="button"]';
  const CHECK_CONTROL = 'input[type="checkbox"], [role="switch"], [role="checkbox"]';
  const BUTTON = 'button, [role="button"], input[type="submit"], input[type="button"], a';

  /* ---------- a selector that finds the element again (its id, name, test id, label… else its path) ---------- */
  const cssStr = (v) => `"${String(v).replace(/["\\]/g, "\\$&")}"`;
  const unique = (sel, el) => {
    const found = query(document.body, sel, true);
    return found.length === 1 && found[0] === el;
  };
  function selectorFor(el) {
    const tag = el.tagName.toLowerCase();
    const tries = [];
    if (plainId(el.id)) tries.push(`#${CSS.escape(el.id)}`);
    // data-cy before data-testid: OLX's test id changes with the state ("…_used" -> "…_used_active")
    for (const a of ["name", "data-cy", "data-test", "data-qa", "data-testid", "aria-label", "placeholder"]) {
      const v = el.getAttribute(a);
      if (v && v.length < 80 && !/\d{4,}/.test(v)) tries.push(`${tag}[${a}=${cssStr(v)}]`);
    }
    for (const sel of tries) if (unique(sel, el)) return sel;
    // several alike (OLX's 8 photo slots, one data-testid): the first of them is what a fill takes too, and outlasts
    // a path through the page's layout
    for (const sel of tries) if (query(document, sel) === el) return sel;
    return pathOf(el, document.body);
  }

  /* ---------- what a field is called on the page ---------- */
  const clean = (t) =>
    String(t || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
  function labelOf(c) {
    // its <label>, without the text of the controls inside it (a list's options)
    const lab = c.labels?.[0];
    if (lab) {
      const copy = lab.cloneNode(true);
      copy.querySelectorAll("select, textarea, input, option, button").forEach((e) => e.remove());
      const own = clean(copy.textContent);
      if (own) return own;
    }
    const by = c.getAttribute("aria-labelledby");
    if (by) {
      const t = by
        .split(/\s+/)
        .map((id) => textOf(document.getElementById(id)) || "")
        .join(" ");
      if (t.trim()) return clean(t);
    }
    const attr = c.getAttribute("aria-label") || c.getAttribute("placeholder");
    if (attr) return clean(attr);
    // the nearest words before it (a heading or a label beside it)
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    w.currentNode = c;
    for (let n = w.previousNode(), k = 0; n && k < 30; n = w.previousNode(), k++) {
      const t = (n.nodeValue || "").trim();
      if (t && !c.contains(n) && !ours(n.parentElement) && /\p{L}{3}/u.test(t)) return clean(t);
    }
    return "";
  }

  /* ---------- the field you clicked: the control in it, on it or around it ---------- */
  const shown = (list) => list.filter((e) => !ours(e) && visible(e));
  /** The one control of `sel` at el, inside it, or in the nearest block around it that holds only one. */
  function controlNear(el, sel) {
    const at = el.closest(sel);
    if (at && !ours(at)) return at;
    const lab = el.closest("label");
    if (lab?.control && lab.control.matches(sel)) return lab.control;
    const inside = shown(query(el, sel, true));
    if (inside.length === 1) return inside[0];
    let a = el.parentElement;
    for (let k = 0; a && a !== document.body && k < 5; a = a.parentElement, k++) {
      const found = shown(query(a, sel, true));
      if (found.length === 1) return found[0];
      if (found.length > 1) return null;
    }
    return null;
  }
  /** The photo field: a file input at, in or around what you clicked (often hidden behind the "add photos" area). */
  function fileNear(el) {
    if (el.matches?.('input[type="file"]')) return el;
    const lab = el.closest("label");
    if (lab?.control?.type === "file") return lab.control;
    let a = el;
    for (let k = 0; a && k < 7; a = a.parentElement, k++) {
      const found = query(a, 'input[type="file"]', true).filter((e) => !ours(e));
      if (found.length === 1) return found[0];
      if (found.length > 1) return found.find((f) => /image/.test(f.accept || "")) || found[0];
    }
    return null;
  }
  const controlType = (c) =>
    c.tagName === "INPUT"
      ? "input"
      : c.tagName === "TEXTAREA"
        ? "textarea"
        : c.tagName === "SELECT"
          ? "select"
          : c.isContentEditable || c.getAttribute("role") === "textbox"
            ? "editable"
            : "choice";

  /** A row of buttons the clicked one is in (OLX: Używane / Nowe): the nearest block around it with 2–12 of them. */
  const BUTTONS = 'button, [role="button"], [role="radio"], [role="tab"]';
  function buttonGroup(b) {
    let g = b.parentElement;
    for (let k = 0; g && g !== document.body && k < 3; g = g.parentElement, k++) {
      const found = shown(query(g, BUTTONS, true));
      if (found.length >= 2 && found.length <= 12) return { box: g, buttons: found };
      if (found.length > 12) return null;
    }
    return null;
  }
  /**
   * The limits shown next to a text field when it has no maxlength: a counter ("23/150") and its least ("Wpisz
   * przynajmniej 16 znaków"; `minWords`: those words, teaching.js MIN_WORDS). -> { max?, min? }
   */
  function limitsNear(c, minWords) {
    const out = {};
    if (c.maxLength > 0) out.max = c.maxLength;
    let a = c.parentElement;
    for (let k = 0; a && a !== document.body && k < 4; a = a.parentElement, k++) {
      const t = a.innerText || "";
      if (t.length > 400) break;
      const count = t.match(/\b(\d+)\s*\/\s*(\d{2,5})\b/);
      if (!out.max && count) out.max = Number(count[2]);
      let least = null;
      try {
        least = minWords ? t.match(new RegExp(`(?:${minWords})\\s*(\\d+)`, "iu")) : null;
      } catch {}
      if (!out.min && least) out.min = Number(least[1]);
      if (out.max && out.min) break;
    }
    return out;
  }
  /** The options of a list you opened on the page (the site's own: they exist only while it's open). */
  function readOptions() {
    const open = shown(query(document.body, '[role="listbox"]', true));
    const items = open.length
      ? open.flatMap((l) => query(l, '[role="option"], li', true))
      : query(document.body, '[role="option"]', true);
    const texts = shown(items)
      .map((e) => clean(e.innerText || e.textContent))
      .filter(Boolean);
    return { options: [...new Set(texts)].slice(0, 200) };
  }

  /**
   * A field picked for `kind` (text | file | choice | check). -> rule { sel, control, label, sample, … } or { error }
   * (null: Esc). The panel words the errors (`error` is a reason id).
   */
  async function pickField({ kind, minWords = "" }) {
    const el = await pickTarget();
    if (!el) return null;
    if (kind === "file") {
      const f = fileNear(el);
      // no file field yet: some sites make one only when their photo area is used – a fill drops the photos there
      if (!f) return { sel: "", control: "file", drop: selectorFor(el), label: labelOf(el), sample: "" };
      return {
        sel: selectorFor(f),
        control: "file",
        drop: f === el ? "" : selectorFor(el),
        multiple: !!f.multiple,
        accept: f.accept || "",
        label: labelOf(f) || labelOf(el),
        sample: "",
      };
    }
    if (kind === "check") {
      const c = controlNear(el, CHECK_CONTROL);
      if (!c) return { error: "noCheck" };
      return { sel: selectorFor(c), control: "check", label: labelOf(c), sample: "" };
    }
    // radio buttons: the group (each option's own text)
    const radio =
      el.closest("label")?.control?.type === "radio" ? el.closest("label").control : el.closest('input[type="radio"]');
    if (kind === "choice" && radio) {
      const group = query(document.body, `input[type="radio"][name=${cssStr(radio.name)}]`, true);
      const box = P.lca(group);
      return {
        sel: selectorFor(box),
        control: "choice",
        options: group.map((r) => clean(r.labels?.[0] ? textOf(r.labels[0]) : r.value)).filter(Boolean),
        label: labelOf(box),
        sample: "",
      };
    }
    // a row of buttons (one of them clicked): the row, its buttons' texts the options
    const btn = kind === "choice" ? el.closest(BUTTONS) : null;
    const group = btn && !ours(btn) ? buttonGroup(btn) : null;
    if (group) {
      // a row without a name of its own (OLX's: a bare div) is found through its first button: `up` levels above it
      let sel = selectorFor(group.box);
      let up = 0;
      const first = selectorFor(group.buttons[0]);
      if (!/[#[]/.test(sel) && /\[/.test(first)) {
        for (let a = group.buttons[0]; a && a !== group.box; a = a.parentElement) up++;
        sel = first;
      }
      return {
        sel,
        ...(up ? { up } : {}),
        control: "choice",
        options: group.buttons.map((b) => clean(b.innerText || b.textContent)).filter(Boolean),
        label: labelOf(group.box),
        sample: "",
      };
    }
    const c = controlNear(el, TEXT_CONTROL) || (kind === "choice" ? controlNear(el, CHOICE_CONTROL) : null);
    if (!c) return { error: kind === "choice" ? "noChoice" : "noField" };
    let control = controlType(c);
    if (kind === "text" && control === "choice") return { error: "noField" };
    // a field picked as a choice that's typed into: the site's own list (OLX's dropdowns open from a text field)
    if (kind === "choice" && (control === "input" || control === "editable")) control = "choice";
    return {
      sel: selectorFor(c),
      control,
      label: labelOf(c),
      sample: clean(c.value ?? textOf(c)),
      // the page's own limits (maxlength, or a counter "23/150" beside it): the portal's limit in Settings when you
      // haven't set one
      ...(kind === "text" ? limitsNear(c, minWords) : {}),
      ...(control === "select"
        ? {
            options: [...c.options]
              .map((o) => clean(o.text))
              .filter(Boolean)
              .slice(0, 80),
          }
        : {}),
    };
  }

  /** A button picked (the form's "next" one, or its final one). final: the final buttons' words (teaching.js). */
  async function pickButton({ final = "" }) {
    const el = await pickTarget();
    if (!el) return null;
    const b = el.closest(BUTTON);
    if (!b || ours(b)) return { error: "noButton" };
    const text = clean(b.value || b.innerText || b.textContent || b.getAttribute("aria-label"));
    let looksFinal = false;
    try {
      looksFinal = !!final && new RegExp(final, "i").test(text);
    } catch {}
    return { sel: selectorFor(b), text, looksFinal };
  }

  /* ---------- trying a taught field: a sample value typed in, a made-up picture for the photos ---------- */
  const find = (sel) => (sel ? query(document.body, sel) : null);
  function setValue(c, value) {
    const proto = c.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    // the native setter: frameworks that watch the value (React) see the change
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(c, value);
    c.dispatchEvent(new Event("input", { bubbles: true }));
    c.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function typeRich(c, value, html = false) {
    c.focus();
    document.execCommand("selectAll", false);
    if (!document.execCommand(html ? "insertHTML" : "insertText", false, value)) {
      c.textContent = value;
      c.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
    }
  }
  /** A made-up picture (MyGrail's colours, "MyGrail test"): what a fill would hand over, without your files. */
  async function testPicture() {
    const cv = document.createElement("canvas");
    cv.width = 800;
    cv.height = 600;
    const g = cv.getContext("2d");
    g.fillStyle = "#1f6f5c";
    g.fillRect(0, 0, 800, 600);
    g.fillStyle = "#fff";
    g.font = "bold 64px sans-serif";
    g.fillText("MyGrail test", 190, 320);
    const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.9));
    return new File([blob], "mygrail-test.jpg", { type: "image/jpeg" });
  }
  /* ---------- choosing: a list's option, a row's button, a category's path – by their text ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let finalWords = null;
  /** The page's own click, refused on a button that looks like the form's final one: a try never publishes. */
  function press(el) {
    const b = el.closest(BUTTON) || el;
    const text = clean(b.value || b.innerText || b.textContent || b.getAttribute("aria-label"));
    if (!finalWords || finalWords.test(text)) throw new Error(`MyGrail doesn't press "${text}"`);
    el.click();
  }
  const CLICKABLE =
    'button, a, [role="button"], [role="option"], [role="menuitem"], [role="radio"], [role="tab"], li, label';
  /** What opened after a click: a dialog or a list (OLX's category window, its dropdowns). */
  const opened = () =>
    shown(query(document.body, '[role="dialog"], [aria-modal="true"], [role="listbox"], [role="menu"]', true));
  /** The innermost element showing just `text` (outside `not`), its clickable part; the open windows / lists first. */
  function byText(text, not) {
    const want = clean(text).toLowerCase();
    for (const root of [...opened(), document.body]) {
      // the text first (cheap), what's on screen after
      const hits = shown(
        query(root, "*", true).filter((e) => !not?.contains(e) && clean(e.textContent).toLowerCase() === want),
      );
      const inner = hits.filter((e) => !hits.some((o) => o !== e && e.contains(o)));
      if (inner.length) return inner[0].closest(CLICKABLE) || inner[0];
    }
    return null;
  }
  async function waitText(text, not) {
    for (let i = 0; i < 12; i++) {
      const el = byText(text, not);
      if (el) return el;
      await wait(250);
    }
    return null;
  }
  /** Opens the site's own list or window of a field: its arrow button, else the field itself. */
  async function openList(c) {
    const before = opened().length;
    // the field's box: a picked input's arrow button is beside it (OLX), not inside
    let box = c;
    for (let a = c.parentElement, k = 0; a && a !== document.body && k < 3; a = a.parentElement, k++) {
      if (query(a, TEXT_CONTROL, true).length > 1) break;
      box = a;
      if (query(a, '[aria-expanded], [aria-haspopup="listbox"]', true).length) break;
    }
    const tries = [
      ...shown(query(box, '[aria-expanded="false"], [aria-haspopup]', true)),
      ...(c.matches(BUTTONS) ? [c] : []),
      ...shown(query(c, BUTTONS, true)),
      c,
    ];
    for (const t of tries) {
      press(t);
      await wait(500);
      if (opened().length > before) return true;
    }
    return false;
  }
  /** Chooses `value` in a field: a row's button, or its list / window opened and each step of a path ("Sport i
   * Hobby › Gry planszowe") clicked in turn. -> { ok, how } | { error, text } */
  async function choose(c, value) {
    const steps = String(value)
      .split(/\s*[›>»]\s*/)
      .filter(Boolean);
    if (!steps.length) return { error: "noValue" };
    const inRow = shown(query(c, BUTTONS, true)).find(
      (b) => clean(b.innerText || b.textContent).toLowerCase() === steps[0].toLowerCase(),
    );
    if (inRow && steps.length === 1) {
      press(inRow);
      return { ok: true, how: "chosen" };
    }
    await openList(c);
    for (const step of steps) {
      // not the field's own text (OLX's category shows the chosen one: clicking it would open the window again)
      const el = await waitText(step, c);
      if (!el) return { error: "noOption", text: step };
      press(el);
      await wait(600);
    }
    return { ok: true, how: "chosen" };
  }

  const finalFrom = (final) => {
    try {
      finalWords = final ? new RegExp(final, "i") : null;
    } catch {
      finalWords = null;
    }
  };
  const handTo = (input, list) => {
    const dt = new DataTransfer();
    for (const f of list) dt.items.add(f);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  /** files: a fill's photos (else a try's made-up picture); html: the description as HTML into a rich editor. */
  async function tryField({ rule, value, final = "", files = null, html = false }) {
    finalFrom(final);
    if (rule.control === "file") {
      const list = files?.length ? files : [await testPicture()];
      const dt = new DataTransfer();
      for (const f of list) dt.items.add(f);
      const input = find(rule.sel);
      if (input) {
        // a field taking one file at a time gets them one by one, in order, each after the last one is in
        if (input.multiple || list.length === 1) handTo(input, list);
        else
          for (const f of list) {
            handTo(input, [f]);
            await wait(1500);
          }
        return { ok: true, how: "file" };
      }
      const zone = find(rule.drop);
      if (!zone) return { error: "notFound" };
      for (const type of ["dragenter", "dragover", "drop"])
        zone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      return { ok: true, how: "drop" };
    }
    let c = find(rule.sel);
    for (let k = 0; c && k < (rule.up || 0); k++) c = c.parentElement;
    if (!c) return { error: "notFound" };
    flash(c);
    if (rule.control === "input" || rule.control === "textarea") setValue(c, value);
    else if (rule.control === "editable") typeRich(c, value, html);
    else if (rule.control === "select") {
      const o = [...c.options].find((x) => clean(x.text).toLowerCase() === String(value).toLowerCase());
      if (!o) return { error: "noOption", text: value };
      c.value = o.value;
      c.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (rule.control === "check") {
      // clicked: a site's own switch (React) doesn't see a value set from outside
      const on = c.checked ?? c.getAttribute("aria-checked") === "true";
      if (!on) press(c);
      return { ok: true, how: "checked" };
    } else return choose(c, value);
    return { ok: true, how: "typed" };
  }

  /** A taught button pressed (a screen's "next", "start over"): refused when it looks like the form's final one. */
  function pressButton({ sel, final = "" }) {
    finalFrom(final);
    const el = find(sel);
    if (!el) return { error: "notFound" };
    press(el);
    return { ok: true };
  }

  /* ---------- where a taught field is ---------- */
  const mark = document.createElement("div");
  mark.dataset.mgUi = "1";
  Object.assign(mark.style, {
    position: "fixed",
    pointerEvents: "none",
    border: "3px solid #e0a13a",
    borderRadius: "6px",
    zIndex: "2147483645",
    display: "none",
    transition: "opacity .4s",
  });
  let unmark = 0;
  function flash(el) {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const r = el.getBoundingClientRect();
    document.documentElement.appendChild(mark);
    Object.assign(mark.style, {
      display: "block",
      opacity: "1",
      left: `${r.left - 4}px`,
      top: `${r.top - 4}px`,
      width: `${r.width + 8}px`,
      height: `${r.height + 8}px`,
    });
    clearTimeout(unmark);
    unmark = setTimeout(() => (mark.style.opacity = "0"), 1600);
  }
  function showField({ sel, drop }) {
    const el = find(sel) || find(drop);
    if (!el) return { found: false };
    flash(el);
    return { found: true };
  }
  /** Which taught selectors find something on the page now ({ key: sel } -> { key: true | false }). */
  const check = ({ sels }) =>
    Object.fromEntries(
      Object.entries(sels || {}).map(([k, s]) => {
        const el = find(s);
        return [k, !!el && visible(el)];
      }),
    );

  /* ---------- panel ---------- */
  const COMMANDS = {
    pickField,
    pickButton,
    tryField,
    pressButton,
    showField,
    check,
    readOptions,
    where: () => ({ url: location.href, title: document.title }),
  };
  const filling = globalThis.__mgSellPanel === "fill";
  // the panels' pages (web_accessible_resources)
  const TEACH_PAGE = "features/sell/teach/teach.html";
  const FILL_PAGE = "features/sell/fill/fill.html";
  panel = globalThis.__mgPanelFrame({
    src: `${filling ? FILL_PAGE : TEACH_PAGE}?href=${encodeURIComponent(location.href)}`,
    mark: "mgTeach",
    name: "teach",
    rectKey: "teachPanelRect",
    onCommand: (cmd, a) => (COMMANDS[cmd] ? COMMANDS[cmd](a) : null),
    onClose: () => {
      P.stop();
      chrome.runtime.sendMessage({ type: filling ? "fillClosed" : "teachClosed" }).catch(() => {});
    },
  });
  window.__mgTeach = {
    dispose: () => {
      P.stop();
      panel?.close();
    },
  };
})();
