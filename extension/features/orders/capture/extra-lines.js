// Extra lines of a line / bundle row (⑂): [kind ▾] [text ⌖] ×. The kind is its variant (language, edition…) or
// its name in one of your languages. Only the English name shows by default.
import { el, pickable, firstLine } from "./ui.js";

const kinds = (langs) => [
  { v: "variant", label: "Variant" },
  ...langs.map((lg) => ({ v: `name:${lg.id}`, label: `Name in ${lg.label}` })),
];

/** The rows of `x.extras`. @param {{ s: import("./session.js").Session, draw: () => void, recalc: () => void }} v */
export function extrasRows(v, x) {
  return (x.extras || []).map((e, k) =>
    el(
      "div",
      { className: "xline" },
      el(
        "select",
        { title: "What this line is", onchange: (ev) => ((e.kind = ev.target.value), v.draw()) },
        kinds(v.s.cat.langs).map((o) => el("option", { value: o.v, textContent: o.label, selected: o.v === e.kind })),
      ),
      pickable(
        el("input", {
          type: "text",
          value: e.text,
          placeholder: e.kind === "variant" ? "e.g. Polish, Sundrop" : "its name in that language",
          oninput: (ev) => (e.text = ev.target.value),
        }),
        (t) => firstLine(t) || null,
        (val) => ((e.text = val), v.recalc()),
      ),
      el("button", {
        className: "x",
        type: "button",
        title: "Remove this line",
        textContent: "×",
        onclick: () => (x.extras.splice(k, 1), v.draw()),
      }),
    ),
  );
}

/** ⑂: adds an extra line (the first kind not used yet). */
export const extraBtn = (v, x) =>
  el("button", {
    className: "vadd",
    type: "button",
    title: "Add a line: its variant (language, edition…) or its name in another language",
    textContent: "⑂",
    onclick: () => {
      const used = new Set((x.extras || []).map((e) => e.kind));
      (x.extras ||= []).push({ kind: kinds(v.s.cat.langs).find((o) => !used.has(o.v))?.v || "variant", text: "" });
      v.draw();
    },
  });
