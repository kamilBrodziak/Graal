// A new bundle's contents: one row per product on the page (matched / new upgrade / new expansion / not saved),
// editable, plus "＋ add an item". One price for all of them.
import { cleanName } from "../reader/index.js";
import { el, pickable, firstLine, plural } from "./ui.js";
import { extrasRows, extraBtn } from "./extra-lines.js";

/** @param {{ s: import("./session.js").Session, draw: () => void, recalc: () => void }} v */
export function contentsBox(v, l) {
  const cat = v.s.cat;
  const rows = cat.contentsOf(l);
  const fam = cat.bundleCandidates(l.baseId);
  const optOf = (c) => ({
    value: `${c.kind}:${c.id}`,
    label: `${c.name}${c.local && c.local !== c.name ? ` · ${c.local}` : ""}`,
  });
  const isNew = (r) => r.choice.startsWith("new:");
  const rowEl = (r, i) => {
    const shown = new Set();
    const opts = [...r.match.matches.map(optOf), ...fam.map(optOf)].filter(
      (o) => !shown.has(o.value) && shown.add(o.value),
    );
    const pick = el(
      "select",
      { onchange: (e) => ((r.choice = e.target.value), v.draw()) },
      [
        ...opts,
        { value: "new:upgrade", label: "＋ new upgrade" },
        { value: "new:expansion", label: "＋ new expansion" },
        { value: "skip", label: "– not saved" },
      ].map((x) => el("option", { value: x.value, textContent: x.label, selected: x.value === r.choice })),
    );
    // a new item: its name, editable (the page's name in the tooltip); a matched one: the page's name
    const nameEl = isNew(r)
      ? pickable(
          el("input", {
            type: "text",
            value: r.name,
            placeholder: "Name (English)",
            title: r.text ? `On the page: ${r.text}` : "",
            oninput: (e) => (r.name = e.target.value),
          }),
          (t) => cleanName(firstLine(t)) || null,
          (val) => (r.name = val),
        )
      : el("div", { className: "ctext", textContent: r.text || "(added by you)", title: r.text || "" });
    return el(
      "div",
      { className: `crow ${r.choice === "skip" ? "off" : ""} ${isNew(r) ? "isnew" : ""}` },
      nameEl,
      pick,
      el(
        "span",
        { className: "acts" },
        extraBtn(v, r),
        el("button", {
          className: "x",
          type: "button",
          title: "Remove from the bundle",
          textContent: "×",
          onclick: () => (rows.splice(i, 1), v.draw()),
        }),
      ),
      ...extrasRows(v, r),
    );
  };
  const count = (f) => rows.filter(f).length;
  const matched = count((r) => !isNew(r) && r.choice !== "skip");
  const newExp = count((r) => r.choice === "new:expansion");
  const newUpg = count((r) => r.choice === "new:upgrade");
  const off = count((r) => r.choice === "skip");
  const bits = [
    matched && `${matched} matched`,
    newExp && plural(newExp, "new expansion"),
    newUpg && plural(newUpg, "new upgrade"),
    off && `${off} not saved`,
  ].filter(Boolean);
  const open = l.contentsOpen !== false;
  return el(
    "div",
    { className: "contents" },
    el(
      "button",
      { className: "chead", type: "button", onclick: () => ((l.contentsOpen = !open), v.draw()) },
      el("span", { textContent: `${open ? "▾" : "▸"} In the bundle · ${rows.length} items` }),
      el("span", { className: "muted", textContent: bits.join(" · ") }),
    ),
    !l.scanned?.length
      ? el("div", {
          className: "warn",
          textContent:
            'No product list found on the page – on Gamefound click "show products" first and capture again, or add them here.',
        })
      : null,
    open
      ? el("div", { className: "chint muted", textContent: "On the page → saved as. One price for all of them." })
      : null,
    open ? rows.map(rowEl) : null,
    open
      ? el("button", {
          className: "b ghost add",
          type: "button",
          textContent: "＋ add an item",
          onclick: () => (
            rows.push({
              text: "",
              choice: fam[0] ? `${fam[0].kind}:${fam[0].id}` : "new:upgrade",
              name: "",
              match: { matches: [] },
            }),
            v.draw()
          ),
        })
      : null,
  );
}
