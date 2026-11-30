// The order card (left column, top): date, currency, the total paid (read-only: it only checks the prices; ⌖ to
// pick it), shipping, discount, "+ tax on shipping".
import { parseMoney, parseDate } from "../reader/index.js";
import { el, fmt, pickable, numIn, plural, panel } from "./ui.js";

const moneyPick = (text) => parseMoney(text)?.amount ?? null;

/** @param {{ s: import("./session.js").Session, draw: () => void, recalc: () => void, onPick?: (field: string, text: string) => void }} v -> { node, shipNote } */
export function orderCard(v) {
  const { s } = v;
  const o = s.o;
  // a value picked on the page (text given): teaching looks at its label (teach.js labelSuggestion)
  const set =
    (k, redraw = v.recalc) =>
    (x, text) => {
      o[k] = x;
      if (text != null) v.onPick?.(k, text);
      redraw();
    };
  // in the app (no page to pick from) the total is typed
  const total = panel.app
    ? numIn(o.total, set("total"))
    : el("input", {
        type: "text",
        readOnly: true,
        className: "ro",
        value: o.total != null ? fmt(o.total, o.currency) : "not found – pick it",
        title: "What the shop says you paid. It only checks the prices; it's never split into them.",
      });
  // the order's link and name: typed in the app's editor (on a shop's page the link is the page)
  const linkFields = panel.app
    ? [
        el(
          "label",
          { className: "f" },
          "Order link (your order, the shop, a forum message…)",
          el("input", {
            type: "url",
            value: o.url,
            placeholder: "https://…",
            oninput: (e) => (o.url = e.target.value.trim()),
          }),
        ),
        el(
          "label",
          { className: "f" },
          "Name (shown when there's no link: a gift, a deal in person)",
          el("input", {
            type: "text",
            value: o.name,
            placeholder: "e.g. Board game fair",
            oninput: (e) => (o.name = e.target.value),
          }),
        ),
      ]
    : [];
  const shipNote = el("span", { className: "muted small" });
  const knownN = s.lines.filter((l) => l.known).length;
  const node = el(
    "div",
    { className: "ocard" },
    el("div", {
      className: "muted small",
      textContent: panel.app
        ? plural(s.lines.length, "product")
        : `${plural(s.lines.length, "product")} found${s.order.date ? "" : " · no order date found: pick it"}`,
    }),
    linkFields,
    s.known.length
      ? el("div", {
          className: "known",
          textContent: `Saved before: ${plural(s.known.length, "item")} from this order (${knownN} preselected). They keep their price unless you tick "replace"; a missing date or link is filled in.`,
        })
      : null,
    el(
      "div",
      { className: "g2" },
      el(
        "label",
        { className: "f" },
        "Order date",
        pickable(
          el("input", { type: "date", value: o.date, oninput: (e) => set("date")(e.target.value) }),
          parseDate,
          set("date"),
        ),
      ),
      el(
        "label",
        { className: "f" },
        "Currency",
        el(
          "select",
          { onchange: (e) => set("currency", v.draw)(e.target.value) },
          [...new Set([...(s.cat.index.currencies || []), o.currency])].map((c) =>
            el("option", { value: c, textContent: c, selected: c === o.currency }),
          ),
        ),
      ),
    ),
    el(
      "label",
      { className: "f" },
      "Total paid (to check the prices)",
      pickable(total, moneyPick, set("total", v.draw)),
    ),
    el(
      "div",
      { className: "g2" },
      el(
        "label",
        { className: "f" },
        "Shipping",
        pickable(numIn(o.shipping, set("shipping")), moneyPick, set("shipping")),
      ),
      el(
        "label",
        { className: "f" },
        "Order discount",
        pickable(numIn(o.discount, set("discount")), moneyPick, set("discount")),
      ),
    ),
    el(
      "label",
      {
        className: "chk",
        title:
          "The shop shows shipping and the discount without tax (Gamefound): add it. Taken from the page's VAT line when there is one, else the rate in MyGrail's Settings › Currencies.",
      },
      el("input", { type: "checkbox", checked: o.shipTax, onchange: (e) => set("shipTax")(e.target.checked) }),
      s.exactShipTax() != null ? " + tax on shipping (from the page's VAT) " : ` + ${s.taxRate}% tax on shipping `,
      s.tt && Number(o.discount) ? "and the discount " : "",
      shipNote,
    ),
  );
  return { node, shipNote };
}
