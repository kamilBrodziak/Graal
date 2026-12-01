import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyStats,
  since,
  sum,
  ranking,
  versus,
  groups,
  perSite,
  standing,
  years,
} from "../extension/features/models/stats.js";
import { countsFrom } from "../extension/features/sync/sources.js";

const NOW = Date.parse("2026-12-01T12:00:00Z");
const model = (id, sites) => ({
  id,
  title: id,
  game: id.toUpperCase(),
  published: Object.fromEntries(
    Object.entries(sites).map(([site, x]) => [
      site,
      { id: x.id, url: `https://${site}.example/${x.id}`, date: x.date, stats: x.stats, statsPrev: x.prev },
    ]),
  ),
});

test("countsFrom keeps numbers only, null when there are none", () => {
  assert.deepEqual(countsFrom({ downloads: 5, likes: undefined, views: "x", boosts: 0 }), { downloads: 5, boosts: 0 });
  assert.equal(countsFrom({ likes: null }), null);
});

test("applyStats matches by site id and keeps the previous Sync's counts", () => {
  const m = {
    id: "a",
    published: { printables: { url: "https://www.printables.com/model/123-x", stats: { at: "t1", downloads: 10 } } },
  };
  const other = { id: "b", published: {} };
  const changed = applyStats(
    [m, other],
    [
      { site: "printables", id: "123", stats: { downloads: 14, likes: 2 } },
      { site: "makerworld", id: "999", stats: { downloads: 1 } },
      { site: "printables", id: "555" },
    ],
    "t2",
  );
  assert.deepEqual(changed, [m]);
  assert.deepEqual(m.published.printables.stats, { at: "t2", downloads: 14, likes: 2 });
  assert.deepEqual(m.published.printables.statsPrev, { at: "t1", downloads: 10 });
  assert.equal(since(m, "printables", "downloads"), 4);
  assert.equal(since(m, "printables", "likes"), null, "no earlier count to compare with");
  // the same Sync again doesn't lose the previous counts
  applyStats([m], [{ site: "printables", id: "123", stats: { downloads: 15 } }], "t2");
  assert.equal(m.published.printables.statsPrev.at, "t1");
});

const models = [
  model("old", {
    printables: {
      id: "1",
      date: "2024-03-01",
      stats: { at: "t", downloads: 1200, likes: 120, makes: 20, views: 9000 },
      prev: { downloads: 1100, likes: 110 },
    },
    makerworld: { id: "2", date: "2024-03-02", stats: { at: "t", downloads: 1800, likes: 300, makes: 40, boosts: 5 } },
  }),
  model("new", {
    makerworld: {
      id: "3",
      date: "2026-10-01",
      stats: { at: "t", downloads: 600, likes: 90, makes: 9 },
      prev: { downloads: 400 },
    },
  }),
  { id: "draft", title: "draft", game: "DRAFT", published: {} },
];

test("sum: per site, total, the change since the previous Sync; filtered by year and site", () => {
  const d = sum(models, "downloads");
  assert.deepEqual(d.bySite, { printables: 1200, makerworld: 2400 });
  assert.equal(d.total, 3600);
  assert.equal(d.change, 300);
  assert.equal(sum(models, "downloads", { year: "2026" }).total, 600);
  assert.equal(sum(models, "downloads", { sites: ["printables"] }).total, 1200);
  assert.equal(sum(models, "views").total, 9000);
  assert.equal(sum(models, "boosts", { sites: ["printables"] }).has, false);
  assert.deepEqual(years(models), ["2026", "2024"]);
});

test("ranking: totals, per month since published (fair to new models), likes per 100 downloads", () => {
  assert.deepEqual(
    ranking(models, "downloads", {}, NOW).map((r) => [r.m.id, r.value]),
    [
      ["old", 3000],
      ["new", 600],
    ],
  );
  assert.equal(ranking(models, "perMonth", {}, NOW)[0].m.id, "new");
  const rate = ranking(models, "likeRate", {}, NOW);
  assert.equal(rate[0].m.id, "new");
  assert.equal(Math.round(rate[0].value), 15);
  assert.deepEqual(ranking(models, "since", {}, NOW)[0].bySite, { makerworld: 200 });
});

test("versus, groups, perSite and standing", () => {
  const v = versus(models);
  assert.equal(v.rows.length, 1, "only models on both sites");
  assert.equal(Math.round(v.share * 100), 40);
  const byGame = groups(models, (m) => m.game);
  assert.deepEqual(
    byGame.map((g) => [g.key, g.value]),
    [
      ["OLD", 3000],
      ["NEW", 600],
    ],
  );
  const byYear = groups(models, (m, site) => m.published[site].date.slice(0, 4), {}, "key");
  assert.deepEqual(
    byYear.map((g) => g.key),
    ["2026", "2024"],
  );
  const ps = perSite(models, {}, NOW);
  assert.equal(ps.printables.models, 1);
  assert.equal(ps.makerworld.perModel, 1200);
  const st = standing(models[1], models, NOW);
  assert.equal(st.rank, 2);
  assert.equal(st.rankPerMonth, 1);
  assert.equal(st.of, 2);
  assert.equal(standing(models[2], models, NOW), null);
});
