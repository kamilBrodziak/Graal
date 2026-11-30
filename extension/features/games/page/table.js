// Games page · Table: the column headers (click a name to sort, the funnel to filter; filters combine), the chips of
// the filters that are on, and a closed row (cover, game, status, when bought, ✓ insert, total).
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h } from "../../../core/ui/dom.js";
import { statusList } from "../bgg.js";
import { statusBadges } from "../badges.js";
import { priced } from "../costs.js";
import { tabOf, view, COLUMNS, FILTERS, GAME_SORTS, filterOn, clearFilter, people, niceDate } from "./view.js";
import { LANGS, BASE } from "../../../core/lang.js";

const FUNNEL = () => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.innerHTML = '<path d="M2 3h12l-4.6 5.4V13l-2.8-1.4V8.4z" fill="currentColor"/>';
  return svg;
};

export function tablePart(page) {
  const { totals } = page;
  const fill = (...a) => page.fill(...a);

  /** A filter's choices: fixed, or (Status) the statuses the tab's games have. */
  const optsOf = (id, games) =>
    id === "status" ? [...new Map(games.flatMap((g) => statusList(g)).map((s) => [s.key, s.label]))] : FILTERS[id].opts;
  const usable = (id) => !!FILTERS[id] && (!FILTERS[id].editOnly || tabOf().tiles);

  /** The column headers; `games` are the tab's (for the Status filter's choices). */
  function headRow(games) {
    return h(
      "div.grow-row.ghead",
      h("span"),
      h("span"),
      COLUMNS.map((c) => {
        const sorted = view.sort === c.id;
        const label =
          c.id === "name" && view.gameSort !== "name"
            ? `Game · ${GAME_SORTS.find((s) => s[0] === view.gameSort)[1]}`
            : c.label;
        return h(
          `div.th${c.align ? "." + c.align : ""}`,
          h(
            "button",
            {
              class: sorted ? "on" : "",
              title: "Sort by this column (again: the other way)",
              onclick: () => {
                view.desc = sorted ? !view.desc : false;
                view.sort = c.id;
                view.menu = null;
                fill();
              },
            },
            label,
            h("span.arr", sorted ? (view.desc ? "↓" : "↑") : "↕"),
          ),
          c.id === "name" || usable(c.id)
            ? h(
                "button.fn",
                {
                  class: filterOn(c.id) ? "on" : "",
                  title: c.id === "name" ? "Sort the games by…" : `Filter by ${c.label.toLowerCase()}`,
                  onclick: (e) => (e.stopPropagation(), (view.menu = view.menu === c.id ? null : c.id), fill()),
                },
                c.id === "name" ? "⋯" : FUNNEL(),
              )
            : null,
          view.menu === c.id ? menu(c.id, games) : null,
        );
      }),
    );
  }

  /** A column's menu: the Game column's sort choices, or a filter's. */
  function menu(id, games) {
    const stop = (e) => e.stopPropagation();
    if (id === "name")
      return h(
        "div.colmenu",
        { onclick: stop },
        h("div.small.muted", "Sort the games by"),
        GAME_SORTS.map(([v, l]) =>
          h(
            "label",
            h("input", {
              type: "radio",
              name: "gsort",
              checked: view.gameSort === v,
              onchange: () => ((view.gameSort = v), (view.sort = "name"), fill()),
            }),
            l,
          ),
        ),
      );
    const f = FILTERS[id];
    const v = view.filters[id];
    return h(
      "div.colmenu",
      { onclick: stop },
      h("div.small.muted", f.label),
      optsOf(id, games).map(([val, l]) =>
        h(
          "label",
          h("input", {
            type: f.multi ? "checkbox" : "radio",
            name: `f-${id}`,
            checked: f.multi ? v.includes(val) : v === val,
            onchange: (e) => {
              if (f.multi) view.filters[id] = e.target.checked ? [...v, val] : v.filter((x) => x !== val);
              else view.filters[id] = val;
              fill();
            },
          }),
          l,
        ),
      ),
      h(
        "div.mfoot",
        h("button.link.small", { onclick: () => (clearFilter(id), (view.menu = null), fill()) }, "Clear"),
        h("button.link.small", { onclick: () => ((view.menu = null), fill()) }, "Done"),
      ),
    );
  }

  /** The filters that are on, each with × to drop it. */
  function chips(games) {
    const on = Object.keys(FILTERS).filter((id) => usable(id) && filterOn(id));
    if (!on.length) return [];
    return [
      on.map((id) => {
        const v = view.filters[id];
        const opts = optsOf(id, games);
        const text = (Array.isArray(v) ? v : [v]).map((x) => opts.find((o) => o[0] === x)?.[1] || x).join(", ");
        return h(
          "button.fchip",
          { title: "Remove this filter", onclick: () => (clearFilter(id), fill()) },
          `${FILTERS[id].label}: `,
          h("strong", text),
          " ×",
        );
      }),
      h("button.link.small", { onclick: () => (Object.keys(FILTERS).forEach(clearFilter), fill()) }, "Clear all"),
    ];
  }

  /**
   * A closed row. key: its row key; it: the game (or the loose expansion / universal upgrade); opts: sub (its
   * second line), warn (what lacks a price or date), bought (what dates it: the game's or its bundle's paid),
   * insert (models for it, or null when an insert doesn't apply), status (badges instead of BGG's).
   */
  function row(key, it, { sub = [], warn = "", bought = it.paid, insert = null, status = null, total } = {}) {
    const open = view.open.has(key);
    const img = it.thumbnail || it.image;
    const extra = page.db.extras[it.id] === it;
    const langs = LANGS.filter((l) => l.id !== BASE);
    const local = langs
      .map((l) => (extra ? it.names?.[l.id] : page.localName(it, l.id)))
      .filter((n) => n && n !== it.name);
    const el = h("span.gtot");
    totals.set(key, [el, total]);
    return h(
      "div.grow-row",
      {
        class: open ? "open" : "",
        dataset: { key },
        onclick: (e) => {
          if (e.target.closest("a, button, input, select, label")) return;
          open ? view.open.delete(key) : view.open.add(key);
          fill();
        },
      },
      h("span.tog", open ? "▾" : "▸"),
      img
        ? h("img.gthumb", { src: img, alt: "", loading: "lazy" })
        : h("span.gthumb.noimg", extra ? (it.kind === "upgrade" || it.baseId === null ? "★" : "+") : "?"),
      h(
        "div.gcell",
        h(
          "div",
          h("span.gname", it.name),
          it.year || it.yearFirst ? h("span.muted", ` (${it.year || it.yearFirst})`) : null,
          it.paid?.variant ? h("span.muted", ` · ${it.paid.variant}`) : null,
        ),
        h("div.small.muted", [local.join(" · "), ...sub].filter(Boolean).join(" · ")),
        it.designers || it.publishers
          ? h("div.small.muted", [people(it.designers), people(it.publishers)].filter(Boolean).join(" · "))
          : null,
        warn ? h("div.small.warnline", warn) : null,
      ),
      h("div.gstatus", status || statusBadges(it, true)),
      h(
        "div.gbought",
        bought?.date
          ? h("span.num", niceDate(bought.date))
          : tabOf().edit
            ? h("span.badge.warn", priced(bought) ? "no date" : "no price")
            : null,
      ),
      h(
        "div.gins",
        insert === null
          ? null
          : insert.length
            ? h("span.yes", { title: insert.map((m) => m.title || m.id).join("\n") }, "✓")
            : h("span.no", { title: "No insert yet" }, "–"),
      ),
      h("div.gtotal", el),
    );
  }

  return { headRow, chips, row };
}
