// @ts-check
// The fill panel's state (an iframe on a sale portal's page: ../page/teach.js puts it there, page/fill-mode.js
// before it): the fill job the app made (chrome.storage `portalFill`, ../fill.js fillJob), the screen it's on, what
// each field got – and the steps: start over (the portal offers to continue an unfinished offer), fill a screen's
// fields, press its "next", note the listing's address once you published. The form's final button is never pressed.
import { reactive, toRaw } from "../../../core/vendor/reactivity.js";
import { kvGet } from "../../../core/data/store.js";
import { busy } from "../../../core/async.js";
import { send } from "../teach/bridge.js";
import { valueFor } from "../fill.js";
import { FINAL_WORDS } from "../teaching.js";

export const fp = reactive({
  /** @type {any} */ job: null,
  none: false,
  ready: false,
  busy: false,
  /** @type {{ id: string, name: string, state: string, why: string, text: string }[]} */ rows: [],
  /** @type {{ key: string, kind: string, vars: any } | null} */ note: null,
  listing: "",
  saved: false,
});

const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** The job's place kept for the next page load (a screen's "next" may load a new page). @param {any} patch */
async function keep(patch) {
  Object.assign(fp.job, patch);
  const { portalFill: now } = await chrome.storage.local.get("portalFill");
  if (now) await chrome.storage.local.set({ portalFill: { ...now, ...patch } });
}

/** The current screen's fields as rows (nothing done yet). */
function rowsFor() {
  const sc = fp.job.screens[fp.job.screen] || { fields: [] };
  fp.rows = sc.fields.map((/** @type {any} */ f) => ({ id: f.id, name: f.name || "", state: "", why: "", text: "" }));
}

/** The job from chrome.storage -> false when there's none (the panel says so). */
export async function init() {
  const { portalFill: j } = await chrome.storage.local.get("portalFill");
  if (!j?.screens?.length) return false;
  fp.job = j;
  fp.listing = j.listed || "";
  rowsFor();
  fp.ready = true;
  return true;
}

export const screen = () => fp.job.screens[fp.job.screen] || null;
export const lastScreen = () => fp.job.screen >= fp.job.screens.length - 1;

/** The offer's photos (IndexedDB fillfile:<n>, put there by the app). */
async function photos() {
  const out = [];
  for (let i = 0; i < (fp.job.photos || 0); i++) {
    const f = await kvGet(`fillfile:${i}`);
    if (f) out.push(f);
  }
  return out;
}

/** Fill the screen's fields, in the taught order (on the first screen, "start over" first when the portal offers it). */
export const fillScreen = () =>
  busy(fp, "busy", async () => {
    fp.note = null;
    const j = fp.job;
    if (j.screen === 0 && j.startOver && !j.startedOver) {
      const found = await send("check", { sels: { s: j.startOver.sel } });
      if (found?.s) {
        await send("pressButton", { sel: j.startOver.sel, final: FINAL_WORDS });
        await wait(1500);
      }
      await keep({ startedOver: true });
    }
    const fields = screen()?.fields || [];
    let files = null;
    for (let i = 0; i < fields.length; i++) {
      const f = toRaw(fields[i]);
      const row = fp.rows[i];
      const v = valueFor(f, j);
      if (v.skip) {
        Object.assign(row, { state: "skip", why: v.skip });
        continue;
      }
      if (v.files && !files) files = await photos();
      const r = await send("tryField", {
        rule: f,
        value: v.value ?? "",
        files: v.files ? files : null,
        html: f.id === "description" && j.offer.format === "html",
        final: FINAL_WORDS,
      });
      if (r?.ok)
        Object.assign(row, { state: "ok", why: "", text: v.files ? String(files?.length || 0) : v.value || "" });
      else Object.assign(row, { state: "error", why: r?.error || "failed", text: r?.text || r?.__error || "" });
      await wait(400);
    }
    fp.note = { key: lastScreen() ? "filledLast" : "filled", kind: "ok", vars: { final: j.final?.text || "" } };
  });

/** Press the screen's "next" (never the final button): the next screen's fields come up (here, or on the new page). */
export const nextScreen = () =>
  busy(fp, "busy", async () => {
    const sc = screen();
    if (!sc?.next) return;
    const at = fp.job.screen;
    await keep({ screen: at + 1 });
    const r = await send("pressButton", { sel: sc.next.sel, final: FINAL_WORDS });
    if (!r?.ok) {
      await keep({ screen: at });
      fp.note = { key: r?.error === "notFound" ? "noNext" : "failed", kind: "warn", vars: { error: r?.__error || "" } };
      return;
    }
    // a form on one page: the next screen's fields are here now
    await wait(1200);
    rowsFor();
  });

/** The address of the page you're on as the listing's (after publishing, on your new offer's page). */
export async function useThisPage() {
  const w = await send("where");
  fp.listing = w?.url || "";
}

/** The listing's address noted for the app (it records it on the offer: fill-sync.js applyListed). */
export async function saveListing() {
  const url = fp.listing.trim();
  if (!/^https?:\/\//.test(url)) {
    fp.note = { key: "badUrl", kind: "warn", vars: {} };
    return;
  }
  await chrome.storage.local.set({
    [`portalListed:${fp.job.offerId}:${fp.job.portal.id}`]: { url, at: new Date().toISOString() },
  });
  await keep({ listed: url });
  fp.saved = true;
  fp.note = { key: "listingSaved", kind: "ok", vars: {} };
}
