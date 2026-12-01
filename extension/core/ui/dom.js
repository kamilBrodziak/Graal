// Small DOM helpers: h("div.card#id", {props}, children...)

export function h(sel, props, ...kids) {
  if (props == null || typeof props !== "object" || props instanceof Node || Array.isArray(props)) {
    if (props != null) kids.unshift(props);
    props = {};
  }
  const [, tag = "div", rest = ""] = sel.match(/^([a-z0-9-]*)(.*)$/i);
  const el = document.createElement(tag || "div");
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === "." ? el.classList.add(m[2]) : (el.id = m[2]);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.classList.add(...String(v).split(/\s+/).filter(Boolean));
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k in el && k !== "list" && k !== "form") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k instanceof Node ? k : String(k));
  }
}

export function clear(el, ...kids) {
  el.replaceChildren();
  append(el, kids);
  return el;
}

let toastTimer;
export function toast(msg, kind = "info") {
  let t = document.getElementById("toast");
  if (!t) document.body.append((t = h("div#toast")));
  t.className = `show ${kind}`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ""), kind === "error" ? 6000 : 2600);
}

/** fn at most once per `ms` (calls in between restart the wait); `.cancel()` drops a waiting call. */
export function debounce(fn, ms) {
  let t;
  const run = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  run.cancel = () => clearTimeout(t);
  return run;
}

/** Text input bound to obj[key]. */
export function bound(obj, key, onChange, props = {}) {
  const tag = props.multiline ? "textarea" : "input";
  const el = h(tag, { ...props, multiline: undefined, value: obj[key] ?? "" });
  el.addEventListener("input", () => {
    obj[key] = el.value;
    onChange?.(el.value);
  });
  if (props.multiline) autoGrow(el);
  return el;
}

export function autoGrow(ta) {
  const fit = () => {
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight + 2, 600)}px`;
  };
  ta.addEventListener("input", fit);
  requestAnimationFrame(fit);
  return ta;
}

export function checkbox(checked, onChange, label, props = {}) {
  const box = h("input", { type: "checkbox", checked: !!checked, onchange: (e) => onChange(e.target.checked) });
  return label != null ? h("label.check", props, box, h("span", label)) : box;
}

/** On/off switch (a pill with a sliding knob). Use for settings; checkbox() for picking items from a list. */
export function toggle(checked, onChange, label, props = {}) {
  const box = h("input", {
    type: "checkbox",
    role: "switch",
    checked: !!checked,
    disabled: !!props.disabled,
    onchange: (e) => onChange(e.target.checked),
  });
  return h(
    "label.switch",
    { ...props, disabled: undefined },
    box,
    h("span.track"),
    label != null ? h("span", label) : null,
  );
}

/**
 * Language switch (EN | PL …): which language the page's text inputs edit. langs = [{id, short, label}].
 * Returns the element; el.set(id) changes the highlighted one without calling onChange.
 */
export function langSwitch(langs, value, onChange, props = {}) {
  const el = h("div.seg", { role: "group", title: "Language of the texts you edit here", ...props });
  const set = (id) => el.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.lang === id));
  for (const l of langs)
    el.append(
      h(
        "button",
        { type: "button", title: l.label, dataset: { lang: l.id }, onclick: () => (set(l.id), onChange(l.id)) },
        l.short || l.id,
      ),
    );
  set(value);
  el.set = set;
  el.hidden = langs.length < 2; // English only: nothing to switch
  return el;
}

export function select(options, value, onChange, props = {}) {
  const s = h(
    "select",
    { ...props, onchange: (e) => onChange(e.target.value) },
    options
      .map((o) => (typeof o === "string" ? { value: o, label: o } : o))
      .map((o) => h("option", { value: o.value, selected: o.value === value, disabled: !!o.disabled }, o.label)),
  );
  return s;
}

export function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/**
 * A dialog over the page. buttons: [{ label, value, primary?, danger? }]. Resolves with the clicked button's value
 * (null when closed with Esc / ×). Returns { done: Promise, el, close(value) } so callers can update `body`.
 */
export function modal({ title, body, buttons = [{ label: "Close", value: null, primary: true }] }) {
  let resolve;
  const done = new Promise((r) => (resolve = r));
  const close = (v) => {
    back.remove();
    document.removeEventListener("keydown", onKey);
    resolve(v);
  };
  const onKey = (e) => e.key === "Escape" && close(null);
  const foot = h("div.modal-foot");
  const setButtons = (bs) =>
    clear(
      foot,
      bs.map((b) =>
        h(
          b.primary ? "button.primary" : "button",
          { class: b.danger ? "danger" : "", onclick: () => (b.onclick ? b.onclick() : close(b.value)) },
          b.label,
        ),
      ),
    );
  setButtons(buttons);
  const box = h(
    "div.modal",
    { role: "dialog", "aria-modal": "true" },
    h("div.modal-head", h("h2.grow", title), h("button.icon", { title: "Close", onclick: () => close(null) }, "×")),
    h("div.modal-body", body),
    foot,
  );
  const back = h("div.modal-back", box);
  document.body.append(back);
  document.addEventListener("keydown", onKey);
  return { done, el: box, close, setButtons };
}

/**
 * Asks before something that can't be undone (removing an entry…): the app's own dialog, not the browser's
 * confirm(). The confirm button has the focus (Enter), Esc / × / Cancel say no. -> true when confirmed
 */
export async function confirmModal(
  text,
  { title = "Are you sure?", ok = "Remove", cancel = "Cancel", danger = true } = {},
) {
  const m = modal({
    title,
    body: h("p", text),
    buttons: [
      { label: cancel, value: false },
      { label: ok, value: true, primary: true, danger },
    ],
  });
  m.el.querySelector(".modal-foot button:last-child")?.focus();
  return (await m.done) === true;
}
