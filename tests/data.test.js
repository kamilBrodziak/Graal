// The config folder's safety net: backups before a file is overwritten, bgg.json checked before it's saved, the
// activity log, and the bundle clean-up (core/data, features/games/validate.js, features/orders/purchases.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { JsonFile } from "../extension/core/data/json-file.js";
import { backup } from "../extension/core/data/backups.js";
import { ConfigStore } from "../extension/core/data/store.js";
import { checkBgg } from "../extension/features/games/validate.js";
import { resolveBundleNewItems } from "../extension/features/orders/purchases.js";
import { memFolder } from "./helpers/mem-folder.js";

test("a save backs up what was on disk – at most every 10 minutes per file, the newest 30 kept", async () => {
  const root = memFolder();
  const t0 = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(await backup(root, "bgg.json", { v: 1 }, { now: t0 }), true);
  assert.equal(await backup(root, "bgg.json", { v: 2 }, { now: t0 + 60_000 }), false, "too soon");
  assert.equal(await backup(root, "bgg.json", { v: 3 }, { now: t0 + 11 * 60_000 }), true);
  const folder = root.dirs.get("backups").dirs.get("bgg.json");
  assert.deepEqual([...folder.files.keys()].sort(), ["2026-11-30T10-00-00.json", "2026-11-30T10-11-00.json"]);
  for (let i = 0; i < 40; i++) await backup(root, "models/a.json", { i }, { now: t0 + i * 3_600_000, every: 0 });
  assert.equal(root.dirs.get("backups").dirs.get("models__a.json").files.size, 30);
  assert.equal(
    await backup(root, "logs/activity-2026-11.json", {}, { now: t0, every: 0 }),
    false,
    "the log isn't backed up",
  );
});

test("bgg.json: broken data isn't saved (the file stays as it was); warnings are reported", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "bgg.json", { validate: checkBgg });
  await f.save({ items: { 1: { id: "1", name: "Game", paid: { price: 10, currency: "PLN" } } } });
  await assert.rejects(
    f.save({ items: { 1: { id: "1", name: "Game", paid: { price: "ten" } } } }),
    /not saved.*price is not a number/,
  );
  assert.equal(JSON.parse(root.files.get("bgg.json")).items[1].paid.price, 10);
  const info = await f.save({ items: {}, orders: { o: { id: "o", items: [{ kind: "bgg", id: "9" }] } } });
  assert.deepEqual(info.warnings, ["orders.o: bgg:9 doesn't exist"]);
});

test("a change made while a save is being written is kept and saved next time", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "settings.json");
  const held = { over: 1500 };
  await f.save(held);
  held.over = 100;
  const write = f.write.bind(f);
  f.write = async (...a) => {
    const r = await write(...a);
    held.over = 120; // typed before the save is done
    return r;
  };
  await f.save(held);
  f.write = write;
  await f.save(held);
  assert.equal(held.over, 120);
  assert.equal(JSON.parse(root.files.get("settings.json")).over, 120);
});

test("update() changes the file as it is on disk (two tabs appending to the log keep both entries)", async () => {
  const root = memFolder();
  const a = new ConfigStore(root);
  const b = new ConfigStore(root);
  await a.log("purchase", "one");
  await b.log("merge", "two");
  const all = await a.activity(1);
  assert.deepEqual(all.map((e) => e.text).sort(), ["one", "two"]);
});

test("bundles saved with 'new' items: they become your upgrades / expansions of the bundle's game", () => {
  const db = {
    items: { g: { id: "g", name: "Mesopotamia" } },
    extras: {},
    bundles: {
      b: {
        id: "b",
        baseId: "g",
        name: "Gilgamesh Pledge",
        items: [
          { kind: "bgg", id: "g" },
          { kind: "new", name: "Mari and Eblaite", type: "expansion" },
          { kind: "new", name: "Sleeves", type: "upgrade", variant: "PL" },
        ],
      },
    },
  };
  assert.ok(checkBgg(db).warnings.length > 0);
  assert.deepEqual(resolveBundleNewItems(db), [
    "Gilgamesh Pledge: Mari and Eblaite (expansion)",
    "Gilgamesh Pledge: Sleeves (upgrade)",
  ]);
  const made = db.bundles.b.items.slice(1).map((m) => db.extras[m.id]);
  assert.deepEqual(
    made.map((x) => [x.name, x.kind, x.baseId]),
    [
      ["Mari and Eblaite", "expansion", "g"],
      ["Sleeves", "upgrade", "g"],
    ],
  );
  assert.equal(made[1].paid.variant, "PL"); // the variant is on the item, the bundle lists { kind, id }
  assert.deepEqual(checkBgg(db).warnings, []);
  assert.deepEqual(resolveBundleNewItems(db), [], "running it again changes nothing");
});

test("problems: data the Games page can't show, with fixes; orders that don't add up", async () => {
  const { dataProblems, orderProblems } = await import("../extension/features/games/problems.js");
  const db = {
    items: { g: { id: "g", name: "Game", paid: { price: 100, currency: "PLN", orderId: "o1" } } },
    extras: { x: { id: "x", name: "Coins", kind: "upgrade", baseId: "gone" } },
    bundles: {},
    orders: {
      o1: {
        id: "o1",
        shop: "a.pl",
        date: "2025-01-01",
        currency: "PLN",
        shipping: 10,
        total: 120,
        items: [
          { kind: "bgg", id: "g" },
          { kind: "bgg", id: "nope" },
        ],
      },
      o2: {
        id: "o2",
        shop: "b.pl",
        currency: "PLN",
        shipping: 0,
        shippingUnset: true,
        items: [{ kind: "bgg", id: "g" }],
      },
    },
  };
  const kinds = dataProblems(db)
    .map((p) => p.kind)
    .sort();
  assert.deepEqual(kinds, ["extra-without-game", "item-in-two-orders", "order-missing-item"]);
  for (const p of dataProblems(db)) p.fix?.apply(db);
  assert.deepEqual(dataProblems(db), []);
  assert.equal(db.extras.x.baseId, null);
  assert.deepEqual(db.orders.o2.items, [], "kept in the order its price was saved with");
  assert.deepEqual(orderProblems(db, db.orders.o1), ["products + shipping = 110, the shop says 120"]);
  assert.deepEqual(orderProblems(db, db.orders.o2), ["no date", "shipping not set (it was split from another order)"]);
});

// ---------- holding a file: reads merge in place, other pages' changes are never reverted ----------

const onDisk = (root, path) => JSON.parse(root.files.get(path));
const writeDisk = (root, path, v) => root.files.set(path, JSON.stringify(v));

test("reading again merges the file into the object already held (same object, unsaved edits kept)", async () => {
  const root = memFolder();
  writeDisk(root, "bgg.json", { items: { a: { id: "a", name: "A" } } });
  const f = new JsonFile(root, "bgg.json");
  const db = await f.read();
  const row = db.items.a; // a page holding one item
  row.name = "A (typed, not saved yet)";
  writeDisk(root, "bgg.json", { items: { a: { id: "a", name: "A" }, b: { id: "b", name: "B" } } });
  assert.equal(await f.read(), db, "the same object");
  assert.equal(db.items.a, row, "and the same item object");
  assert.equal(db.items.b.name, "B");
  assert.equal(row.name, "A (typed, not saved yet)");
  await f.save(db);
  assert.deepEqual(Object.keys(onDisk(root, "bgg.json").items), ["a", "b"]);
});

test("a change applied with update() reaches the held object: the next save doesn't revert it", async () => {
  const root = memFolder();
  writeDisk(root, "bgg.json", { items: { a: { id: "a", paid: {} } } });
  const store = new ConfigStore(root);
  const db = await store.bgg();
  db.items.a.note = "edited here";
  // a captured purchase applied straight to the file
  await store.file("bgg.json").update((d) => void (d.items.a.paid = { price: 10 }));
  assert.equal(db.items.a.paid.price, 10);
  await store.saveBgg(db);
  assert.deepEqual(onDisk(root, "bgg.json").items.a, { id: "a", paid: { price: 10 }, note: "edited here" });
});

test("refresh() puts what another page saved into an object the file never handed out", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "bgg.json");
  const db = { items: {}, extras: {} }; // an empty collection, made before bgg.json existed
  writeDisk(root, "bgg.json", { items: { a: { id: "a" } } });
  assert.equal(await f.refresh(db), db);
  assert.deepEqual(db, { items: { a: { id: "a" } }, extras: {} });
});

test("a file another tab created meanwhile is merged, not overwritten; a trashed model stays in trash", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "plans.json");
  writeDisk(root, "plans.json", { theirs: 1 });
  const info = await f.save({ ours: 1 });
  assert.equal(info.merged, true);
  assert.deepEqual(onDisk(root, "plans.json"), { theirs: 1, ours: 1 });

  const a = new ConfigStore(root);
  const b = new ConfigStore(root);
  await a.saveModel({ id: "m", title: "M" });
  const m = await b.model("m");
  await a.trashModel("m");
  await assert.rejects(b.saveModel(m), (e) => e.name === "DeletedElsewhere");
  await assert.rejects(a.saveModel({ id: "m", title: "M" }), /moved to trash/);
  assert.equal(await a.idTaken("m"), true);
  assert.equal(await b.idTaken("m"), false); // free again for a new model there
});

// ---------- bgg.json + orders.json ----------

test("orders live in orders.json: an old bgg.json is upgraded once; one object in memory, two files", async () => {
  const root = memFolder();
  writeDisk(root, "bgg.json", {
    items: { a: { id: "a", name: "A", paid: { price: 5, orderId: "o" } } },
    orders: { o: { id: "o", shipping: 10, items: [{ kind: "bgg", id: "a" }] } },
  });
  const store = new ConfigStore(root, { validators: { "bgg.json": checkBgg } });
  const db = await store.bgg();
  assert.deepEqual(Object.keys(db.orders), ["o"]);
  assert.equal(onDisk(root, "bgg.json").orders, undefined, "moved out of bgg.json");
  assert.equal(onDisk(root, "orders.json").o.shipping, 10);

  // a save writes each part to its file; the held orders object stays the same one
  const orders = db.orders;
  db.orders.o.shipping = 12;
  db.items.a.paid.price = 6;
  await store.saveBgg(db);
  assert.equal(onDisk(root, "orders.json").o.shipping, 12);
  assert.equal(onDisk(root, "bgg.json").items.a.paid.price, 6);
  assert.equal(onDisk(root, "bgg.json").orders, undefined);
  assert.equal((await store.bgg()).orders, orders);

  // the check sees both files: an order pointing at a missing item is a warning, broken data stops the save
  db.orders.p = { id: "p", items: [{ kind: "bgg", id: "zz" }] };
  assert.deepEqual((await store.saveBgg(db)).warnings, ["orders.p: bgg:zz doesn't exist"]);
  db.items.a.paid.price = "ten";
  await assert.rejects(store.saveBgg(db), /not saved/);
  db.items.a.paid.price = 6;

  // another page (the capture panel) changes both files: the held object gets it, the next save keeps it
  const other = new ConfigStore(root, { validators: { "bgg.json": checkBgg } });
  await other.updateBgg((d) => {
    d.orders.q = { id: "q", items: [] };
    d.items.b = { id: "b", name: "B" };
  });
  await store.refreshBgg(db);
  assert.equal(db.orders, orders);
  assert.ok(db.orders.q && db.items.b);
  await store.saveBgg(db);
  assert.ok(onDisk(root, "orders.json").q && onDisk(root, "bgg.json").items.b);
});

test("a save with nothing new for the file doesn't write it (or back it up)", async () => {
  const root = memFolder();
  const f = new JsonFile(root, "plans.json", { backups: true });
  const v = { items: [{ id: "p1" }] };
  await f.save(v);
  const writes = () => root.files.get("plans.json");
  const before = writes();
  root.files.set("plans.json", before); // same text, a new write would replace it
  const info = await f.save(v);
  assert.equal(info.unchanged, true);
  assert.equal(root.dirs.has("backups"), false, "no backup either");
  v.items.push({ id: "p2" });
  assert.equal((await f.save(v)).unchanged, undefined);
  assert.equal(JSON.parse(writes()).items.length, 2);
});
