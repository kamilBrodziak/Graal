import { test } from "node:test";
import assert from "node:assert/strict";
import { merge3 } from "../extension/core/data/merge.js";
import { ConfigStore } from "../extension/core/data/store.js";

test("three-way merge keeps both sides' changes; ours wins where both changed the same value", () => {
  const base = {
    items: { a: { paid: { price: 1 } }, b: { name: "B" } },
    orders: { o: { shipping: 5, items: [1, 2] } },
  };
  const ours = {
    items: { a: { paid: { price: 1, date: "2025-01-01" } }, b: { name: "B" } },
    orders: { o: { shipping: 7, items: [1, 2] } },
  };
  const theirs = { items: { a: { paid: { price: 2 } }, c: { name: "C" } }, orders: { o: { shipping: 9, items: [1] } } };
  const { value, conflicts } = merge3(base, ours, theirs);
  assert.deepEqual(value, {
    items: { a: { paid: { price: 2, date: "2025-01-01" } }, c: { name: "C" } },
    orders: { o: { shipping: 7, items: [1] } },
  });
  assert.deepEqual(conflicts, ["orders.o.shipping"]);
});

// a tab opened before bgg.json was fixed elsewhere must not save its old copy over the fix
test("a stale tab's save merges into what changed the file since it read it", async () => {
  const files = new Map();
  const fileHandle = (name) => ({
    getFile: async () => ({ text: async () => files.get(name) }),
    createWritable: async () => {
      let buf = "";
      return {
        write: async (d) => {
          buf += d;
        },
        close: async () => {
          files.set(name, buf);
        },
      };
    },
  });
  const root = {
    getFileHandle: async (name, o) => {
      if (!files.has(name) && !o?.create) throw Object.assign(new Error("nf"), { name: "NotFoundError" });
      return fileHandle(name);
    },
  };
  files.set("bgg.json", JSON.stringify({ items: { a: { paid: { price: 0 } }, b: { paid: {} } } }));
  const tab = new ConfigStore(root);
  const db = await tab.bgg();
  // fixed elsewhere: a's price
  files.set("bgg.json", JSON.stringify({ items: { a: { paid: { price: 429.9 } }, b: { paid: {} } } }));
  // the stale tab changes something else and saves
  db.items.b.paid.date = "2024-01-01";
  const r = await tab.saveBgg(db);
  assert.equal(r.merged, true);
  const saved = JSON.parse(files.get("bgg.json"));
  assert.deepEqual(saved.items, { a: { paid: { price: 429.9 } }, b: { paid: { date: "2024-01-01" } } });
  assert.equal(db.items.a.paid.price, 429.9); // the tab now holds the merged data
  // nothing changed elsewhere: a plain save
  db.items.b.paid.price = 5;
  assert.equal((await tab.saveBgg(db)).merged, false);
});

test("arrays of items with ids (plans) merge item by item; unique names as a set; others stay one value", async () => {
  const { merge3: m3, assignInPlace } = await import("../extension/core/data/merge.js");
  const p = (id, text = "") => ({ id, text });
  // two tabs each added a plan, one also edited p1, the other removed p2
  const base = { items: [p("p1"), p("p2")] };
  const ours = { items: [p("p1", "edited"), p("p2"), p("p3")] };
  const theirs = { items: [p("p1"), p("p4")] };
  const r = m3(base, ours, theirs);
  assert.deepEqual(r.value.items, [p("p1", "edited"), p("p4"), p("p3")]);
  assert.deepEqual(r.conflicts, []);
  // removed on one side, changed on the other: kept, reported
  const r2 = m3({ items: [p("p1")] }, { items: [] }, { items: [p("p1", "x")] });
  assert.deepEqual(r2.value.items, []);
  assert.deepEqual(r2.conflicts, ["items[p1]"]);
  // names: both sides' additions and removals; theirs reordered, ours didn't: their order, ours' new one after its neighbour
  assert.deepEqual(m3(["a", "b", "c"], ["a", "b", "c", "d"], ["c", "a"]).value, ["c", "d", "a"]);
  // duplicates / tuples: one value, ours wins
  const r3 = m3([1, 1], [1, 2], [2, 2]);
  assert.deepEqual(r3, { value: [1, 2], conflicts: ["(all)"] });

  // in place: objects and id'd array items keep their identity
  const held = { items: [p("p1")], n: { x: 1 } };
  const [p1, n] = [held.items[0], held.n];
  assignInPlace(held, { items: [p("p0"), p("p1", "new")], n: { x: 2 } });
  assert.equal(held.items[1], p1);
  assert.equal(p1.text, "new");
  assert.equal(held.n, n);
  assert.equal(n.x, 2);
});
