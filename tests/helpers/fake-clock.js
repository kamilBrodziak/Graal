// Waits that take no time: for the length of a test setTimeout moves a made-up clock on and runs at once, and Date.now
// reads that clock. -> the waits asked for (ms), in order.
export function fakeClock(t) {
  const waits = [];
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "setTimeout", (fn, ms = 0) => {
    waits.push(ms);
    now += ms;
    queueMicrotask(fn);
  });
  return waits;
}
