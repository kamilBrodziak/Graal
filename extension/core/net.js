// @ts-check
// Network requests that can't hang forever: a request with no answer in `ms` fails with a clear message (Sync,
// BGG, NBP rates, imports would otherwise wait with a spinner).

export const TIMEOUT_MS = 30000;

/**
 * fetch with a time limit. @param {string} url @param {RequestInit} [init] @param {number} [ms]
 * @returns {Promise<Response>}
 */
export async function fetchTimeout(url, init = {}, ms = TIMEOUT_MS) {
  try {
    return await fetch(url, { ...init, signal: init.signal || AbortSignal.timeout(ms) });
  } catch (e) {
    if (e?.name === "TimeoutError") throw new Error(`${new URL(url).hostname} didn't answer in ${ms / 1000} s`);
    throw e;
  }
}
