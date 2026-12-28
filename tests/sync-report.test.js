// What Sync's dialog lists when a step is opened: games and plays changed on BGG, a model's counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyDb, mergeCollection } from "../extension/features/games/bgg.js";
import { mergePlays } from "../extension/features/games/plays.js";
import { collectionBefore, collectionRows, playRows } from "../extension/features/games/sync-report.js";
import { refreshBgg, importBggCsv } from "../extension/features/games/collection.js";
import { applyStats, countChanges } from "../extension/features/models/stats.js";

const entry = (id, name, status, more = {}) => ({ id, collid: `c${id}`, name, type: "game", status, ...more });
const sync = (db, items, opts) => {
  const before = collectionBefore(db);
  mergeCollection(db, items, "api", opts);
  return collectionRows(before, db, items);
};

test("collection rows: new, changed (status and fields), gone, back, unchanged", () => {
  const db = emptyDb();
  const paid = { price: 100, currency: "PLN", date: "2026-01-01" };
  const first = [
    entry("1", "Alpha", { wishlist: true }),
    entry("2", "Beta", { own: true }, { rating: 7, paid }),
    entry("3", "Gamma", { own: true }),
    entry("4", "Delta", { own: true }, { paid, edition: { id: "9", name: "Polish", year: 2020, box: { w: 1 } } }),
  ];
  assert.deepEqual(
    sync(db, first).map((r) => [r.type, r.game.name, r.to]),
    [
      ["gameAdded", "Alpha", ["wishlist"]],
      ["gameAdded", "Beta", ["own"]],
      ["gameAdded", "Delta", ["own"]],
      ["gameAdded", "Gamma", ["own"]],
    ],
  );
  const rows = sync(db, [
    entry("1", "Alpha", { own: true }),
    entry("2", "Beta", { own: true }, { rating: 8, paid: { ...paid, price: 90 } }),
    // a CSV's edition has no box and no id: the same edition
    entry("4", "Delta", { own: true }, { paid, edition: { id: "", name: "Polish", year: 2020, box: null } }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.type, r.game?.name ?? r.names, r.from ?? null, r.to ?? null, r.fields ?? null]),
    [
      ["gameChanged", "Alpha", ["wishlist"], ["own"], []],
      ["gameChanged", "Beta", null, null, ["paid", "rating"]],
      ["gameRemoved", "Gamma", null, null, null],
      ["gamesSame", ["Delta"], null, null, null],
    ],
  );
  assert.equal(sync(db, [entry("3", "Gamma", { own: true })], { partial: true })[0].type, "gameBack");
});

test("collection rows: a second copy, one copy's status", () => {
  const db = emptyDb();
  const a = entry("1", "Alpha", { own: true });
  const b = { ...a, collid: "c1b" };
  sync(db, [a]);
  assert.deepEqual(sync(db, [a, b])[0].fields, ["copyAdded"]);
  assert.deepEqual(sync(db, [a, { ...b, status: {} }])[0].fields, ["status"]);
  assert.deepEqual(sync(db, [a])[0].fields, ["copyRemoved"]);
});

test("play rows: per game, new, edited and deleted plays by date", () => {
  const db = emptyDb();
  db.items["1"] = { id: "1", name: "Alpha", type: "game" };
  const play = (id, gameId, date, more = {}) => ({ id, gameId, name: `Game ${gameId}`, date, quantity: 1, ...more });
  mergePlays(db, {
    plays: [play("a", "1", "2026-01-01"), play("b", "1", "2026-01-02"), play("c", "2", "2026-01-03")],
    total: 3,
    complete: true,
  });
  const before = db.plays.items;
  mergePlays(db, {
    plays: [
      play("b", "1", "2026-01-02", { length: 60 }),
      play("c", "2", "2026-01-03"),
      play("d", "1", "2026-02-01", { quantity: 2 }),
    ],
    total: 3,
    complete: true,
  });
  const rows = playRows(before, db);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].game.name, "Alpha");
  assert.deepEqual(
    [rows[0].added, rows[0].changed, rows[0].removed],
    [["2026-02-01", "2026-02-01"], ["2026-01-02"], ["2026-01-01"]],
  );
});

test("play rows: a play kept before its players were read isn't edited by reading them", () => {
  const old = { id: "a", gameId: "1", name: "Alpha", date: "2026-01-01", quantity: 1, length: 60 };
  const full = {
    ...old,
    noWinStats: false,
    comment: "Fun",
    who: [{ name: "Anna", username: "", win: true, new: false }],
  };
  const db = { ...emptyDb(), plays: { items: { a: full } } };
  assert.deepEqual(playRows({ a: old }, db), []);
  assert.equal(playRows({ a: { ...old, length: 30 } }, db)[0].changed.length, 1);
  assert.equal(playRows({ a: { ...full, comment: "" } }, db)[0].changed.length, 1);
});

test("a sync gives its rows with the summary line; plays that fail and nothing changed too", async (t) => {
  const wait = globalThis.setTimeout;
  t.mock.method(globalThis, "setTimeout", (fn) => wait(fn, 0)); // the pauses between BGG requests
  let status = 'own="1"';
  let playsOk = true;
  t.mock.method(globalThis, "fetch", async (url) => {
    const u = String(url);
    let text = "<items></items>";
    if (u.includes("excludesubtype"))
      text = `<items><item objecttype="thing" objectid="1" subtype="boardgame" collid="5"><name>Alpha</name><status ${status}/></item></items>`;
    else if (u.includes("/thing"))
      text = `<items><item type="boardgame" id="1"><name type="primary" value="Alpha"/></item></items>`;
    else if (u.includes("/plays")) {
      if (!playsOk) return new Response("", { status: 500 });
      text = `<plays total="1"><play id="7" date="2026-03-01" quantity="1"><item name="Alpha" objectid="1"/></play></plays>`;
    }
    return new Response(text);
  });
  const state = { bgg: emptyDb(), settings: { bggUsername: "someone" } };
  const app = { state, bggToken: async () => "tok", saveBgg: async () => {} };
  let r = await refreshBgg(app);
  assert.match(r.text, /^BGG: 1 new/);
  assert.deepEqual(
    r.rows.map((x) => x.type),
    ["gameAdded", "plays", "details"],
  );
  status = 'prevowned="1"';
  playsOk = false;
  r = await refreshBgg(app);
  assert.deepEqual(
    r.rows.map((x) => [x.type, x.kind]),
    [
      ["gameChanged", "ok"],
      ["playsFailed", "failed"],
    ],
  );
  const csv = new File(["objectname,objectid,collid,prevowned\nAlpha,1,5,1\n"], "c.csv");
  r = await importBggCsv(app, csv);
  assert.match(r.text, /^CSV import/);
  assert.deepEqual(
    r.rows.map((x) => x.type),
    ["gamesSame"],
  );
});

test("a model's counts changed by a Sync, per site it read", () => {
  const m = { id: "a", published: { printables: { id: "1", url: "x" }, makerworld: { id: "2", url: "y" } } };
  const read = (at, downloads, likes) =>
    applyStats([m], [{ site: "printables", id: "1", stats: { downloads, likes } }], at);
  read("t1", 10, 3);
  assert.deepEqual(countChanges(m, "t1"), [{ site: "printables", counts: null }]);
  read("t2", 15, 3);
  assert.deepEqual(countChanges(m, "t2"), [{ site: "printables", counts: { downloads: 5 } }]);
  read("t3", 15, 3);
  assert.deepEqual(countChanges(m, "t3"), []);
});
