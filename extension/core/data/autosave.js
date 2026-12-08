// Saving by itself: a page's data is saved a moment after it changes (a burst of changes once), and the sidebar's
// status line (app/components/saveStatus: <g-save-status>) shows how that went – unsaved, saved at, not saved yet
// (and why), or a failure (also a toast). This module has no words: it records what happened in `saveStatus`; the
// component words it in the app's language.
//
//   export const persist = autosave(async () => { await savePlans(); }, { what: "plans" });
//   persist();          // something changed: "Unsaved changes…", saved after `delay` ms
//   persist.flush();    // save now (leaving the page, opening another version)
//
// save() may return { blocked: "reason", ...values } (nothing saved yet: the data isn't ready, e.g. a new model
// without a title; it's tried again after the next change) or { notice: "key", ...values } (saved, and something to
// tell: a new template version).
import { reactive, watch } from "../vendor/reactivity.js";

/**
 * The latest save's outcome, for the status line. state: "" | "unsaved" | "saved" | "blocked" | "failed" | "note";
 * what: whose data ("" the collection / settings / a model, "plans", "template"); reason: a blocked save's or a
 * notice's key; values: what its words need; seq: bumped on every report (a toast once per report).
 */
export const saveStatus = reactive({ state: "", what: "", at: 0, error: "", reason: "", values: {}, note: "", seq: 0 });

const report = (patch) =>
  Object.assign(saveStatus, { what: "", error: "", reason: "", values: {}, note: "" }, patch, {
    seq: saveStatus.seq + 1,
  });

/** Text in the status line instead of a save's state (publishing's progress); "" clears it. */
export const statusNote = (note) => report({ state: note ? "note" : "", note });

/** A save done some other way failed: the status line and a toast say so. */
export const saveFailed = (error, what = "") =>
  report({ state: "failed", what, error: error?.message || String(error) });

/**
 * Saves with `save()` `delay` ms after the last change. -> a function to call after a change (`.quiet()`: a change
 * that isn't worth "Unsaved changes…", e.g. bookkeeping), with `.flush()` (save now, if anything changed; resolves
 * when done), `.cancel()` and `.state` (reactive: `dirty` while a change isn't saved).
 * @param {() => Promise<any>} save @param {{ delay?: number, what?: string }} [options]
 */
export function autosave(save, { delay = 500, what = "" } = {}) {
  const state = reactive({ dirty: false });
  let timer = null;
  let changes = 0;
  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (!state.dirty) return;
    const seen = changes;
    try {
      // called right away (no await before it): it reads the data as it is now
      const r = await save();
      if (r?.blocked) return report({ state: "blocked", what, reason: r.blocked, values: r });
      // a change made while saving is saved next time
      if (changes === seen) state.dirty = false;
      report({ state: "saved", what, at: Date.now(), reason: r?.notice || "", values: r || {} });
    } catch (e) {
      console.error(e);
      saveFailed(e, what);
    }
  }
  const changed = (quiet) => {
    changes++;
    state.dirty = true;
    if (!quiet) report({ state: "unsaved", what });
    clearTimeout(timer);
    timer = setTimeout(flush, delay);
  };
  const touch = () => changed(false);
  /** Forget what wasn't saved (the page opens other data; a blocked save stays unsaved). */
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    state.dirty = false;
  };
  return Object.assign(touch, { quiet: () => changed(true), flush, cancel, state });
}

/**
 * A deep watch over `source` that calls `fn` once per burst of changes, after the code making them is done (a
 * microtask). The watch in this package runs on every single change, synchronously, and reads all of `source` again
 * each time: here that runs once per burst too. -> stop()
 */
export function watchBurst(source, fn) {
  let queued = false;
  return watch(source, () => fn(), {
    deep: true,
    scheduler: (job, first) => {
      if (first) return job();
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        job();
      });
    },
  });
}
