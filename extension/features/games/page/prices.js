// Games page · Prices: the cost tiles, each row's total, an item's price / date / order cells, NBP rates, and what a
// game's total is made of (the open game's Total tab).
// A part of renderGames() (games-page.js): it gets the page's shared state and functions in `page`.
import { h, clear } from "../../../core/ui/dom.js";
import { state, priceConverter, ensureRates } from "../../../app/state.js";
import { extrasOf, expansionsOf } from "../bgg.js";
import { gameCost, costStats, formatMoney, priced, effectivePrice, bundlesOf } from "../costs.js";
import { shippingShare } from "../../orders/data.js";
import { tabOf, view, niceDate } from "./view.js";

export function pricesPart(page) {
  const { all, db } = page;
  const expInTab = (...a) => page.expInTab(...a);
  const kindOf = (...a) => page.kindOf(...a);
  const looseIn = (...a) => page.looseIn(...a);
  const materials = (...a) => page.materials(...a);
  const showShipping = (...a) => page.showShipping(...a);

  /* ---------- prices ---------- */
  // each price is converted with the NBP rate of its purchase date (fetched once per date, rates.json);
  // until a rate is known the Settings rate is used and the amount is marked "≈"
  const currencies = () => [...new Set([...(state.settings.currencies || ["PLN"]), view.currency])];
  /** row key -> [the element showing its total, what it totals: a game, or one item (loose / universal)] */
  const totals = new Map();
  /** item -> the element under its price showing it in the page currency */
  const converted = new Map();
  const tiles = h("div.stat-tiles");
  const rateNote = h("span.small.muted");
  const approx = (exact) => (exact ? "" : "≈ ");
  const costOf = (g) =>
    gameCost(db, g, view.currency, priceConverter(), materials(), expInTab, { shipping: showShipping() });

  /** One item on its own (an expansion whose game is in another tab, a universal upgrade): its price + shipping. */
  function itemCost(it, kind) {
    const conv = priceConverter();
    if (!priced(it.paid)) return null;
    const r = conv(effectivePrice(it.paid).total, it.paid.currency, view.currency, it.paid.date);
    const sh = showShipping() && shippingShare(db, kind, it.id);
    const s = sh ? conv(sh.amount, sh.currency, view.currency, sh.date) : { value: 0, exact: true };
    return { total: r.value + s.value, exact: r.exact && s.exact };
  }

  function refreshTotals() {
    const conv = priceConverter();
    for (const [, [el, what]] of totals) {
      if (!tabOf().tiles) {
        clear(el); // wishlist / other: nothing bought
        continue;
      }
      const c = what.game ? costOf(what.game) : itemCost(what.item, what.kind);
      clear(
        el,
        c && (c.count ?? 1)
          ? h(
              "strong.num",
              { title: what.game ? "The game with its expansions, upgrades, sleeves and insert" : "" },
              `${approx(c.exact)}${formatMoney(c.total, view.currency)}`,
            )
          : h("span.small.muted", "no prices yet"),
      );
    }
    for (const [it, el] of converted) {
      const p = it.paid;
      const cur = (p?.currency || "PLN").toUpperCase();
      if (!priced(p) || cur === view.currency) {
        clear(el);
        continue;
      }
      const r = conv(effectivePrice(p).total, p.currency, view.currency, p.date);
      const eff = p.date ? state.rates?.asked?.[p.date] : "";
      clear(
        el,
        `${approx(r.exact)}${formatMoney(r.value, view.currency)}`,
        h("span.muted", r.exact ? ` (NBP rate of ${eff || p.date || "today"})` : " (Settings rate)"),
      );
    }
    tiles.hidden = !tabOf().tiles;
    if (tabOf().universal) {
      const ups = extrasOf(db, null);
      const costs = ups.map((x) => ({ x, c: itemCost(x, "extra") })).filter((c) => c.c);
      const total = costs.reduce((a, c) => a + c.c.total, 0);
      const top = costs.reduce((b, c) => (!b || c.c.total > b.c.total ? c : b), null);
      clear(
        tiles,
        tile("Most expensive", top ? formatMoney(top.c.total, view.currency) : "–", top ? top.x.name : ""),
        tile(
          "Average",
          costs.length ? formatMoney(total / costs.length, view.currency) : "–",
          `of ${costs.length} with a price`,
        ),
        tile("Total", formatMoney(total, view.currency), `${ups.length} universal upgrades`),
      );
      return;
    }
    const st = tabStats();
    clear(
      tiles,
      tile(
        "Most expensive game",
        st.top ? formatMoney(st.top.total, view.currency) : "–",
        st.top ? st.top.game.name : "with its expansions and upgrades",
      ),
      tile(
        "Average game",
        st.priced ? formatMoney(st.average, view.currency) : "–",
        `of ${st.priced} games with a price`,
      ),
      tile(
        "Total",
        formatMoney(st.total, view.currency),
        `${st.games} games${st.loose ? ` + ${st.loose} expansions of games in other tabs` : " in this tab"}`,
      ),
    );
  }
  const tile = (k, v, s) => h("div.stat", h("div.k", k), h("div.v", v), h("div.s", s));
  /** The tab's cost figures (the tiles, the Total filter's average, the open game's rank). */
  function tabStats() {
    const games = all.filter((it) => it.type !== "expansion" && tabOf().test(it));
    const st = costStats(db, games, view.currency, priceConverter(), materials(), {
      expansionFilter: expInTab,
      loose: looseIn(new Set(games.map((g) => g.id))),
      shipping: showShipping(),
    });
    return { ...st, games: games.length };
  }

  /** Fetch the NBP rates the shown prices need (purchase dates not in rates.json yet), then refresh. */
  async function loadRates(items) {
    const dates = items
      .filter((it) => priced(it.paid) && (it.paid.currency || "PLN").toUpperCase() !== "PLN")
      .map((it) => it.paid.date)
      .filter(Boolean);
    if (!state.settings.autoRates) return;
    try {
      rateNote.textContent = "Checking exchange rates…";
      const n = await ensureRates(dates);
      rateNote.textContent = n ? `Fetched NBP rates (${n} request${n === 1 ? "" : "s"})` : "";
      if (n) refreshTotals();
    } catch (e) {
      rateNote.textContent = `NBP rates unavailable (${e.message}) – using the Settings rates`;
    }
  }

  /** An item's kind in orders ("bgg" | "extra" | "bundle"). */
  const orderKind = (it) => (db.bundles?.[it.id] === it ? "bundle" : kindOf(it));

  /**
   * What you paid (read-only: prices, dates and links belong to orders, edited on the Orders page): the amount and,
   * in another currency, the amount in the page's. Without a price: "+ add to an order…" (a new order with it).
   */
  function priceCell(it) {
    const p = it.paid;
    if (!priced(p))
      return tabOf().edit
        ? h(
            "a.small",
            {
              href: `#/orders?add=${encodeURIComponent(`${orderKind(it)}:${it.id}`)}`,
              title: "Its price, date and link are saved with the order it was bought in: a new order with it",
            },
            "+ add to an order…",
          )
        : h("span.muted", "–");
    const conv = h("div.small.muted.conv");
    converted.set(it, conv);
    return [h("strong.num", formatMoney(effectivePrice(p).total, (p.currency || "PLN").toUpperCase())), conv];
  }
  /** When it was bought (or a warning when it has a price but no date). */
  const dateCell = (it) =>
    it.paid?.date ? h("span.num", niceDate(it.paid.date)) : priced(it.paid) ? h("span.badge.warn", "no date") : null;
  /** Its order on the Orders page and the shop's page. */
  function orderCell(it) {
    const p = it.paid;
    const order = p?.orderId && db.orders?.[p.orderId];
    return [
      order
        ? h(
            "a",
            {
              href: `#/orders?open=${encodeURIComponent(order.id)}`,
              title: "Its order on the Orders page: edit the price, date, link and shipping there",
            },
            order.name || order.shop || "Order",
          )
        : null,
      p?.url
        ? [order ? " · " : "", h("a", { href: p.url, target: "_blank", rel: "noopener", title: p.url }, "shop")]
        : null,
    ];
  }

  /**
   * What a game's total is made of (its Total tab): the parts by kind, the discounts already taken off the prices,
   * the shipping counted, and how it compares with the tab.
   */
  function breakdown(g) {
    const c = costOf(g);
    const conv = priceConverter();
    const exps = expansionsOf(db, g.id).filter((e) => e.inCollection && expInTab(e));
    const bought = [
      [g, "bgg"],
      ...exps.map((e) => [e, "bgg"]),
      ...extrasOf(db, g.id).map((x) => [x, "extra"]),
      ...bundlesOf(db, g.id).map((b) => [b, "bundle"]),
    ].filter(([it]) => priced(it.paid));
    const sum = (f) => bought.reduce((a, x) => a + f(...x), 0);
    const inCur = (amount, it) => conv(amount, it.paid.currency, view.currency, it.paid.date).value;
    const discount = sum((it) => inCur(effectivePrice(it.paid).discount, it));
    const shipping = showShipping()
      ? sum((it, kind) => {
          const sh = shippingShare(db, kind, it.id);
          return sh ? conv(sh.amount, sh.currency, view.currency, sh.date).value : 0;
        })
      : 0;
    const st = tabStats();
    const ranked = all
      .filter((it) => it.type !== "expansion" && tabOf().test(it))
      .map((x) => (x === g ? c.total : costOf(x).total))
      .filter((t) => t > 0)
      .sort((a, b) => b - a);
    return {
      ...c,
      discount,
      shipping,
      average: st.priced ? st.average : 0,
      rank: c.total > 0 ? ranked.indexOf(c.total) + 1 : 0,
      ranked: ranked.length,
    };
  }

  return {
    currencies,
    totals,
    converted,
    tiles,
    rateNote,
    approx,
    costOf,
    itemCost,
    refreshTotals,
    tabStats,
    loadRates,
    priceCell,
    dateCell,
    orderCell,
    breakdown,
  };
}
