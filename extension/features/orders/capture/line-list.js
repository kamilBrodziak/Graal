// The products list (left column): one button per line with its status bar, name, what it saves as and price.
import { el, fmt, panel } from "./ui.js";
import { statusOf, STATUS, variantOf } from "./catalog.js";

/** @param {{ s: import("./session.js").Session, draw: () => void }} v */
export function listItem(v, l, i) {
  const { s } = v;
  const st = statusOf(l, s.lines);
  const x = l.alloc;
  const bits = [STATUS[st], l.known ? "saved before" : "", variantOf(l)].filter(Boolean).join(" · ");
  return el(
    "button",
    { type: "button", className: `litem ${st} ${i === s.sel ? "on" : ""}`, onclick: () => ((s.sel = i), v.draw()) },
    el("span", { className: "bar" }),
    el(
      "span",
      { className: "lt" },
      el("strong", { textContent: l.name }),
      el("span", { className: "muted", textContent: s.cat.targetText(l) }),
      el("span", { className: "st", textContent: bits }),
    ),
    el("span", { className: "amt", textContent: x ? fmt(x.price - x.discount) : "–" }),
  );
}

/** The footer's check: kept lines, shipping, and whether they add up to the total paid. */
export function totalsBox(t, currency) {
  const minus = t.lessSkipped ? " minus the skipped lines" : "";
  return [
    el(
      "div",
      { className: "sline" },
      el("span", { textContent: `${t.kept} of ${t.lines} lines` }),
      el("strong", { textContent: fmt(t.sumKept, currency) }),
    ),
    el(
      "div",
      { className: "sline muted" },
      el("span", { textContent: "+ shipping (saved with the order)" }),
      el("span", { textContent: fmt(t.ship, currency) }),
    ),
    t.expected == null
      ? el("div", {
          className: "muted",
          textContent: panel.app
            ? "Type the total paid (in the order card) to check the prices."
            : "No total paid found: pick it with ⌖ to check the prices.",
        })
      : t.ok
        ? el("div", { className: "ok", textContent: `✓ Matches the total paid${minus}: ${fmt(t.expected, currency)}` })
        : el("div", {
            className: "warn",
            textContent: `Products + shipping = ${fmt(t.counted, currency)}, but the total paid${minus} is ${fmt(t.expected, currency)} (${t.counted > t.expected ? "+" : ""}${fmt(t.counted - t.expected)}). Check the prices, the discount and the shipping's tax.`,
          }),
  ];
}
