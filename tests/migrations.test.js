import { test } from "node:test";
import assert from "node:assert/strict";
import { MIGRATIONS, runMigrations } from "../extension/app/migrations.js";

test("migrations run once and are recorded in bgg.json; `always` ones run each time", () => {
  const bgg = { items: {}, extras: {}, bundles: {}, orders: {} };
  const first = runMigrations({ bgg }, "2026-11-30T00:00:00Z");
  assert.equal(first.recorded, true);
  const once = MIGRATIONS.filter((m) => !m.always).map((m) => m.id);
  assert.deepEqual(Object.keys(bgg.migrations).sort(), once.sort());
  const again = runMigrations({ bgg });
  assert.deepEqual(again, { changed: [], recorded: false });
});

test("Sync by itself: never on manual; on a week / month setting once the last sync is that old", async () => {
  // sync.js imports the app's pages' state; only its pure schedule is tested here
  const { syncDue } = await import("../extension/features/sync/sync-schedule.js");
  const now = Date.parse("2026-11-30T12:00:00Z");
  assert.equal(syncDue({ syncEvery: "manual", lastSync: "" }, now), false);
  assert.equal(syncDue({ syncEvery: "week", lastSync: "" }, now), true);
  assert.equal(syncDue({ syncEvery: "week", lastSync: "2026-11-25T12:00:00Z" }, now), false);
  assert.equal(syncDue({ syncEvery: "week", lastSync: "2026-11-23T12:00:00Z" }, now), true);
  assert.equal(syncDue({ syncEvery: "month", lastSync: "2026-11-23T12:00:00Z" }, now), false);
});
