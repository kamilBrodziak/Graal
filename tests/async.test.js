// core/async.js: busy() – a flag on while work runs, off however it ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { busy } from "../extension/core/async.js";

test("busy: the flag is on while the work runs and off after; the work's result is returned", async () => {
  const view = { loading: false };
  let during;
  const r = await busy(view, "loading", async () => {
    during = view.loading;
    return 42;
  });
  assert.equal(during, true);
  assert.equal(view.loading, false);
  assert.equal(r, 42);
});

test("busy: a failure turns the flag off and is thrown on (nothing stuck on 'Loading…')", async () => {
  const view = { loading: false };
  await assert.rejects(
    busy(view, "loading", async () => {
      throw new Error("can't read");
    }),
    /can't read/,
  );
  assert.equal(view.loading, false);
  // a synchronous throw too
  await assert.rejects(
    busy(view, "loading", () => {
      throw new Error("sync");
    }),
    /sync/,
  );
  assert.equal(view.loading, false);
});
