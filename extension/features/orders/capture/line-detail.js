// The selected line (right column): keep, name, ⑂ ⇆ ×, its extra lines, then "Saves as", "Price" and, for a new
// item, its game, name and (a bundle) contents.
import { parseMoney, cleanName } from "../reader/index.js";
import { search } from "../../games/bgg.js";
import { el, fmt, pickable, numIn, section, firstLine } from "./ui.js";
import { NEW_TITLES, issuesOf } from "./catalog.js";
import { extrasRows, extraBtn } from "./extra-lines.js";
import { contentsBox } from "./bundle-contents.js";

const moneyPick = (text) => parseMoney(text)?.amount ?? null;
const withLocal = (x) => {
  const local = Object.values(x.names || {})[0];
  return `${x.name}${local && local !== x.name ? ` · ${local}` : ""}`;
};

/** The game of a new upgrade / expansion / bundle: one field with the chosen game; type in it to search another. */
function gamePicker(v, l) {
  const g = l.baseId && v.s.cat.byId.get(l.baseId);
  const label = g ? withLocal(g) : "";
  const results = el("div", { className: "results" });
  const input = el("input", {
    type: "search",
    className: g ? "gamein chosen" : "gamein",
    value: label,
    placeholder: "Search the game (any language)…",
    title: g ? "Type to choose another game" : "",
    onfocus: () => input.select(),
    onblur: () =>
      setTimeout(() => {
        if (!input.isConnected) return;
        input.value = label;
        input.classList.toggle("chosen", !!g);
        results.replaceChildren();
      }, 150),
    oninput: () => {
      input.classList.remove("chosen");
      const hits = input.value.trim().length < 2 ? [] : search(v.s.cat.games, input.value, { limit: 8 });
      results.replaceChildren(
        ...hits.map((x) =>
          el("button", {
            className: "res-item",
            type: "button",
            textContent: withLocal(x),
            onmousedown: (e) => e.preventDefault(), // keep the field focused until the click lands
            onclick: () => ((l.baseId = x.id), (l.contents = null), v.draw()),
          }),
        ),
      );
    },
  });
  return el(
    "div",
    { className: "gamepick" },
    input,
    results,
    g ? null : el("span", { className: "warn", textContent: "No game chosen yet" }),
  );
}

/** Inline search over your collection; picking one makes it the line's choice. */
function searchBox(v, l) {
  const cat = v.s.cat;
  const pool = [
    ...cat.items.map((it) => ({
      kind: "bgg",
      id: it.id,
      name: it.name,
      names: { ...(it.names || {}), ...(it.myNames || {}) },
      local: Object.values(it.myNames || {})[0] || Object.values(it.names || {})[0] || "",
      type: it.type,
    })),
    ...cat.extras.map((x) => ({
      kind: "extra",
      id: x.id,
      name: x.name,
      names: x.names || {},
      local: Object.values(x.names || {})[0] || "",
      type: x.kind,
    })),
  ];
  const results = el("div", { className: "results" });
  const input = el("input", {
    type: "search",
    placeholder: "Search your games, expansions and upgrades (any language)…",
    oninput: () => {
      const hits = input.value.trim().length < 2 ? [] : search(pool, input.value, { limit: 8 });
      results.replaceChildren(
        ...hits.map((m) =>
          el("button", {
            className: "res-item",
            type: "button",
            textContent: `${m.name}${m.local && m.local !== m.name ? ` · ${m.local}` : ""} (${v.s.cat.kindLabel(m)})`,
            onclick: () => (
              Object.assign(l, { picked: m, choice: `${m.kind}:${m.id}`, keep: true, searching: false }), v.draw()
            ),
          }),
        ),
        input.value.trim().length >= 2 && !hits.length
          ? el("div", { className: "muted", textContent: "Nothing found." })
          : "",
      );
    },
  });
  setTimeout(() => input.focus(), 0);
  return el(
    "div",
    { className: "finder" },
    input,
    results,
    el("button", {
      className: "b ghost",
      type: "button",
      textContent: "Cancel",
      onclick: () => ((l.searching = false), v.draw()),
    }),
  );
}

/** "Saves as": matches, then the recognised game's expansions and your upgrades for it, your bundles, new…, skip. */
function savesAs(v, l) {
  const cat = v.s.cat;
  const shown = new Set();
  const optOf = (m) => ({
    value: `${m.kind}:${m.id}`,
    label: `${m.name}${m.local && m.local !== m.name ? ` · ${m.local}` : ""} (${cat.kindLabel(m)})`,
  });
  const fresh = (o) => !shown.has(o.value) && shown.add(o.value);
  const matchOpts = l.match.matches.map(optOf).filter(fresh);
  const baseId = l.match.baseGuess?.id || l.baseId;
  const family = baseId ? cat.familyOf(baseId).map(optOf).filter(fresh) : [];
  const pickedOpt = l.picked && !shown.has(`${l.picked.kind}:${l.picked.id}`) ? [optOf(l.picked)] : [];
  const chosenOpt =
    /^(bgg|extra|bundle):/.test(l.choice) && !shown.has(l.choice)
      ? [{ value: l.choice, label: cat.targetText(l) }]
      : [];
  const bundleOpts = cat.bundles
    .filter((b) => b.baseId && b.baseId === baseId && `bundle:${b.id}` !== l.choice)
    .map((b) => ({ value: `bundle:${b.id}`, label: `${b.name} (your bundle)` }));
  const opts = [
    ...chosenOpt,
    ...matchOpts,
    ...pickedOpt,
    ...bundleOpts,
    ...(family.length
      ? [
          {
            value: "",
            label: `── ${cat.byId.get(baseId)?.name || "the game"}: expansions & upgrades ──`,
            disabled: true,
          },
          ...family,
        ]
      : []),
    { value: "search", label: "🔍 choose from your collection…" },
    { value: "new:upgrade", label: "＋ new upgrade of a game…" },
    { value: "new:expansion", label: "＋ new expansion of a game…" },
    { value: "new:bundle", label: "＋ new bundle (one price for several)…" },
    { value: "new:universal", label: "＋ new universal upgrade (any game)" },
    { value: "skip", label: "– skip this line" },
  ];
  return el(
    "select",
    {
      onchange: (e) => {
        if (e.target.value === "search") return (l.searching = true), v.draw();
        l.choice = e.target.value;
        l.keep = l.choice !== "skip";
        l.userSkipped = !l.keep; // your choice (teaching counts it)
        v.draw();
      },
    },
    opts.map((x) =>
      el("option", { value: x.value, textContent: x.label, selected: x.value === l.choice, disabled: !!x.disabled }),
    ),
  );
}

/** @param {{ s: import("./session.js").Session, draw: () => void, recalc: () => void }} v -> { node, calc } */
export function lineDetail(v, l, i) {
  const { s } = v;
  const cat = s.cat;
  const name = el("input", {
    type: "text",
    className: "lname",
    value: l.name,
    title: "The name on the page (changing it matches it again)",
    oninput: (e) => (l.name = e.target.value),
    onchange: (e) => ((l.name = e.target.value), (l.match = cat.match(l.name)), v.draw()),
  });
  const keep = el("input", {
    type: "checkbox",
    checked: l.keep,
    title: "Save this line",
    onchange: (e) => (
      (l.keep = e.target.checked),
      (l.userSkipped = !e.target.checked),
      (l.choice = l.keep && l.choice === "skip" ? "new:upgrade" : l.keep ? l.choice : "skip"),
      v.draw()
    ),
  });
  const had = cat.existingPaid(cat.targetOf(l));
  const twin =
    l.keep && /^(bgg|extra):/.test(l.choice)
      ? s.lines.findIndex((x) => x !== l && x.keep && x.choice === l.choice)
      : -1;
  const dup =
    twin >= 0
      ? el("div", {
          className: "warn",
          textContent: `Same item as line ${twin + 1} ("${s.lines[twin].name}") – choose the right one for each line.`,
        })
      : null;
  const replace =
    had?.price != null && l.keep && !l.fromOrder
      ? el(
          "label",
          { className: "warn" },
          el("input", { type: "checkbox", checked: l.replace, onchange: (e) => (l.replace = e.target.checked) }),
          ` already has ${fmt(had.price, had.currency)}${had.date ? ` (${had.date})` : " (no date)"} – replace it${had.date ? "" : " (unticked: the price stays, the date and link are filled in)"}`,
        )
      : null;
  const num = (k, fallback) => (x) => ((l[k] = x || fallback), v.recalc());
  // tax on top: typed, or worked out from the price at the tax rate (Settings › Currencies) while the box is ticked
  const taxIn = numIn(l.tax || null, num("tax", 0));
  taxIn.readOnly = !!l.taxRated;
  const fromRate = () => {
    if (!l.taxRated) return;
    l.tax = Math.round(Number(l.price || 0) * s.taxRate) / 100;
    taxIn.value = l.tax ? String(l.tax) : "";
  };
  const setPrice = (x) => ((l.price = x || 0), fromRate(), v.recalc());
  const nums = el(
    "div",
    { className: "nums" },
    el("label", { className: "f" }, "Qty", numIn(l.qty, num("qty", 1))),
    el("label", { className: "f" }, "Unit price", pickable(numIn(l.price, setPrice), moneyPick, setPrice)),
    el(
      "div",
      { className: "f", title: "Tax the shop adds on top of the price (it's added into the price)" },
      el("span", { className: "lbl", textContent: "+ tax on top" }),
      el(
        "span",
        { className: "row" },
        el(
          "label",
          { className: "taxrate", title: `Tax = unit price × ${s.taxRate}% (the rate is in Settings › Currencies)` },
          el("input", {
            type: "checkbox",
            checked: !!l.taxRated,
            onchange: (e) => {
              l.taxRated = e.target.checked;
              taxIn.readOnly = l.taxRated;
              fromRate();
              v.recalc();
            },
          }),
          `${s.taxRate}%`,
        ),
        pickable(taxIn, moneyPick, (x) => ((l.taxRated = false), (taxIn.readOnly = false), num("tax", 0)(x))),
      ),
    ),
  );
  const calc = el("div", { className: "calc" });
  const newBox = l.choice.startsWith("new:")
    ? [
        l.choice === "new:universal"
          ? null
          : el("div", { className: "f" }, el("span", { className: "lbl", textContent: "Game" }), gamePicker(v, l)),
        el(
          "label",
          { className: "f" },
          l.choice === "new:bundle" ? "Bundle name (English)" : "Name (English)",
          pickable(
            el("input", {
              type: "text",
              value: l.newName,
              oninput: (e) => (l.newName = e.target.value),
              onchange: () => v.recalc(),
            }),
            (t) => cleanName(firstLine(t)) || null,
            (val) => ((l.newName = val), v.recalc()),
          ),
        ),
        l.choice === "new:bundle" && l.baseId ? contentsBox(v, l) : null,
      ]
    : null;
  const issues = issuesOf(l, s.lines);
  const node = el(
    "div",
    { className: `detail ${l.keep ? "" : "off"}` },
    el(
      "div",
      { className: "top" },
      keep,
      name,
      el("span", { className: "num", textContent: `#${i + 1}` }),
      extraBtn(v, l),
      el("button", {
        className: "vadd lsplit",
        type: "button",
        title:
          'Split this line in two (one listing, two things: "Undertow + Unbreakable"); the price is halved, change it as needed',
        textContent: "⇆",
        onclick: () => (s.splitLine(i), v.draw()),
      }),
      el("button", {
        className: "x",
        type: "button",
        title: "Remove this line (not a product)",
        textContent: "×",
        onclick: () => (s.removeLine(i), v.draw()),
      }),
    ),
    ...extrasRows(v, l),
    issues.length ? el("div", { className: "warn issues", textContent: `To fix: ${issues.join(", ")}` }) : null,
    l.keep ? section("Saves as", savesAs(v, l), l.searching ? searchBox(v, l) : null, dup, replace) : null,
    l.keep ? section("Price", nums, calc) : null,
    l.keep && newBox ? section(NEW_TITLES[l.choice] || "New", newBox) : null,
  );
  return { node, calc };
}

/** The selected line's price: what it saves (its share of the discount off). */
export function calcText(x, currency) {
  return x
    ? [
        el("strong", { textContent: fmt(x.price - x.discount, currency) }),
        el("span", {
          className: "muted",
          textContent: ` = ${x.qty > 1 ? `${x.qty} × ${fmt(x.unit)}` : fmt(x.price)}${x.discount ? ` − ${fmt(x.discount)} discount` : ""}`,
        }),
      ]
    : [el("span", { className: "muted", textContent: "skipped" })];
}
