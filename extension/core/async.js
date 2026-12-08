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

/**
 * Runs fn with obj[key] true (a "busy" / "loading" flag a page shows), set back to false however fn ends: a failure
 * is thrown on, for the caller to show. -> what fn returns
 * @template T
 * @param {Record<string, any>} obj
 * @param {string} key
 * @param {() => T | Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function busy(obj, key, fn) {
  obj[key] = true;
  try {
    return await fn();
  } finally {
    obj[key] = false;
  }
}
