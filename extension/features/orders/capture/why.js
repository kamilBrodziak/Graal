// "Why?": how the reader read this page – each decision with the rule and phrase behind it (../reader/trace.js),
// grouped by stage. A wrong reading usually points at a phrase to add to (or remove from) the rules
// (../rules/README.md, or your own rules/orders.json in the config folder).
import { el } from "./ui.js";

const STAGES = {
  rules: "Rules",
  rows: "Rows skipped",
  item: "Products",
  summary: "Summary",
  fixup: "Corrections",
  date: "Date",
};

/** @param {{ steps: { stage: string, what: string, rule?: string, phrase?: string, text?: string }[] }} trace */
export function whyBox(trace, { onClose }) {
  const groups = new Map();
  for (const s of trace?.steps || []) {
    if (!groups.has(s.stage)) groups.set(s.stage, []);
    groups.get(s.stage).push(s);
  }
  return el(
    "div",
    { className: "why" },
    el(
      "div",
      { className: "why-h" },
      el("strong", { textContent: "Why it read this" }),
      el("button", { className: "x", type: "button", title: "Close", textContent: "×", onclick: onClose }),
    ),
    el("p", {
      className: "muted small",
      textContent:
        "Each decision and the rule behind it. To change one, edit that rule's phrases (features/orders/rules) or add yours in the config folder's rules/orders.json.",
    }),
    [...groups].map(([stage, steps]) =>
      el(
        "div",
        { className: "why-g" },
        el("div", { className: "sec-h", textContent: STAGES[stage] || stage }),
        steps.map((s) =>
          el(
            "div",
            { className: "why-s" },
            el("span", { textContent: s.what }),
            s.rule ? el("code", { textContent: `${s.rule}${s.phrase ? ` "${s.phrase}"` : ""}` }) : null,
            s.text ? el("span", { className: "muted", textContent: s.text }) : null,
          ),
        ),
      ),
    ),
  );
}
