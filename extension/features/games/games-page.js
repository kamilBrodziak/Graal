// Games page: your BGG games (owned / preordered / previously owned, each its own tab with cost tiles) as a table –
// one row per game (cover, game, status, when bought, ✓ insert, total), sorted and filtered by its columns; a row
// opens to its inner tabs: Bought, Materials, Insert, Names, Total. Prices come from orders (Orders page); sleeves,
// your own expansions / upgrades / bundles and your names for things are typed here.
//
//   page/view.js       tabs, columns, filters, inner tabs, the view state kept while the app is open
//   page/names.js      which tab an item counts in, the "🔗 game…" link
//   page/materials.js  the View switches, sleeves and the insert's filament (Materials tab)
//   page/prices.js     cost tiles, row totals, price / date / order cells, NBP rates, a game's breakdown
//   page/rows.js       the Bought tab (items, bundles, your own entries) and the Names tab
//   page/table.js      column headers (sort, filter), filter chips, a closed row
//   page/detail.js     an open row: cover and people, inner tabs; the Insert and Total tabs
import { h, clear, toast, debounce, select, toggle } from "../../core/ui/dom.js";
import { state, app, saveBgg, saveSettings } from "../../app/state.js";
import { importBggCsv } from "./collection.js";
import { norm, expansionsOf, extrasOf, mainStatus, statusList } from "./bgg.js";
import { bundlesOf, bundleOfItem } from "./costs.js";
import { dataProblems } from "./problems.js";
import { TABS, tabOf, view, lacks, modelsFor, filterOn } from "./page/view.js";
import { tabPart } from "./page/names.js";
import { materialsPart } from "./page/materials.js";
import { pricesPart } from "./page/prices.js";
import { rowsPart } from "./page/rows.js";
import { tablePart } from "./page/table.js";
import { detailPart } from "./page/detail.js";
import { indexed } from "./lookup.js";

/** Closes an open column / View menu on a click elsewhere (one listener, the page drawn last). */
let closeMenus = null;

export function renderGames($view) {
  /** what the ⚠ Problems tab lists (recomputed on every fill) */
  let problems = [];
  const db = state.bgg;
  db.extras = db.extras || {};
  db.bundles = db.bundles || {};
  // an item in a bundle is paid by the bundle (its price / date)
  const kindOf = (it) => (db.extras[it.id] === it ? "extra" : "bgg");
  const paidOf = (it) => bundleOfItem(db, kindOf(it), it.id)?.paid || it.paid;
  const lacksHere = (it, what) => lacks({ paid: paidOf(it) }, what);
  const all = Object.values(db.items);
  view.currency = view.currency || state.settings.currency || "PLN";
  const persist = debounce(async () => {
    try {
      await saveBgg();
      document.getElementById("status").textContent = `Saved ${new Date().toLocaleTimeString()}`;
    } catch (e) {
      toast(`Couldn't save: ${e.message}`, "error");
    }
  }, 500);

  const fileIn = h("input", {
    type: "file",
    accept: ".csv,text/csv",
    hidden: true,
    onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        toast(await importBggCsv(app, f));
        renderGames($view);
      } catch (err) {
        toast(err.message, "error");
      }
    },
  });
  const csvBtn = h(
    "button",
    {
      title:
        "On BGG: your collection → Export (CSV). Importing again updates the same games. ↻ Sync (in the sidebar) does this too.",
      onclick: () => fileIn.click(),
    },
    "Import CSV…",
  );
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : "never");

  if (!all.length) {
    clear(
      $view,
      h("div.toolbar", h("h1.grow", "Games"), csvBtn, fileIn),
      h(
        "div.card",
        h("h2", "No BGG data yet"),
        h(
          "p",
          "Click ",
          h("strong", "↻ Sync"),
          " (in the sidebar). With a BGG API token in ",
          h("a", { href: "#/settings" }, "Settings"),
          " it fetches your collection; without one it asks for your collection's CSV export (on BGG: your collection → Export).",
        ),
        h(
          "p.hint",
          "Your whole collection comes in: owned, preordered, previously owned, wishlist, for trade and the rest, each status in its own tab. Syncing or importing again updates the same games, never duplicates them.",
        ),
      ),
    );
    return;
  }

  /** A game's / expansion's name in a language: yours (games.json for a game, myNames for an expansion) or BGG's. */
  const localName = (it, lang) =>
    (it.type === "expansion" ? it.myNames?.[lang] : state.games[it.name]?.names?.[lang]) || it.names?.[lang] || "";
  /** The bundles bought for a game (one price for several of its items). */
  const bundlesOfGame = (g) => bundlesOf(db, g.id);

  // the page's shared state and functions, for its parts (page/*.js); fill() is defined below (hoisted)
  const page = {
    $view,
    db,
    kindOf,
    paidOf,
    lacksHere,
    all,
    persist,
    fill: (...a) => fill(...a),
    localName,
    bundlesOfGame,
  };
  // in order: a part can use what the ones before it made (the table uses prices' totals)
  for (const part of [tabPart, materialsPart, pricesPart, rowsPart, tablePart, detailPart])
    Object.assign(page, part(page));
  const {
    boughtTab,
    namesTab,
    addExtra,
    materialsTab,
    sleeveItems,
    insertTab,
    totalTab,
    hasTotal,
    openArea,
    headRow,
    chips,
    row,
    expInTab,
    looseIn,
    costOf,
    itemCost,
    tabStats,
    loadRates,
    refreshTotals,
    rateNote,
    currencies,
    tiles,
    totals,
    converted,
    showSleeves,
    showInserts,
    showShipping,
  } = page;

  /* ---------- page ---------- */
  const tabBar = h("div.ftabs");
  const search = h("input", {
    type: "search",
    placeholder: "Search games and expansions (any language)…",
    value: view.q,
    oninput: (e) => ((view.q = e.target.value), fill()),
  });
  const cur = select(currencies(), view.currency, (v) => ((view.currency = v), fill(), loadRates(priceItems())), {
    style: { width: "auto" },
    title: "Show totals in",
  });
  const priceItems = () => [...all, ...Object.values(db.extras), ...Object.values(db.bundles)];
  const viewMenu = h(
    "div.viewmenu",
    { hidden: !view.viewMenu, onclick: (e) => e.stopPropagation() },
    toggle(showSleeves(), (v) => ((state.settings.gamesSleeves = v), saveSettings(), fill()), "Sleeves", {
      title: "Show sleeves and count them in the totals",
    }),
    toggle(showInserts(), (v) => ((state.settings.gamesInserts = v), saveSettings(), fill()), "Inserts", {
      title: "Count your inserts' filament in the totals",
    }),
    toggle(showShipping(), (v) => ((state.settings.gamesShipping = v), saveSettings(), fill()), "Shipping", {
      title: "Count each item's share of its order's shipping in the totals (orders: Orders page)",
    }),
  );
  const viewBtn = h(
    "button.viewbtn",
    {
      title: "What the totals count",
      onclick: (e) => (e.stopPropagation(), (view.viewMenu = !view.viewMenu), (viewMenu.hidden = !view.viewMenu)),
    },
    "View ▾",
  );
  const chipBox = h("span.chips");
  const collapse = h("button", { onclick: () => (view.open.clear(), fill()) }, "Collapse all");
  const info = h("p.hint");
  const list = h("div.glist");
  const findBar = h("div.toolbar.gfind", search, chipBox, h("span.grow"), collapse);
  clear(
    $view,
    h(
      "div.toolbar",
      h("h1.grow", "Games"),
      rateNote,
      h("span.viewwrap", viewBtn, viewMenu),
      h("span.small.muted", "Totals in"),
      cur,
      csvBtn,
      fileIn,
    ),
    tabBar,
    tiles,
    findBar,
    list,
    info,
  );

  if (closeMenus) document.removeEventListener("click", closeMenus);
  closeMenus = (e) => {
    if (!list.isConnected) return document.removeEventListener("click", closeMenus);
    if (view.viewMenu && !e.target.closest(".viewwrap")) (view.viewMenu = false), (viewMenu.hidden = true);
    if (view.menu && !e.target.closest(".colmenu")) (view.menu = null), fill();
  };
  document.addEventListener("click", closeMenus);

  /** "⚠ Problems": entries the other tabs can't show, each with its fix (problems.js). */
  function fillProblems() {
    findBar.hidden = true;
    info.textContent = problems.length
      ? "These entries don't show anywhere else (what they point at is gone), or count twice. Each fix is saved at once; the file before it is in backups/."
      : "Nothing to fix.";
    clear(tiles);
    clear(
      list,
      problems.map((p) =>
        h(
          "div.card.problem",
          h("span.grow", p.text),
          p.fix
            ? h(
                "button",
                {
                  onclick: async () => {
                    p.fix.apply(db);
                    await saveBgg();
                    await state.store.log("fix", `${p.fix.label}: ${p.text}`);
                    problems = dataProblems(db);
                    if (!problems.length) view.tab = "own";
                    fill();
                  },
                },
                p.fix.label,
              )
            : h("span.small.muted", "fix it by hand (Games page / Orders page)"),
        ),
      ),
    );
  }

  // one draw: lookups answered from one index (lookup.js), each game's cost counted once
  function fill() {
    return indexed(db, fillNow);
  }
  function fillNow() {
    problems = dataProblems(db);
    totals.clear();
    converted.clear();
    clear(
      tabBar,
      TABS.map(({ id, label, test, universal }) =>
        h(
          "button",
          { class: view.tab === id ? "on" : "", onclick: () => ((view.tab = id), (view.menu = null), fill()) },
          `${label} (${universal ? extrasOf(db, null).length : all.filter((it) => it.type !== "expansion" && test(it)).length})`,
        ),
      ),
      // only when something needs fixing: data the other tabs can't show (problems.js)
      problems.length || view.tab === "problems"
        ? h(
            "button.warn",
            { class: view.tab === "problems" ? "on" : "", onclick: () => ((view.tab = "problems"), fill()) },
            `⚠ Problems (${problems.length})`,
          )
        : null,
    );
    if (view.tab === "problems") return fillProblems();
    findBar.hidden = false;
    collapse.hidden = !view.open.size;
    const words = norm(view.q).split(" ").filter(Boolean);
    const match = (it) => words.every((w) => norm([it.name, ...Object.values(it.names || {})].join(" ")).includes(w));
    const lackingAny = (items, bundles, what) =>
      items.some((it) => lacksHere(it, what)) || bundles.some((b) => lacks(b, what));
    const boughtOk = (items, bundles) => {
      const v = view.filters.bought;
      if (!v || !tabOf().tiles) return true;
      return v === "complete" ? !lackingAny(items, bundles, "either") : lackingAny(items, bundles, v);
    };
    if (tabOf().universal) return fillUniversal(match, boughtOk);

    const inTab = tabOf().test;
    const games = all.filter((it) => it.type !== "expansion" && inTab(it));
    const ids = new Set(games.map((g) => g.id));
    const expsOf = (g) =>
      expansionsOf(db, g.id)
        .filter((e) => e.inCollection && expInTab(e))
        .sort((a, b) => (a.year || 0) - (b.year || 0) || a.name.localeCompare(b.name));
    const kidsOf = (g) => [...expsOf(g), ...extrasOf(db, g.id)];
    const costs = new Map();
    const cost = (g) => (costs.has(g) ? costs.get(g) : costs.set(g, costOf(g)).get(g));
    const avg = tabOf().tiles && filterOn("total") ? tabStats().average : 0;
    const totalOk = (c) => {
      const v = view.filters.total;
      if (!v || !tabOf().tiles) return true;
      return v === "priced"
        ? c.count > 0
        : v === "none"
          ? !c.count
          : v === "over"
            ? c.total > avg
            : c.count > 0 && c.total <= avg;
    };
    let shown = games;
    if (words.length) shown = shown.filter((g) => match(g) || kidsOf(g).some(match));
    if (view.filters.status.length)
      shown = shown.filter((g) => statusList(g).some((s) => view.filters.status.includes(s.key)));
    shown = shown.filter((g) => boughtOk([g, ...kidsOf(g)], tabOf().edit ? bundlesOf(db, g.id) : []));
    if (view.filters.insert) shown = shown.filter((g) => !!modelsFor(g).length === (view.filters.insert === "yes"));
    if (filterOn("total")) shown = shown.filter((g) => totalOk(cost(g)));
    const designer = (it) => (it.designers || [])[0] || "￿";
    const byName = (a, b) => a.name.localeCompare(b.name);
    const key = {
      name: {
        name: byName,
        year: (a, b) => (a.year || 0) - (b.year || 0),
        plays: (a, b) => (a.numplays || 0) - (b.numplays || 0),
        designer: (a, b) => designer(a).localeCompare(designer(b)),
      }[view.gameSort],
      status: (a, b) => mainStatus(a).rank - mainStatus(b).rank,
      bought: (a, b) => (paidOf(a)?.date || "").localeCompare(paidOf(b)?.date || ""),
      insert: (a, b) => modelsFor(a).length - modelsFor(b).length,
      total: (a, b) => cost(a).total - cost(b).total,
    }[view.sort];
    shown.sort((a, b) => (view.desc ? -1 : 1) * (key(a, b) || byName(a, b)));

    // expansions in this status whose base game isn't in this tab (counted in the tab's total)
    const orphans =
      view.filters.insert || filterOn("total") || view.filters.status.length
        ? []
        : looseIn(ids).filter((e) => (!words.length || match(e)) && boughtOk([e], []));

    clear(chipBox, chips(games));
    info.textContent = `${shown.length} of ${games.length} games · last BGG API sync: ${fmt(db.lastApi)} · last CSV import: ${fmt(db.lastCsv)}`;
    clear(
      list,
      h(
        "div.gtable",
        headRow(games),
        shown.map((g) => {
          const kids = kidsOf(g);
          const exps = expsOf(g);
          const k = `g:${g.id}`;
          const models = modelsFor(g);
          const noPrice = tabOf().edit ? kids.filter((x) => lacksHere(x, "price")).length : 0;
          return [
            row(k, g, {
              sub: [kids.length ? `${kids.length} expansions & upgrades` : "", g.numplays ? `${g.numplays} plays` : ""],
              warn: noPrice ? `${noPrice} of its expansions & upgrades without a price` : "",
              bought: paidOf(g),
              insert: models,
              total: { game: g },
            }),
            view.open.has(k)
              ? openArea(k, g, {
                  bought: [1 + kids.length, () => boughtTab(g, kids)],
                  materials: [
                    showSleeves() ? [g, ...exps].reduce((a, x) => a + (x.sleeves || []).length, 0) : null,
                    () => materialsTab(sleeveItems(g, exps), g),
                  ],
                  insert: [models.length, () => insertTab(g)],
                  names: [null, () => namesTab(g, kids)],
                  ...(hasTotal() ? { total: [null, () => totalTab(g)] } : {}),
                })
              : null,
          ];
        }),
        orphans.length
          ? [
              h("div.gsection", "Expansions whose game is in another tab (counted in this tab's total)"),
              orphans.map((e) => {
                const k = `l:${e.id}`;
                return [
                  row(k, e, { sub: ["Expansion"], bought: paidOf(e), total: { item: e, kind: "bgg" } }),
                  view.open.has(k)
                    ? openArea(k, e, {
                        bought: [null, () => boughtTab(e, [], { game: false })],
                        materials: [null, () => materialsTab(sleeveItems(e), null)],
                        names: [null, () => namesTab(e, [], { game: false })],
                      })
                    : null,
                ];
              }),
            ]
          : null,
        !shown.length && !orphans.length ? h("div.gempty", "Nothing here.") : null,
      ),
    );
    refreshTotals();
  }

  /** Universal upgrades: your own, for no game in particular; offered to every model's upgrades. */
  function fillUniversal(match, boughtOk) {
    let ups = extrasOf(db, null).filter((x) => match(x) && boughtOk([x], []));
    const v = view.filters.total;
    if (v === "priced" || v === "none") ups = ups.filter((x) => !!itemCost(x, "extra") === (v === "priced"));
    ups.sort((a, b) => (view.desc ? -1 : 1) * a.name.localeCompare(b.name));
    clear(chipBox, chips([]));
    info.textContent =
      "Things you buy for any game: sleeves, card holders, organizers… Every model can pick them as upgrades.";
    clear(
      list,
      h(
        "div.gtable",
        headRow([]),
        ups.map((x) => {
          const k = `u:${x.id}`;
          return [
            row(k, x, {
              status: h("span.badge", "universal upgrade"),
              bought: x.paid,
              total: { item: x, kind: "extra" },
            }),
            view.open.has(k)
              ? openArea(k, x, {
                  bought: [null, () => boughtTab(x, [], { game: false })],
                  names: [null, () => namesTab(x, [], { game: false })],
                })
              : null,
          ];
        }),
        !ups.length ? h("div.gempty", "None yet.") : null,
      ),
      addExtra(null),
    );
    refreshTotals();
  }

  fill();
  loadRates(priceItems());
}
