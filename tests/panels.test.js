// What the panels leave for the app (publish results, captured purchases), the publish recorder's decision, and
// the small pure helpers around them: games.json edits, the draw-time lookup index, Sync's schedule, MakerWorld's
// author profile, title matching.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { memFolder } from "./helpers/mem-folder.js";
import { ConfigStore } from "../extension/core/data/store.js";
import { checkBgg } from "../extension/features/games/validate.js";
import { applySiteResults } from "../extension/features/publish/results.js";
import { applyPurchases } from "../extension/features/orders/panel-sync.js";
import { submitResult } from "../extension/features/models/published.js";
import * as gamesJson from "../extension/features/models/games-json.js";
import { indexed, lookup } from "../extension/features/games/lookup.js";
import { orderOfItem } from "../extension/features/orders/data.js";
import { bundleOfItem } from "../extension/features/games/costs.js";
import { expansionsOf } from "../extension/features/games/bgg.js";
import { authorProfileId, authorInstances, similarity } from "../extension/features/sync/sources.js";
import { newId } from "../extension/core/id.js";

/** chrome.storage.local in memory (get / set / remove / getKeys), as globalThis.chrome. */
function fakeChrome() {
  const data = new Map();
  const pick = (keys) =>
    Object.fromEntries(
      (keys === null ? [...data.keys()] : [keys].flat()).filter((k) => data.has(k)).map((k) => [k, data.get(k)]),
    );
  globalThis.chrome = {
    storage: {
      local: {
        data,
        get: async (keys) => pick(keys),
        set: async (o) => Object.entries(o).forEach(([k, v]) => data.set(k, v)),
        remove: async (keys) => [keys].flat().forEach((k) => data.delete(k)),
        getKeys: async () => [...data.keys()],
      },
    },
  };
  return data;
}
beforeEach(() => fakeChrome());

test("publish results: a recorded publish gives the model its link and dates; the queue entry goes", async () => {
  const model = { id: "m", title: "M", published: {} };
  const saved = [];
  const app = { state: { models: [model], settings: {} }, store: null, saveModel: async (m) => saved.push(m.id) };
  const local = globalThis.chrome.storage.local;
  await local.set({
    "result:printables:m": {
      modelId: "m",
      site: "printables",
      mode: "new",
      at: "2026-11-30T10:00:00Z",
      id: "123",
      url: "https://www.printables.com/model/123-m",
    },
    "result:printables:gone": { modelId: "gone", site: "printables", mode: "new", at: "2026-11-30T10:00:00Z" },
    modelIndex: { big: true },
  });
  const done = await applySiteResults(app);
  assert.deepEqual(
    done.map((m) => m.id),
    ["m"],
  );
  assert.deepEqual(model.published.printables, {
    id: "123",
    url: "https://www.printables.com/model/123-m",
    date: "2026-11-30T10:00:00Z",
    updated: "2026-11-30T10:00:00Z",
  });
  assert.deepEqual(saved, ["m"]);
  assert.deepEqual([...local.data.keys()], ["modelIndex"], "both results taken off the queue, nothing else");
});

test("captured purchases: applied to the files under the lock, taken off the queue only once written", async () => {
  const root = memFolder();
  root.files.set("bgg.json", JSON.stringify({ items: { g: { id: "g", name: "Game", type: "game" } } }));
  const store = new ConfigStore(root, { validators: { "bgg.json": checkBgg } });
  const db = await store.bgg();
  let reloaded = 0;
  const app = { store, reloadBgg: async () => (await store.refreshBgg(db), reloaded++) };
  const local = globalThis.chrome.storage.local;
  const purchase = (price) => ({
    order: { url: "https://shop.example/order/1", date: "2026-11-01", currency: "PLN", shipping: 10 },
    lines: [{ target: { kind: "bgg", id: "g" }, paid: { price, currency: "PLN", date: "2026-11-01" }, replace: true }],
  });
  await local.set({ "purchase:1": purchase(100) });
  assert.equal(await applyPurchases(app), 1);
  assert.equal(db.items.g.paid.price, 100, "the app's copy has it");
  assert.equal(Object.values(db.orders)[0].shipping, 10);
  assert.equal(local.data.size, 0);
  assert.equal(reloaded, 1);

  // a purchase that would make bgg.json invalid: not written, stays queued for next time
  await local.set({ "purchase:2": purchase("ten") });
  await assert.rejects(applyPurchases(app), /not saved/);
  assert.ok(local.data.has("purchase:2"));
  assert.equal(JSON.parse(root.files.get("bgg.json")).items.g.paid.price, 100);
});

test("publish recorder: recorded once the site leaves the form; the landing page gives the link", () => {
  const pending = {
    modelId: "m",
    site: "printables",
    mode: "new",
    at: "t",
    from: "https://www.printables.com/model/create",
    clickedAt: 1,
  };
  // still on the form (the site refused it, or it's still saving): nothing
  assert.equal(submitResult("printables", pending, "https://www.printables.com/model/create"), null);
  // by hand ("It's saved"): recorded without a link
  assert.deepEqual(submitResult("printables", pending, "https://www.printables.com/model/create", true), {
    modelId: "m",
    site: "printables",
    mode: "new",
    at: "t",
  });
  // landed on the new model's page
  assert.deepEqual(submitResult("printables", pending, "https://www.printables.com/model/987-my-insert/"), {
    modelId: "m",
    site: "printables",
    mode: "new",
    at: "t",
    id: "987",
    url: "https://www.printables.com/model/987-my-insert",
  });
  // an edit page is still the form; the forum lands on the post
  const edit = { ...pending, from: "https://www.printables.com/model/987-x/edit" };
  assert.equal(submitResult("printables", edit, "https://www.printables.com/model/987-x/edit"), null);
  const forum = {
    modelId: "m",
    site: "forum",
    mode: "new",
    at: "t",
    from: "https://www.gry-planszowe.pl/posting.php?mode=reply&t=1",
    clickedAt: 1,
  };
  assert.equal(submitResult("forum", forum, "https://www.gry-planszowe.pl/posting.php?mode=reply&t=1"), null);
  assert.equal(
    submitResult("forum", forum, "https://www.gry-planszowe.pl/viewtopic.php?p=555#p555").url,
    "https://www.gry-planszowe.pl/viewtopic.php?p=555#p555",
  );
});

test("games.json edits say whether something changed (nothing changed: nothing saved)", () => {
  const g = {};
  assert.equal(gamesJson.addExpansion(g, "Puerto Rico", "Nobles"), true);
  assert.equal(gamesJson.addExpansion(g, "Puerto Rico", "Nobles"), false);
  assert.equal(gamesJson.addUpgrade(g, "Puerto Rico", "Coins"), true);
  assert.equal(gamesJson.setGameName(g, "Puerto Rico", "pl", " Portoryko "), true);
  assert.equal(gamesJson.setGameName(g, "Puerto Rico", "pl", "Portoryko"), false);
  assert.equal(gamesJson.setGameName(g, "Puerto Rico", "en", "x"), false, "English is the key itself");
  assert.deepEqual(g, { "Puerto Rico": { expansions: ["Nobles"], upgrades: ["Coins"], names: { pl: "Portoryko" } } });
  assert.equal(gamesJson.setGameName(g, "Puerto Rico", "pl", ""), true);
  assert.equal(g["Puerto Rico"].names, undefined);
  assert.equal(gamesJson.removeUpgrade(g, "Puerto Rico", "Coins"), true);
  assert.equal(gamesJson.removeExpansion(g, "Puerto Rico", "Gone"), false);
  gamesJson.mergeGameEntry(g, "Puerto Rico", "Puerto Rico (2020)");
  assert.deepEqual(Object.keys(g), ["Puerto Rico (2020)"]);
});

test("the draw-time index answers like the scans, is never saved, and is gone after the draw", () => {
  const db = {
    items: {
      g: { id: "g", name: "G", type: "game" },
      e1: { id: "e1", name: "E1", type: "expansion", baseIds: ["g"] },
      e2: { id: "e2", name: "E2", type: "expansion", baseIds: ["x"], myBaseId: "g" },
    },
    extras: {},
    bundles: { b: { id: "b", items: [{ kind: "bgg", id: "g" }] } },
    orders: { o: { id: "o", items: [{ kind: "bgg", id: "e1" }] } },
  };
  const scan = () => [
    orderOfItem(db, "bgg", "e1")?.id,
    orderOfItem(db, "bgg", "g"),
    bundleOfItem(db, "bgg", "g")?.id,
    expansionsOf(db, "g").map((e) => e.id),
  ];
  const plain = scan();
  const fast = indexed(db, () => (assert.ok(lookup(db)), scan()));
  assert.deepEqual(fast, plain);
  assert.deepEqual(plain, ["o", null, "b", ["e1", "e2"]]);
  assert.equal(lookup(db), null);
  assert.equal(JSON.stringify(db).includes("lookup"), false);
});

test("MakerWorld: the author's own print profile, never one someone else added", () => {
  const d = {
    designCreator: { uid: 7 },
    defaultInstanceId: 2,
    instances: [
      { id: 1, instanceCreator: { uid: 7 } },
      { id: 2, instanceCreator: { uid: 99 } },
      { id: 3 }, // maker unknown: kept
    ],
  };
  assert.deepEqual(
    authorInstances(d).map((i) => i.id),
    [1, 3],
  );
  assert.equal(authorProfileId(d), "1", "the default is someone else's: the author's first");
  assert.equal(authorProfileId({ ...d, defaultInstanceId: 3 }), "3");
  assert.equal(authorProfileId({ defaultInstanceId: 5 }), "5", "a listing without instances: the default");
  assert.equal(authorProfileId({ defaultInstanceId: 2, instances: [{ id: 2, instanceCreator: { uid: 99 } }] }, 7), "");
});

test("title matching keeps Polish words; new ids don't collide", () => {
  assert.ok(similarity("Wsiąść do pociągu: Europa – insert", "Wsiasc do pociagu Europa organizer") >= 0.99);
  assert.ok(similarity("Kłątwa faraona", "Klatwa Faraona insert") >= 0.99);
  const ids = new Set(Array.from({ length: 2000 }, () => newId("o")));
  assert.equal(ids.size, 2000);
});

test("a model's files: what changed since they were read; publishing from a stale read is caught", async () => {
  const { filesChanges } = await import("../extension/features/models/files.js");
  const { namesDiffer } = await import("../extension/features/publish/job.js");
  const before = { "a.stl": "10|1", "b.stl": "20|1", "x.3mf": "5|1" };
  const now = { "a.stl": "10|1", "b.stl": "21|2", "c.stl": "30|3", "x.3mf": "5|1" };
  assert.deepEqual(filesChanges(before, now), { added: ["c.stl"], removed: [], changed: ["b.stl"], any: true });
  assert.equal(filesChanges(before, { ...before }).any, false);
  // read before signatures were kept: by the STL names read then
  assert.deepEqual(filesChanges(null, { "a.stl": "1|1", "x.3mf": "1|1" }, ["a.stl", "old.stl"]), {
    added: [],
    removed: ["old.stl"],
    changed: [],
    any: true,
  });
  const files = {
    stl: [{ name: "a.stl" }, { name: "c.stl" }],
    extra: [{ kind: "files", files: [{ name: "v1.stl" }] }],
  };
  assert.deepEqual(namesDiffer(["a.stl", "b.stl"], files), { added: ["c.stl"], removed: ["b.stl"] });
  assert.equal(namesDiffer(["a.stl", "c.stl"], files), null, "extra sets aren't in the read names");
});

test("Polish letters: new model ids and the capture panel's word overlap keep their words", async () => {
  const { slugify } = await import("../extension/core/text.js");
  const { overlapScore } = await import("../extension/features/orders/capture/catalog.js");
  assert.equal(slugify("Wsiąść do pociągu: Europa"), "wsiasc-do-pociagu-europa");
  assert.equal(slugify("Łąki i Kłątwa"), "laki-i-klatwa");
  assert.equal(slugify("!!!"), "model");
  assert.equal(overlapScore("Kłątwa faraona – dodatek", "Klatwa Faraona"), 1);
});
