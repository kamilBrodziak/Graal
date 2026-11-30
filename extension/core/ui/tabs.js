// Tabs for the long editor forms, plus "Find a setting": search every label, item and value on all tabs,
// then switch to the tab, scroll to the setting and highlight it briefly.
import { h } from "./dom.js";
import { suggestInput } from "./suggest.js";
import { searchByName as search } from "../search.js";

const cardTitle = (card) =>
  (card?.dataset.title || card?.querySelector(":scope > .head h2, :scope > h2")?.textContent || "").trim();

/** Scroll to an element and play the 1 s highlight. */
export function flash(el) {
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("flash");
  void el.offsetWidth; // restart the animation when the same element is found twice in a row
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1300);
}

/** Elements of a validation / translation key (data-key="…") under root. */
export const keyEls = (root, key) => [...root.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)];

/** Switch to the tab holding the key's field, scroll to it, highlight and focus it. False when it's not on this page. */
export function revealKey(root, tabs, key) {
  const el = keyEls(root, key)[0];
  if (!el) return false;
  const panel = el.closest(".fpanel");
  if (panel && tabs) tabs.show(panel.dataset.tab);
  requestAnimationFrame(() => {
    flash(el);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.focus({ preventScroll: true });
    else el.querySelector("input, textarea")?.focus({ preventScroll: true });
  });
  return true;
}

/**
 * groups: [{ id, label, cards: Node[], jump?: true (links to each card at the top of the tab) }]
 * Returns { bar, body, show(id) }. All panels are rendered (only hidden), so search sees every tab.
 */
export function tabbed(groups, active, onShow = () => {}) {
  const bar = h("div.ftabs", { role: "tablist" });
  const body = h("div");
  const buttons = new Map();
  const panels = new Map();
  for (const g of groups) {
    const cards = g.cards.filter(Boolean);
    const jump = g.jump
      ? h(
          "div.jump",
          cards
            .filter((c) => cardTitle(c))
            .map((c) => h("button.link.small", { onclick: () => flash(c) }, cardTitle(c))),
        )
      : null;
    const panel = h("div.fpanel", { role: "tabpanel", dataset: { tab: g.id, label: g.label } }, jump, cards);
    const btn = h("button", { role: "tab", onclick: () => show(g.id, true) }, g.label);
    buttons.set(g.id, btn);
    panels.set(g.id, panel);
    bar.append(btn);
    body.append(panel);
  }
  function show(id, byUser = false) {
    if (!panels.has(id)) id = groups[0].id;
    for (const [k, p] of panels) {
      p.hidden = k !== id;
      buttons.get(k).classList.toggle("on", k === id);
      buttons.get(k).setAttribute("aria-selected", String(k === id));
    }
    onShow(id);
    if (byUser) {
      // back to the top of the form when switching while scrolled down
      const top = body.getBoundingClientRect().top + scrollY - 140;
      if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }
  }
  show(active);
  return { bar, body, show };
}

/** Everything searchable under root: card titles, field labels, switches, list items, typed values. */
function index(root) {
  const out = [];
  const seen = new Set();
  const add = (text, target) => {
    let t = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!t || !target) return;
    const panel = target.closest(".fpanel");
    if (!panel) return;
    if (t.length > 90) t = t.slice(0, 88) + "…";
    const key = `${t}\u0000${panel.dataset.tab}`;
    if (seen.has(key)) return;
    seen.add(key);
    const card = target.closest(".card");
    const where = [panel.dataset.label, card && card !== target ? cardTitle(card) : ""].filter(Boolean).join(" › ");
    out.push({ name: t, target, tab: panel.dataset.tab, where, status: {} });
  };
  root.querySelectorAll(".card").forEach((c) => add(cardTitle(c), c));
  root
    .querySelectorAll(".field > span:first-child")
    .forEach((s) => add((s.querySelector(".grow") || s).textContent, s.closest(".field")));
  root
    .querySelectorAll("label.switch, label.check")
    .forEach((l) => add(l.textContent, l.closest(".item, .titem, .field, .head, .row") || l));
  root.querySelectorAll(".item .txt").forEach((t) => add(t.textContent, t.closest(".item")));
  root.querySelectorAll("th").forEach((t) => add(t.textContent, t.closest("table")));
  root
    .querySelectorAll('input:not([type="checkbox"]):not([type="file"]):not([type="password"]), textarea')
    .forEach((i) => {
      if (i.closest(".suggest-wrap")) return;
      add(i.value, i.closest(".item, .titem, .feature, tr, .field, .card") || i);
    });
  return out;
}

let shortcutInstalled = false;

/**
 * "Find a setting…" box for the form under root. tabs() returns the current tabbed() (forms re-render).
 * Ctrl+K (⌘K) focuses it.
 */
export function settingSearch(root, tabs) {
  const s = suggestInput({
    placeholder: "Find a setting…  (Ctrl+K)",
    find: (q) => (q.trim() ? search(index(root), q, { limit: 12 }) : []),
    meta: (it) => h("span.badge", it.where),
    onPick: (it) => {
      tabs().show(it.tab);
      s.input.value = "";
      s.input.blur();
      requestAnimationFrame(() => flash(it.target));
    },
  });
  s.el.classList.add("find");
  if (!shortcutInstalled) {
    shortcutInstalled = true;
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        const box = document.querySelector(".find input");
        if (!box) return;
        e.preventDefault();
        box.focus();
        box.select();
      }
    });
  }
  return s.el;
}
