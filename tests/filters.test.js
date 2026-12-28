// Saved sets of filters read back (core/filters.js readFilters), and what the Orders, Plays and Models pages filter by.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { emptyFilters, matcher, readFilters } from "../extension/core/filters.js";
import * as games from "../extension/features/games/filters.js";
import * as orders from "../extension/features/orders/filters.js";
import * as plays from "../extension/features/stats/filters.js";
import * as models from "../extension/features/models/filters.js";
import { withDefaults } from "../extension/app/settings.js";

const PAGES = {
  games: { ...games, labels: "features/games/games-filters" },
  orders: { ...orders, labels: "features/orders/orders-filters" },
  plays: { ...plays, labels: "features/stats/plays-filters" },
  models: { ...models, labels: "features/models/models-filters" },
};
const NOW = { today: "2026-08-31", average: 100 };
const pick = (p) => ({ pick: p, from: "", to: "" });
const range = (from, to) => ({ pick: "", from, to });
const labelsOf = (file) => JSON.parse(fs.readFileSync(new URL(`../extension/${file}.labels.json`, import.meta.url)));

/** Does a row pass a page's filters (the ones not given are off)? */
const passes = ({ FILTERS, TESTS }, filters, row) =>
  matcher({ defs: FILTERS, tests: TESTS }, { ...emptyFilters(FILTERS), ...filters }, Object.keys(FILTERS), NOW)(row);

test("every page: each filter is in one category, and everything it shows has words in both languages", () => {
  const shared = labelsOf("app/page-filters");
  for (const [page, { FILTERS, GROUPS, labels }] of Object.entries(PAGES)) {
    assert.deepEqual(GROUPS.flatMap((g) => g.filters).sort(), Object.keys(FILTERS).sort(), page);
    const own = labelsOf(labels);
    for (const lang of ["en", "pl"]) {
      for (const g of GROUPS) assert.ok(own[lang][`group_${g.id}`], `${page} ${lang} group_${g.id}`);
      for (const [id, def] of Object.entries(FILTERS)) {
        assert.ok(own[lang][`name_${id}`], `${page} ${lang} name_${id}`);
        for (const c of [...(def.picks || []), ...Object.keys(def.presets || {})])
          assert.ok(own[lang][`opt_${id}_${c}`] || shared[lang][`opt_${c}`], `${page} ${lang} opt_${id}_${c}`);
        for (const how of def.hows || []) assert.ok(shared[lang][`how_${how}`], `${lang} how_${how}`);
        // (statuses are BGG's: bgg.labels.json)
        if (id !== "status")
          for (const v of def.values || []) assert.ok(own[lang][`${id}_${v}`], `${page} ${lang} ${id}_${v}`);
      }
    }
  }
});

test("a saved set comes back as it was", () => {
  const saved = {
    bought: pick("lastYear"),
    total: range("100", ""),
    players: { n: "4", how: "best" },
    mechanic: ["Drafting"],
    status: ["own"],
  };
  assert.deepEqual(readFilters(games.FILTERS, JSON.parse(JSON.stringify(saved))), saved);
});

test("what a saved set names that's gone is left out, the rest stays", () => {
  const saved = {
    plays: range("", "3"),
    removedFilter: ["x"],
    bought: pick("lastDecade"),
    lastPlayed: range("yesterday", ""),
    status: ["own", "lent"],
    language: "Polish",
    mechanic: [],
    insert: range("1", "2"),
    rating: range("5", "11"),
    players: { n: "4", how: "perfectly" },
    total: null,
    constructor: ["x"],
  };
  assert.deepEqual(readFilters(games.FILTERS, saved), { plays: range("", "3"), status: ["own"] });
  for (const broken of [undefined, null, "x", [], { bought: 5 }])
    assert.deepEqual(readFilters(games.FILTERS, broken), {});
});

test("settings: no saved sets at first, yours kept", () => {
  assert.deepEqual(withDefaults(null).filterSets, []);
  const mine = [{ id: "fs1", page: "games", name: "Unplayed", filters: { plays: pick("never") } }];
  assert.deepEqual(withDefaults({ filterSets: mine }).filterSets, mine);
});

test("orders: date, shop, amounts, shipping, what's in them, preorders", () => {
  const order = {
    date: "2026-02-10",
    shop: "Example Shop",
    paid: 150,
    shipping: 0,
    shippingUnset: false,
    currency: "PLN",
    contents: ["game", "upgrade"],
    items: 2,
    preorder: false,
  };
  const ok = (filters, over = {}) => passes(orders, filters, { ...order, ...over });
  assert.equal(ok({ date: pick("thisYear") }), true);
  assert.equal(ok({ date: pick("thisYear") }, { date: "" }), false);
  assert.equal(ok({ date: pick("without") }, { date: "" }), true);
  assert.equal(ok({ shop: ["Example Shop", "Other"] }), true);
  assert.equal(ok({ shop: [""] }), false);
  assert.equal(ok({ shop: [""] }, { shop: "" }), true, "no shop is one to pick too");
  assert.equal(ok({ paid: pick("over") }), true);
  assert.equal(ok({ paid: pick("under") }), false);
  assert.equal(ok({ shipping: pick("free") }), true);
  assert.equal(ok({ shipping: pick("free") }, { shippingUnset: true }), false, "not set isn't free");
  assert.equal(ok({ shipping: pick("unset") }, { shippingUnset: true }), true);
  assert.equal(ok({ shipping: range("", "20") }, { shippingUnset: true }), false);
  assert.equal(ok({ contents: ["upgrade", "bundle"] }), true);
  assert.equal(ok({ contents: ["bundle"] }), false);
  assert.equal(ok({ items: range("3", "") }), false);
  assert.equal(ok({ preorder: pick("no"), currency: ["PLN"] }), true);
  assert.equal(ok({ preorder: pick("yes") }), false);
});

test("plays: game, time, place, comment, how it ended, who and how many played", () => {
  const who = [{ person: { id: "n:jan", name: "Jan" } }, { person: { id: "n:anna", name: "Anna" } }];
  const play = { gameId: "1", date: "2026-02-10", length: 60, location: "Home", comment: "", players: 2 };
  const ok = (filters, over = {}, list = who) =>
    passes(plays, filters, { play: { ...play, ...over }, result: { state: "won", kind: "versus" }, who: list });
  assert.equal(ok({ game: ["1"], place: ["Home"], result: ["won", "lost"], kind: ["versus"] }), true);
  assert.equal(ok({ game: ["2"] }), false);
  assert.equal(ok({ time: range("", "45") }), false);
  assert.equal(ok({ time: range("", "45") }, { length: 0 }), false, "no time isn't a short one");
  assert.equal(ok({ time: pick("without") }, { length: 0 }), true);
  assert.equal(ok({ comment: pick("without") }), true);
  assert.equal(ok({ players: ["n:jan", "n:anna"] }), true);
  assert.equal(ok({ players: ["n:jan", "n:ewa"] }), false, "all of them, not any");
  assert.equal(ok({ count: range("2", "2") }), true);
  assert.equal(ok({ count: range("4", "") }, { players: 4 }, []), true, "only a number of players was logged");
});

test("models: where they are, changes, dates, numbers, the game", () => {
  const model = (sites, over = {}) => ({
    on: (site) => sites.includes(site),
    changed: false,
    outdated: false,
    published: "2025-03-01",
    siteUpdated: "2025-12-01",
    downloads: 40,
    likes: 3,
    makes: 0,
    game: "Heat",
    ...over,
  });
  const ok = (filters, m) => passes(models, filters, m);
  assert.equal(ok({ site: pick("onlyPrintables") }, model(["printables", "forum"])), true);
  assert.equal(ok({ site: pick("onlyPrintables") }, model(["printables", "makerworld"])), false);
  assert.equal(ok({ site: pick("notForum") }, model(["makerworld"])), true);
  assert.equal(ok({ site: pick("none") }, model([])), true);
  assert.equal(ok({ changed: pick("yes") }, model([], { changed: true })), true);
  assert.equal(ok({ outdated: pick("no") }, model([], { outdated: true })), false);
  assert.equal(ok({ published: pick("lastYear"), siteUpdated: pick("not6") }, model([])), true);
  assert.equal(ok({ siteUpdated: pick("not6") }, model([], { siteUpdated: "" })), false, "never on a site");
  assert.equal(ok({ downloads: range("", "50") }, model([])), true);
  assert.equal(ok({ downloads: range("", "50") }, model([], { downloads: null })), false, "no numbers yet");
  assert.equal(ok({ game: ["Heat"], makes: range("0", "0") }, model([])), true);
});
