// Card counts (features/games/cards.js): sizes, the sleeves that fit, how much is sleeved, a BGG page's reading matched
// with your items, which pages to open; and what the reader left for the app (cards-sync.js).
import test from "node:test";
import assert from "node:assert/strict";
import {
  cardGroups,
  cardSize,
  cardsUrl,
  matchReading,
  newSleeveRow,
  pageGap,
  pagesToRead,
  setCards,
  sizeText,
  sleevedRows,
  sleevedState,
  sleeveFor,
  typedCards,
} from "../extension/features/games/cards.js";
import { DEFAULT_SLEEVES } from "../extension/features/games/costs.js";
import { applyCards } from "../extension/features/games/cards-sync.js";

const TODAY = "2026-12-29";
const cards = (...sets) => ({
  at: TODAY,
  from: "bgg",
  sets: sets.map(([size, count, skip]) => ({ size, count, ...(skip ? { skip } : {}) })),
});
const best = (size) => sleeveFor(size, DEFAULT_SLEEVES)?.size;

test("a size however it's written", () => {
  assert.equal(cardSize("57 x 87"), "57x87");
  assert.equal(cardSize("63,5×88 mm"), "63.5x88");
  for (const same of ["63x48", "48x63", "63 x 48", "48 x 63"]) assert.equal(cardSize(same), "48x63");
  assert.equal(cardSize("cards"), "");
  // one saved the other way round before: shown and matched the same, "don't sleeve" kept
  const it = { cards: cards(["63x48", 5, true]) };
  setCards(it, cards(["48x63", 5]));
  assert.deepEqual([sizeText("63x48"), it.cards.sets], ["48 × 63", [{ size: "48x63", count: 5, skip: true }]]);
});

test("the suggested sleeve is never smaller than the card, and closest on the longer side", () => {
  assert.equal(best("63.5x88"), "63.5x88");
  assert.equal(best("44x67"), "44x68");
  // 56x87 is a millimetre too narrow
  assert.equal(best("57x87"), "58x88");
  // a card lying down
  assert.equal(best("88x63"), "63.5x88");
  const two = [
    { id: "tall", size: "60x95" },
    { id: "wide", size: "80x90" },
  ];
  assert.equal(sleeveFor("60x89", two).id, "wide");
  assert.equal(best("150x120"), undefined);
});

test("how much of a game with its expansions is sleeved", () => {
  const all = { cards: cards(["57x87", 100]), sleeves: [{ productId: "x", count: 100 }] };
  const bare = { cards: cards(["57x87", 20]) };
  const none = { cards: cards() };
  assert.equal(sleevedState([all, none]), "full");
  assert.equal(sleevedState([all, bare]), "partly");
  // more sleeves than one item needs don't make up for another
  assert.equal(sleevedState([{ ...all, sleeves: [{ productId: "x", count: 500 }] }, bare]), "partly");
  assert.equal(sleevedState([bare, {}]), "none");
  assert.equal(sleevedState([none]), "noCards");
  assert.equal(sleevedState([none, {}]), "unknown");
  assert.equal(sleevedState([all, {}]), "partly");
  assert.equal(sleevedState([{ sleeves: [{ productId: "x", count: 60 }] }]), "full");
  assert.equal(sleevedState([{ cards: cards(["150x120", 1, true]) }]), "noCards");
});

test("marked as sleeved: a row per product, the ones there kept and filled up, skipped sizes left out", () => {
  const it = {
    cards: cards(["57x87", 100], ["58x88", 5], ["44x67", 30], ["150x120", 1, true]),
    sleeves: [{ productId: "sloyca-58x88", count: 40 }],
  };
  assert.deepEqual(sleevedRows(it, DEFAULT_SLEEVES), [
    { productId: "sloyca-58x88", count: 105 },
    { productId: "sloyca-44x68", count: 30 },
  ]);
  // another sleeve you chose for that size stays
  const own = { cards: cards(["63.5x88", 50]), sleeves: [{ productId: "sloyca-66x91", count: null }] };
  assert.deepEqual(sleevedRows(own, DEFAULT_SLEEVES), [{ productId: "sloyca-66x91", count: 50 }]);
  // too big for every product: you pick it
  assert.deepEqual(sleevedRows({ cards: cards(["200x300", 4]) }, DEFAULT_SLEEVES), [{ productId: "", count: 4 }]);
});

test("a new sleeve row is for the next card size without sleeves", () => {
  const it = { cards: cards(["57x87", 100], ["44x67", 30]), sleeves: [{ productId: "sloyca-58x88", count: 100 }] };
  assert.deepEqual(newSleeveRow(it, DEFAULT_SLEEVES), { productId: "sloyca-44x68", count: 30 });
  assert.deepEqual(newSleeveRow({}, DEFAULT_SLEEVES), { productId: DEFAULT_SLEEVES[0].id, count: null });
});

const READING = {
  state: "cards",
  set: "First edition",
  items: [
    { name: "Example Game", id: "1" },
    { name: "Example Game: Big Box", id: "2" },
    { name: "Example Game: Promo" },
    { name: "Example Game: Fan Pack", note: "Print and play" },
  ],
  totals: [
    {
      size: "57 x 87",
      name: "Birds",
      rows: [
        { name: "Example Game", count: 222, note: "Including 19 cards for solo play" },
        { name: "Example Game: Big Box", count: 90 },
        { name: "Example Game: Promo", count: 1 },
        { name: "Example Game: Fan Pack", count: 25 },
      ],
    },
    { size: "150 x 120", name: "", rows: [{ name: "Example Game", count: 1 }] },
  ],
};

test("a page's cards go to the items you have: by id, else by name; the rest is there to pick", () => {
  const items = [
    { id: "1", name: "Example Game", want: true },
    // renamed on BGG since
    { id: "2", name: "Example Game – Big Box Expansion", want: true },
    { id: "3", name: "Example game: PROMO", want: false },
    { id: "9", name: "Example Game: Lost Cards", want: true },
  ];
  const r = matchReading(READING, { id: "1", items }, TODAY);
  assert.deepEqual(r.found["1"], {
    at: TODAY,
    from: "bgg",
    set: "First edition",
    sets: [
      { size: "57x87", count: 222, name: "Birds", note: "Including 19 cards for solo play" },
      { size: "120x150", count: 1 },
    ],
  });
  assert.equal(r.found["2"].sets[0].count, 90);
  assert.equal(r.found["2"].set, undefined);
  // it has its cards already
  assert.equal(r.found["3"], undefined);
  assert.deepEqual(
    r.missing.map((x) => x.id),
    ["9"],
  );
  assert.deepEqual(
    r.others.map((x) => [x.name, x.cards.note]),
    [["Example Game: Fan Pack", "Print and play"]],
  );
});

test("a page without cards: everything looked for is missing", () => {
  const r = matchReading(
    { state: "none", items: [], totals: [] },
    { id: "1", items: [{ id: "1", name: "A", want: true }] },
    TODAY,
  );
  assert.deepEqual([r.found, r.missing.length, r.others], [{}, 1, []]);
});

test("the game's page opens when one expansion isn't counted, and looks only for that one", () => {
  const game = { id: "1", name: "A", type: "game", cards: cards(["57x87", 10]) };
  const old = { id: "2", name: "A: Old", type: "expansion", cards: typedCards([], TODAY) };
  const added = { id: "3", name: "A: New", type: "expansion" };
  const done = { page: game, items: [game, old] };
  assert.deepEqual(pagesToRead([done]), []);
  const [p] = pagesToRead([{ page: game, items: [game, old, added] }]);
  assert.equal(cardsUrl(p), "https://boardgamegeek.com/boardgame/1/cards/sleeves");
  assert.deepEqual(
    p.items.map((x) => x.want),
    [false, false, true],
  );
  // what's counted goes along, to compare with the page; nothing uncounted: only when checked again
  assert.equal(p.items[1].saved, old.cards);
  const all = { page: old, items: [old] };
  assert.equal(pagesToRead([all]).length, 0);
  assert.equal(pagesToRead([all], { again: true }).length, 1);
});

test("checked again: the games not checked for the longest first, the skipped ones last", () => {
  const g = (id, at, checked) => {
    const it = { id, name: id, cards: { ...cards(["57x87", 1]), at, ...(checked ? { checked } : {}) } };
    return { page: it, items: [it] };
  };
  const groups = [g("a", "2026-01-01", "2026-12-01"), g("b", "2026-03-01"), g("c", "2026-02-01"), g("d", "2026-01-01")];
  const ids = (opts) => pagesToRead(groups, opts).map((p) => p.id);
  assert.deepEqual(ids({ again: true }), ["d", "c", "b", "a"]);
  assert.deepEqual(ids({ again: true, later: ["d"] }), ["c", "b", "a", "d"]);
});

test("what's counted against the page: the same, different, not there", () => {
  const item = (id, saved) => ({ id, name: `Game ${id}`, want: !saved, ...(saved ? { saved } : {}) });
  const row = (id, count) => ({ name: `Game ${id}`, count });
  const reading = {
    state: "ready",
    items: [],
    totals: [
      { size: "57 x 87", rows: [row("1", 10), row("2", 12), row("5", 3), row("6", 4)] },
      { size: "57 x 87", name: "Boards", rows: [row("1", 5)] },
    ],
  };
  const items = [
    // split and turned otherwise, one size not sleeved: still the same cards
    item("1", cards(["87x57", 15, true])),
    item("2", cards(["57x87", 11])),
    item("3", cards(["57x87", 9])),
    item("4", typedCards([], TODAY)),
    item("5", typedCards([], TODAY)),
    item("6"),
    item("7"),
  ];
  const r = matchReading(reading, { id: "1", items }, TODAY);
  const ids = (list) => list.map((x) => x.id);
  assert.deepEqual(ids(r.same), ["1"]);
  assert.deepEqual(
    r.changed.map((c) => [c.item.id, c.cards.sets[0].count]),
    [
      ["2", 12],
      ["5", 3],
    ],
  );
  assert.deepEqual(ids(r.gone), ["3", "4"]);
  assert.deepEqual([Object.keys(r.found), ids(r.missing)], [["6"], ["7"]]);
});

test("games skipped last time come last", () => {
  const g = (id) => ({ page: { id, name: id }, items: [{ id, name: id }] });
  assert.deepEqual(
    pagesToRead([g("1"), g("2"), g("3")], { later: ["1"] }).map((p) => p.id),
    ["2", "3", "1"],
  );
});

test("cards typed by hand; counted again, a size you don't sleeve stays that way", () => {
  assert.deepEqual(
    typedCards(
      [
        { size: "57 x 87", count: "12" },
        { size: "?", count: 3 },
        { size: "44x68", count: null },
      ],
      TODAY,
    ).sets,
    [{ size: "57x87", count: 12 }],
  );
  const it = { cards: cards(["57x87", 10], ["150x120", 1, true]) };
  setCards(it, cards(["57x87", 11], ["150x120", 2]));
  assert.deepEqual(it.cards.sets, [
    { size: "57x87", count: 11 },
    { size: "150x120", count: 2, skip: true },
  ]);
});

test("what the reader left goes onto the open profile's items, once", async () => {
  const kept = {
    "cardsRead:1": { profile: "A", items: { 1: cards(["57x87", 10]), 99: cards() } },
    "cardsRead:2": { profile: "B", items: { 1: cards(["57x87", 77]) } },
  };
  const before = globalThis.chrome;
  globalThis.chrome = /** @type {any} */ ({
    storage: {
      local: {
        getKeys: async () => Object.keys(kept),
        get: async (keys) => Object.fromEntries(keys.map((k) => [k, kept[k]])),
        remove: async (keys) => keys.forEach((k) => delete kept[k]),
      },
    },
  });
  try {
    const bgg = { items: { 1: { id: "1", name: "Example" } } };
    let saves = 0;
    const to = { bgg, profile: "A", save: async () => saves++, log: async () => {} };
    assert.equal(await applyCards(to), 1);
    assert.equal(await applyCards(to), 0);
    assert.equal(bgg.items[1].cards.sets[0].count, 10);
    assert.deepEqual([saves, Object.keys(kept)], [1, ["cardsRead:2"]]);
  } finally {
    globalThis.chrome = before;
  }
});

test("the lists read, any together: a page per game, also for an expansion on another list than its game", () => {
  const it = (id, list, more = {}) => ({ id, name: id, type: "game", inCollection: true, list, ...more });
  const db = {
    items: {
      e1: it("e1", "wish", { type: "expansion", baseIds: ["g1"] }),
      g1: it("g1", "own"),
      e2: it("e2", "own", { type: "expansion", baseIds: ["g1"] }),
      g2: it("g2", "pre"),
      g3: it("g3", "wish"),
      e4: it("e4", "wish", { type: "expansion" }),
      g5: it("g5", "own", { inCollection: false }),
    },
  };
  const read = (...lists) =>
    cardGroups(
      db,
      lists.map((l) => (x) => x.list === l),
    ).map((g) => [g.page.id, ...g.items.map((x) => x.id)].join(" "));
  assert.deepEqual(read("own"), ["g1 g1 e2"]);
  assert.deepEqual(read("wish"), ["g1 e1", "g3 g3", "e4 e4"]);
  assert.deepEqual(read("own", "pre", "wish"), ["g1 g1 e2 e1", "g2 g2", "g3 g3", "e4 e4"]);
  assert.deepEqual(read("wish", "own"), ["g1 g1 e1 e2", "g3 g3", "e4 e4"]);
  assert.deepEqual(read(), []);
});

test("a page stays open 5 to 10 seconds", () => {
  assert.deepEqual(
    [0, 0.5, 1].map((n) => pageGap(() => n)),
    [5, 7.5, 10],
  );
});
