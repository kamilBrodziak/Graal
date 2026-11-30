// @ts-check
/**
 * fn (async) at most once per `ms`: calls in between restart the wait. A failure is logged, not thrown
 * (background bookkeeping such as writing an index for a panel).
 * @param {() => Promise<unknown>} fn
 */
export function debounceAsync(fn, ms, label = "background task") {
  let t;
  return () => {
    clearTimeout(t);
    t = setTimeout(() => fn().catch((e) => console.warn(`${label}:`, e)), ms);
  };
}
