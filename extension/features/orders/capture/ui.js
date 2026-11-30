// Small building blocks of the capture panel.
import { send } from "./bridge.js";

/** el("div", { className: "x" }, child, [children], null…) */
export function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

export const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;
export const fmt = (n, c) =>
  `${r2(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c || ""}`.trim();
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where the panel runs: on a shop's page (picking values there), or in the app (the Orders page's editor: no page). */
export const panel = { app: false };

/** An input with a ⌖ button: click it, then click the value on the page. parse(text) -> value or null; onPicked(value, text). */
export function pickable(input, parse, onPicked) {
  if (panel.app) return el("span", { className: "row" }, input);
  const btn = el("button", {
    className: "pk",
    type: "button",
    title: "Pick it on the page: click this, then click the value (Esc cancels)",
    textContent: "⌖",
    onclick: async () => {
      btn.textContent = "…";
      const text = await send("pick");
      btn.textContent = "⌖";
      if (text == null) return;
      const v = parse(text);
      if (v === null || v === undefined) return;
      input.value = v;
      onPicked(v, text); // the text clicked too (teaching: the label next to it)
    },
  });
  return el("span", { className: "row" }, input, btn);
}

/** A number field; on(value or null) on every change. */
export const numIn = (v, on) =>
  el("input", {
    type: "number",
    step: "0.01",
    min: "0",
    value: v ?? "",
    oninput: (e) => on(e.target.value === "" ? null : Number(e.target.value)),
  });

/** A titled section of the line detail. */
export const section = (title, ...kids) =>
  el(
    "div",
    { className: "sec" },
    el("div", { className: "sec-h", textContent: title }),
    ...kids.flat().filter(Boolean),
  );

/** The first line of a picked text. */
export const firstLine = (t) =>
  String(t ?? "")
    .split(/\n+/)[0]
    .trim();
