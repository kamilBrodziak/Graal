// Buy page (extension/features/buy/missing.js): the expansions of your owned games you don't have.
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingExpansions, findMissing, isPromo } from "../extension/features/buy/missing.js";

const game = (id, name, status, links = [], more = {}) => ({
  id,
  name,
  type: "game",
  status,
  inCollection: true,
  detailsAt: "2026-12-01",
  expansionLinks: links.map(([lid, lname]) => ({ id: lid, name: lname })),
  ...more,
});
const exp = (id, name, baseId, status, more = {}) => ({
  id,
  name,
  type: "expansion",
  status,
  inCollection: true,
  baseIds: [baseId],
  ...more,
});

const db = () => ({
  items: {
    1: game("1", "Zeta Quest", { own: true }, [
      ["11", "Zeta Quest: Owned"],
      ["12", "Zeta Quest: Wished"],
      ["13", "Zeta Quest: Abyss"],
      ["14", "Zeta Quest: Preordered"],
      ["15", "Zeta Quest: Elsewhere"],
    ]),
    2: game("2", "Alpha Farm", { own: true }, [["21", "Alpha Farm: Barn"]], { names: { pl: "Farma Alfa" } }),
    3: game("3", "Wished Game", { wishlist: true }, [["31", "Wished Game: More"]]),
    4: game("4", "Complete Game", { own: true }, [["41", "Complete Game: All"]]),
    5: game("5", "Preordered Game", { preordered: true }, [["51", "Preordered Game: Extra"]]),
    6: game("6", "Unread Game", { own: true }, [], { detailsAt: undefined, expansionLinks: undefined }),
    11: exp("11", "Zeta Quest: Owned", "1", { own: true }),
    12: exp("12", "Zeta Quest: Wished", "1", { wishlist: true }),
    14: exp("14", "Zeta Quest: Preordered", "1", { preordered: true }),
    15: exp("15", "Zeta Quest: Elsewhere", "1", { prevowned: true }, { myBaseId: "2" }),
    41: exp("41", "Complete Game: All", "4", { own: true }),
  },
});

test("owned games list the expansions you don't own or preorder, by name", () => {
  const { games, unread } = missingExpansions(db());
  assert.deepEqual(
    games.map((g) => [g.game.name, g.missing.map((e) => e.name)]),
    [
      // linked to Alpha Farm on the Games page: it counts there
      ["Alpha Farm", ["Alpha Farm: Barn", "Zeta Quest: Elsewhere"]],
      ["Zeta Quest", ["Zeta Quest: Abyss", "Zeta Quest: Wished"]],
    ],
  );
  // a missing expansion in the collection keeps its status; one only BGG lists has none
  const zeta = games.find((g) => g.game.id === "1");
  assert.equal(zeta?.missing.find((e) => e.id === "12").status.wishlist, true);
  assert.deepEqual(zeta?.missing.find((e) => e.id === "13").status, {});
  assert.equal(unread, 1);
});

test("nothing owned, nothing to buy", () => {
  assert.deepEqual(missingExpansions({ items: {} }), { games: [], unread: 0 });
  assert.deepEqual(missingExpansions(null), { games: [], unread: 0 });
});

test("search: a game's name keeps all its expansions, else only the matching ones", () => {
  const { games } = missingExpansions(db());
  const names = (it) => [it.name, ...Object.values(it.names || {})];
  const pick = (q) => findMissing(games, q, names).map((g) => [g.game.id, g.missing.map((e) => e.id)]);
  assert.deepEqual(pick("farma"), [["2", ["21", "15"]]]);
  assert.deepEqual(pick("abyss"), [["1", ["13"]]]);
  assert.deepEqual(pick("quest"), [
    ["2", ["15"]],
    ["1", ["13", "12"]],
  ]);
  assert.equal(findMissing(games, "  ", names), games);
  assert.deepEqual(pick("nothing like it"), []);
});

test("promos: a promo word in the name, left out when asked", () => {
  assert.equal(isPromo({ name: "Zeta Quest: Swift-Start Promo Pack" }), true);
  assert.equal(isPromo({ name: "Zeta Quest – PROMOS" }), true);
  assert.equal(isPromo({ name: "Zeta Quest: Promokarty" }), true);
  assert.equal(isPromo({ name: "Zeta Quest: Promotion of the Guild" }), false);
  assert.equal(isPromo({ name: "Zeta Quest: Abyss" }), false);
  const data = db();
  data.items[1].expansionLinks.push({ id: "16", name: "Zeta Quest: Promo Card" });
  const names = (o) =>
    missingExpansions(data, o)
      .games.find((g) => g.game.id === "1")
      ?.missing.map((e) => e.id);
  assert.deepEqual(names(), ["13", "16", "12"]);
  assert.deepEqual(names({ promos: false }), ["13", "12"]);
  // a game missing only promos goes when they're hidden
  data.items[4].expansionLinks.push({ id: "42", name: "Complete Game: Promo Tile" });
  assert.ok(missingExpansions(data).games.some((g) => g.game.id === "4"));
  assert.ok(!missingExpansions(data, { promos: false }).games.some((g) => g.game.id === "4"));
});
