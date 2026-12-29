// @ts-check
// Asking the forum (its preview, names for @mentions) from the editor, within limits.json: one request at a time
// per forum – a lock every editor on that forum shares, in every tab – the gap and the cap per minute counted in
// chrome.storage `forumRequests:<host>`, and a longer wait after the forum refused. The page script makes the
// request (it has the forum's cookies); this side decides when.
import { waitFor, noteRequest, answerKind } from "../requests.js";
import { send } from "./bridge.js";

/**
 * @typedef {{ status: number, text: string, outcome: "ok" | "refused" | "failed" }} Answer
 * @typedef {{ until: number, why: string } | null} Waiting
 */

/**
 * A request when the limits allow it. onWait: told how long it waits (null once it goes). A lookup that would wait
 * long isn't made (null): by then you've typed on.
 * @param {string} host @param {"preview" | "lookup"} kind @param {() => Promise<any>} run the page's command
 * @param {(w: Waiting) => void} [onWait] @returns {Promise<Answer | null>}
 */
export async function ask(host, kind, run, onWait = () => {}) {
  const key = `forumRequests:${host}`;
  // the wait for its turn is outside the lock: a name lookup goes ahead of a preview that has to wait longer
  for (;;) {
    const got = await navigator.locks.request(`mg-forum:${host}`, async () => {
      const log = (await chrome.storage.local.get(key))[key];
      const { wait, why } = waitFor(log, kind, Date.now());
      if (wait) return { wait, why };
      onWait(null);
      const r = (await run()) || { status: 0, text: "" };
      if (r.__error) return { answer: { status: 0, text: r.__error, outcome: "failed" } };
      const outcome = answerKind(r.status, r.text);
      const now = (await chrome.storage.local.get(key))[key];
      await chrome.storage.local.set({ [key]: noteRequest(now, Date.now(), outcome) });
      return { answer: { status: r.status, text: r.text, outcome } };
    });
    if (got.answer) return got.answer;
    if (kind === "lookup" && got.wait > 3000) return null;
    onWait({ until: Date.now() + got.wait, why: got.why });
    await new Promise((r) => setTimeout(r, Math.min(got.wait, 1000)));
  }
}

/** The forum's preview of a text: the request through the page (its form's fields, the preview action). */
export const postPreview = (/** @type {[string, string][]} */ body) => send("post", { body });
/** A name lookup (the forum's own @mention address). @param {string} url */
export const getLookup = (url) => send("get", { url });
