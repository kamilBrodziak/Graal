// core/ui/router.js: an address to a route of the table (patterns like Next.js's folders).
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchRoute } from "../extension/core/ui/router.js";

const ROUTES = {
  "": "models",
  "model/:id": "model",
  games: "games",
  "settings/:tab?": "settings",
  "prepare/:site/:id/:mode?/:tabId?": "prepare",
};
const to = (hash) => {
  const m = matchRoute(ROUTES, hash);
  return m && { route: m.route, params: m.params, query: Object.fromEntries(m.query) };
};

test("router: the start, a plain page, a page with ?query", () => {
  assert.deepEqual(to(""), { route: "models", params: {}, query: {} });
  assert.deepEqual(to("#/"), { route: "models", params: {}, query: {} });
  assert.deepEqual(to("#/games"), { route: "games", params: {}, query: {} });
  assert.deepEqual(to("#/games?show=bgg:4"), { route: "games", params: {}, query: { show: "bgg:4" } });
});

test("router: :params are decoded; an optional one may be missing", () => {
  assert.deepEqual(to("#/model/puerto%20rico").params, { id: "puerto rico" });
  assert.deepEqual(to("#/model/new").params, { id: "new" });
  assert.deepEqual(to("#/settings").params, {});
  assert.deepEqual(to("#/settings/sync").params, { tab: "sync" });
  assert.deepEqual(to("#/prepare/forum/abc/update/12").params, {
    site: "forum",
    id: "abc",
    mode: "update",
    tabId: "12",
  });
  assert.deepEqual(to("#/prepare/forum/abc").params, { site: "forum", id: "abc" });
});

test("router: no match – a required param missing, an unknown page, too many parts", () => {
  assert.equal(to("#/model"), null);
  assert.equal(to("#/nowhere"), null);
  assert.equal(to("#/games/extra"), null);
});
