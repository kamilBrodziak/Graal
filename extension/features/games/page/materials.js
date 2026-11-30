// Games page · Materials: sleeves (games and expansions) and the insert's filament (games): the View switches,
// the costs they add, the model whose insert you use, and the open game's Materials tab.
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h, clear, select } from "../../../core/ui/dom.js";
import { state } from "../../../app/state.js";
import { shortExpansionName } from "../bgg.js";
import { formatMoney, sleevesCost, filamentCost, sleeveLabel } from "../costs.js";
import { modelsFor } from "./view.js";

export function materialsPart(page) {
  const persist = (...a) => page.persist(...a);
  const refreshTotals = (...a) => page.refreshTotals(...a);

  // Settings › Materials, in the default currency; converted to the page currency with today's rate
  // the Sleeves / Inserts switches (View menu) leave them out of the open game and every total
  const showSleeves = () => state.settings.gamesSleeves !== false;
  const showInserts = () => state.settings.gamesInserts !== false;
  // shipping is the order's: off by default (prices without it); on: each item's equal share, read-only
  const showShipping = () => state.settings.gamesShipping === true;
  const materials = () => ({
    currency: state.settings.currency || "PLN",
    sleeves: showSleeves() ? state.settings.sleeves || [] : [],
    filamentPerKg: showInserts() ? state.settings.filamentPerKg : 0,
    insertGrams: (g) => Number(insertModelOf(g)?.stats?.filament) || 0,
  });
  /** Models of a game with a filament amount (the ones an insert's cost can come from). */
  const withFilament = (g) => modelsFor(g).filter((m) => Number(m.stats?.filament) > 0);
  /** The model whose insert you use for a game: the one you picked, else the most recently changed. */
  function insertModelOf(g) {
    const ms = withFilament(g);
    return (
      ms.find((m) => m.id === g.insertModel) ||
      ms.sort((a, b) => (b.updatedLocal || "").localeCompare(a.updatedLocal || ""))[0] ||
      null
    );
  }

  /**
   * The Materials tab: the sleeves of the game and each of its expansions (several rows for different card sizes),
   * then the insert's filament. items = [{ it, name }].
   */
  function materialsTab(items, game) {
    const products = state.settings.sleeves || [];
    const cur = state.settings.currency || "PLN";
    const box = h("div.materials");
    const draw = () => {
      const blocks = items.map(({ it, name }) => {
        it.sleeves = it.sleeves || [];
        const rows = it.sleeves.map((r, i) => {
          const cost = sleevesCost([r], products);
          return h(
            "div.slrow",
            select(
              [{ value: "", label: "— sleeves —" }, ...products.map((p) => ({ value: p.id, label: sleeveLabel(p) }))],
              r.productId || "",
              (v) => ((r.productId = v), save()),
              { title: "Which sleeves (Settings › Materials)" },
            ),
            h("input.cnt", {
              type: "number",
              min: "0",
              step: "1",
              value: r.count ?? "",
              placeholder: "cards",
              title: "How many sleeves this game / expansion needs",
              onchange: (e) => ((r.count = e.target.value === "" ? null : Number(e.target.value)), save()),
            }),
            h("span.num.mcost", cost ? formatMoney(cost, cur) : ""),
            h(
              "button.link.small",
              { title: "Remove this sleeve row", onclick: () => (it.sleeves.splice(i, 1), save()) },
              "×",
            ),
          );
        });
        return h(
          "div.mitem",
          h("div.mname", name),
          h(
            "div.mrows",
            rows,
            h(
              "button.link.small",
              {
                title: "Sleeves this game / expansion needs (several rows for different card sizes)",
                onclick: () => (it.sleeves.push({ productId: products[0]?.id || "", count: null }), save()),
              },
              "+ sleeves",
            ),
          ),
        );
      });
      const m = game && showInserts() ? insertModelOf(game) : null;
      clear(
        box,
        showSleeves()
          ? [h("div.mhead", h("span", "For"), h("span", "Sleeves · cards · cost")), blocks]
          : h("p.small.muted", "Sleeves are off (View menu): not shown and not counted."),
        game
          ? h(
              "div.mitem.mins",
              h("div.mname", "Insert filament"),
              !showInserts()
                ? h("span.small.muted", "Inserts are off (View menu): not counted.")
                : m
                  ? h(
                      "span",
                      `${m.stats.filamentEstimated ? "≈ " : ""}${m.stats.filament} g`,
                      state.settings.filamentPerKg
                        ? [
                            " = ",
                            h(
                              "strong.num",
                              formatMoney(filamentCost(m.stats.filament, state.settings.filamentPerKg), cur),
                            ),
                          ]
                        : h("span.muted", " (set the filament price in Settings › Materials)"),
                      h("span.muted", " · from "),
                      h("a", { href: `#/model/${encodeURIComponent(m.id)}` }, m.title || m.id),
                    )
                  : h("span.small.muted", "No model with a filament amount (Insert tab)."),
            )
          : null,
      );
    };
    const save = () => {
      for (const { it } of items) {
        it.sleeves = (it.sleeves || []).filter((r) => r);
        if (!it.sleeves.length) delete it.sleeves;
      }
      persist();
      draw();
      refreshTotals();
    };
    draw();
    return box;
  }
  /** The items whose sleeves the Materials tab edits: the game (or the loose expansion) and its BGG expansions. */
  const sleeveItems = (it, exps = []) => [
    { it, name: it.type === "expansion" ? it.name : `${it.name} (base game)` },
    ...exps.map((e) => ({ it: e, name: shortExpansionName(e.name, it.name) })),
  ];

  return { showSleeves, showInserts, showShipping, materials, withFilament, insertModelOf, materialsTab, sleeveItems };
}
