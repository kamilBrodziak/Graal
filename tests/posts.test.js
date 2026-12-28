// Posts (extension/features/posts): a month's and a year's summary, the want to buy post – what goes in, and how each
// place gets it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { partsOf, periodBefore, periods, usualPeriod, periodName } from "../extension/features/posts/period.js";
import { boughtIn, waitingFor, playedIn, wanted } from "../extension/features/posts/figures.js";
import { periodScope, wantScope } from "../extension/features/posts/scope.js";
import { renderPost, toBgg } from "../extension/features/posts/render.js";
import { defaultPostTemplate, POST_KINDS } from "../extension/features/posts/defaults.js";
import { sampleScope } from "../extension/features/posts/samples.js";
import { parse } from "../extension/features/templates/engine/syntax.js";
import { fill } from "../extension/features/templates/engine/fill.js";

const now = new Date("2026-12-28T12:00");
const item = (id, name, status, more = {}) => ({ id, name, type: "game", inCollection: true, status, ...more });
const on = (date, price = 100) => ({ paid: { date, price, currency: "PLN" } });
const db = (...items) => ({ items: Object.fromEntries(items.map((it) => [it.id, it])), extras: {}, bundles: {} });
const opts = { lang: "en", site: "forum" };

test("periods: the one before, the usual one, the list down to the first date", () => {
  assert.equal(periodBefore("2026-01"), "2025-12");
  assert.equal(periodBefore("2026"), "2025");
  assert.equal(usualPeriod("month", now), "2026-11");
  assert.equal(usualPeriod("year", now), "2026");
  assert.equal(usualPeriod("year", new Date("2027-01-10T12:00")), "2026");
  assert.deepEqual(periods("year", ["2024-05-01", ""], now), ["2027", "2026", "2025", "2024"]);
  assert.deepEqual(periods("month", ["2026-10-03"], now), ["2026-12", "2026-11", "2026-10"]);
  assert.equal(periodName("2026-03", "pl"), "marzec 2026");
});

test("what you're waiting for is a part of this year's and the next year's post only", () => {
  assert.deepEqual(partsOf("year", "2027", now), ["waiting"]);
  assert.ok(partsOf("year", "2026", now).includes("waiting"));
  assert.ok(!partsOf("year", "2025", now).includes("waiting"));
  assert.ok(!partsOf("month", "2026-12", now).includes("waiting"));
});

test("bought: a game not owned yet is a preorder; one sold since or taken off the collection isn't", () => {
  const d = db(
    item("1", "Here", { own: true }, on("2026-03-01")),
    item("2", "Coming", { preordered: true }, on("2026-03-02")),
    item("3", "Ordered", {}, on("2026-03-03")),
    item("4", "Gone", { prevowned: true }, on("2026-03-04")),
    item("5", "Taken off", {}, { inCollection: false, ...on("2026-03-05") }),
    item("6", "Other month", { own: true }, on("2026-04-01")),
  );
  d.extras.x = { id: "x", baseId: "2", name: "Add-on", kind: "upgrade", ...on("2026-03-02") };
  const { things } = boughtIn(d, "2026-03", []);
  assert.deepEqual(
    things.filter((t) => t.preorder).map((t) => t.name),
    ["Add-on", "Coming", "Ordered"],
  );
  assert.equal(things.length, 6);
  assert.deepEqual(
    waitingFor(d).map((t) => t.name),
    ["Add-on", "Coming", "Ordered"],
  );
  // Orders & prices off: what you paid isn't known
  assert.deepEqual(
    waitingFor(d, false).map((t) => t.name),
    ["Add-on", "Coming"],
  );
});

test("a bundle's items are bought on its date, its price only in the total", () => {
  const d = db(item("1", "One", { own: true }), item("2", "Two", { own: true }));
  d.bundles.b = {
    id: "b",
    baseId: "1",
    name: "Pledge",
    items: [
      { kind: "bgg", id: "1" },
      { kind: "bgg", id: "2" },
    ],
    ...on("2026-05-05", 300),
  };
  const r = boughtIn(d, "2026", [{ key: "bundle:b", date: "2026-05-05", amount: 300 }]);
  assert.deepEqual(
    r.things.map((t) => [t.name, t.amount]),
    [
      ["One", null],
      ["Two", null],
    ],
  );
  assert.equal(r.total, 300);
});

test("played: counts, new games by their first play ever, the busiest month", () => {
  const p = (gameId, date, quantity = 1) => ({ gameId, name: `G${gameId}`, date, quantity, length: 60, won: null });
  const r = playedIn(
    [p("1", "2025-02-01"), p("1", "2026-02-01"), p("2", "2026-03-01", 3), p("2", "2026-03-09")],
    "2026",
  );
  assert.equal(r.count, 5);
  assert.equal(r.before, 1);
  assert.equal(r.busiest, "2026-03");
  assert.deepEqual(
    r.newGames.map((g) => g.name),
    ["G2"],
  );
  assert.equal(r.games[0].count, 4);
});

test("want to buy: by priority, without what you have, had, preordered or don't want", () => {
  const wish = (n, wishlistComment = "") => ({ copies: [{ wishlistPriority: n, wishlistComment }] });
  const d = db(
    item("1", "Like", { wishlist: true }, wish(3)),
    item("2", "Must", { wishlist: true }, wish(1, "any\nedition")),
    item("3", "Never", { wishlist: true }, wish(5)),
    item("4", "Buy", { wanttobuy: true }),
    item("5", "Mine", { wishlist: true, own: true }, wish(1)),
    item("6", "Coming", { wishlist: true, preordered: true }, wish(1)),
    item("7", "Unranked", { wishlist: true }),
  );
  assert.deepEqual(
    wanted(d).map((g) => [g.id, g.items.map((x) => x.name).join()]),
    [
      ["buy", "Buy"],
      ["1", "Must"],
      ["3", "Like"],
      ["other", "Unranked"],
    ],
  );
  assert.equal(wantScope({ db: d }, opts).wants[1].note, "any edition");
  // the private comment never leaves
  d.items[2].copies[0].privateComment = "SECRET";
  assert.ok(!JSON.stringify(wantScope({ db: d }, opts)).includes("SECRET"));
});

test("a part not ticked leaves nothing in the post; prices only when asked for", () => {
  const data = {
    db: db(item("1", "Here", { own: true }, on("2026-03-01"))),
    purchases: [{ key: "bgg:1", date: "2026-03-01", amount: 100 }],
    offers: [{ game: "Old", items: [], price: { currency: "PLN" }, sales: [{ at: "2026-03-09", amount: 50 }] }],
    plays: [{ gameId: "9", name: "Tabled", date: "2026-03-02", quantity: 1 }],
  };
  const write = (parts, prices) =>
    renderPost(defaultPostTemplate("month"), periodScope(data, { period: "2026-03", parts, prices }, opts), {
      place: "forum",
      lang: "en",
    });
  const all = write(["bought", "sold", "played"], false);
  for (const name of ["Here", "Old", "Tabled"]) assert.ok(all.text.includes(name), name);
  assert.ok(!/PLN|100|50/.test(all.text), all.text);
  assert.ok(/PLN\s100/.test(write(["bought"], true).text));
  const sold = write(["sold"], false);
  assert.equal(sold.title, "March 2026 in board games: sold");
  assert.ok(!sold.text.includes("Here") && !sold.text.includes("Tabled"));
  assert.equal(write([], false).text, "");
  // ticked, but nothing sold: not in the title either
  assert.equal(
    renderPost(
      defaultPostTemplate("month"),
      periodScope({ ...data, offers: [] }, { period: "2026-03", parts: ["bought", "sold"] }, opts),
      { place: "forum", lang: "en" },
    ).title,
    "March 2026 in board games: bought",
  );
});

test("each place gets its own format: BBCode, plain text without BGG addresses, BGG's markup", () => {
  for (const kind of POST_KINDS)
    for (const lang of ["en", "pl"]) {
      const at = (place) =>
        renderPost(defaultPostTemplate(kind), sampleScope(kind, { lang, site: place }), { place, lang });
      assert.match(at("forum").text, /\[url=https:\/\/boardgamegeek\.com\/boardgame\/\d+\]/);
      assert.doesNotMatch(at("facebook").text, /https?:|\[\/?\w+\]/);
      assert.match(at("bgg").text, /• \[thing=\d+\][^[]+\[\/thing\]/);
      assert.doesNotMatch(at("bgg").text, /\[\/?(list|\*|h|url)/);
      for (const p of ["forum", "facebook", "bgg"]) assert.doesNotMatch(at(p).title + at(p).text, /\{\{|undefined/);
    }
});

test("BGG: lists in lists, other links, and no < (BGG drops the text after it)", () => {
  const nodes = fill(parse("[list][*]A <3[list][*]B[/list][/list][url=https://example.com]x[/url] [s]old[/s]"), {});
  assert.equal(toBgg(nodes), "• A ‹3\n    – B\n[url=https://example.com]x[/url] old");
});
