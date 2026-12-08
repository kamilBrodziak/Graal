// Saving by itself (core/data/autosave.js): when a save runs, what the status line is told, and watchBurst.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reactive } from "../extension/core/vendor/reactivity.js";
import { autosave, saveStatus, saveFailed, statusNote, watchBurst } from "../extension/core/data/autosave.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("autosave: a burst of changes is saved once, after the delay; the status line says unsaved, then saved", async () => {
  let saves = 0;
  const persist = autosave(async () => void saves++, { delay: 20 });
  persist();
  persist();
  assert.equal(saveStatus.state, "unsaved");
  assert.equal(persist.state.dirty, true);
  await wait(10);
  persist();
  await wait(40);
  assert.equal(saves, 1);
  assert.equal(saveStatus.state, "saved");
  assert.ok(saveStatus.at > 0);
  assert.equal(persist.state.dirty, false);
});

test("autosave: flush saves now, and only when something changed", async () => {
  let saves = 0;
  const persist = autosave(async () => void saves++, { delay: 1000 });
  await persist.flush();
  assert.equal(saves, 0, "nothing changed");
  persist();
  await persist.flush();
  assert.equal(saves, 1);
  await wait(5);
  assert.equal(saves, 1, "the waiting save was the one flushed");
});

test("autosave: a blocked save stays unsaved and says why; a notice comes with the saved report", async () => {
  let ready = false;
  const persist = autosave(async () => (ready ? { notice: "newVersion", v: 3 } : { blocked: "sameId", id: "a" }), {
    what: "template",
  });
  persist();
  await persist.flush();
  assert.deepEqual(
    [saveStatus.state, saveStatus.what, saveStatus.reason, saveStatus.values.id],
    ["blocked", "template", "sameId", "a"],
  );
  assert.equal(persist.state.dirty, true);
  ready = true;
  await persist.flush();
  assert.deepEqual([saveStatus.state, saveStatus.reason, saveStatus.values.v], ["saved", "newVersion", 3]);
  assert.equal(persist.state.dirty, false);
});

test("autosave: a failure is reported with its message (once per report) and the change stays unsaved", async () => {
  const persist = autosave(
    async () => {
      throw new Error("disk full");
    },
    { what: "plans" },
  );
  const errors = console.error;
  console.error = () => {};
  try {
    persist();
    const seq = saveStatus.seq;
    await persist.flush();
    assert.deepEqual([saveStatus.state, saveStatus.what, saveStatus.error], ["failed", "plans", "disk full"]);
    assert.equal(saveStatus.seq, seq + 1);
    assert.equal(persist.state.dirty, true);
  } finally {
    console.error = errors;
  }
});

test("autosave: a change made while saving is saved next time; quiet changes don't say unsaved; cancel forgets", async () => {
  let release;
  const persist = autosave(() => new Promise((r) => (release = r)), { delay: 1000 });
  persist();
  const saving = persist.flush();
  persist();
  release();
  await saving;
  assert.equal(persist.state.dirty, true, "the change made during the save");
  persist.cancel();
  assert.equal(persist.state.dirty, false);
  statusNote("");
  persist.quiet();
  assert.equal(saveStatus.state, "", "bookkeeping isn't worth 'Unsaved changes…'");
  assert.equal(persist.state.dirty, true);
  persist.cancel();
});

test("statusNote / saveFailed: a note or a failure from elsewhere", () => {
  statusNote("Preparing files…");
  assert.deepEqual([saveStatus.state, saveStatus.note], ["note", "Preparing files…"]);
  saveFailed(new Error("nope"), "template");
  assert.deepEqual(
    [saveStatus.state, saveStatus.what, saveStatus.error, saveStatus.note],
    ["failed", "template", "nope", ""],
  );
  statusNote("");
  assert.equal(saveStatus.state, "");
});

test("watchBurst: changes made together call fn once, after them; stop() ends it", async () => {
  const data = reactive({ a: 1, list: [] });
  let calls = 0;
  const stop = watchBurst(data, () => calls++);
  data.a = 2;
  data.list.push(1);
  data.list.push(2);
  assert.equal(calls, 0, "not while the changes are being made");
  await Promise.resolve();
  assert.equal(calls, 1);
  data.a = 3;
  await Promise.resolve();
  assert.equal(calls, 2);
  stop();
  data.a = 4;
  await Promise.resolve();
  assert.equal(calls, 2);
});
