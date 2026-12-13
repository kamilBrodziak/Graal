// The Graal tab: the router (#/…) and app-wide listeners. The pages are app/routes.js (each loaded the first time
// it's opened); first start and reconnect: app/setup.js. A page module exports `page`:
//   { tag: "g-…-page",
//     open?(at)  – before it's drawn; at = { params (the pattern's :names), query (?…), redraw (draw it again) };
//                  returns nothing, or { element } (drawn instead of <tag>: "not found") and / or { after($view) }
//                  (once it's drawn: scroll to a row, reveal a field),
//     refresh?() – data changed elsewhere, beyond what drawing it again shows (the model page's own copy) }
// Data changed elsewhere (Sync, the capture panel, another tab) is shown in place (refresh): every component draws
// again, so open rows, the scroll position and your field stay.
import { toast } from "../core/ui/dom.js";
import { load, renderAll } from "../core/ui/component/component.js";
import { matchRoute } from "../core/ui/router.js";
import { ROUTES } from "./routes.js";
import {
  state,
  init,
  reloadBgg,
  applySiteResults,
  applyPurchases,
  applyQueued,
  applyTaughtPortals,
  applyListedOffers,
  syncForumProfiles,
} from "./state.js";
import { bumpData, rs } from "./reactive-state.js";
import { routeOn, routeFeature } from "./features.js";
import { effect } from "../core/vendor/reactivity.js";
import { syncShopProfiles } from "../features/orders/panel-sync.js";
import { refreshBadge } from "../features/log/log-data.js";
import { runSync, syncDue } from "../features/sync/sync.js";
import { renderSetup, renderReconnect, renderProfiles, renderNewProfile } from "./setup.js";
import { readProfiles, NEW_PROFILE } from "./profiles.js";
import { setLanguage, moduleLabels, format } from "../core/ui/component/labels.js";
import { afterUpdate, checkForUpdate, announceOnce } from "../features/update/update-data.js";

// the toasts' words (app.labels.json)
const labels = await moduleLabels(import.meta.url);
await load(new URL("./components/pageError/pageError.js", import.meta.url));
// the sidebar's status line (core/data/autosave.js: how the last save went)
await load(new URL("./components/saveStatus/saveStatus.js", import.meta.url));
// the sidebar's "Tip" button, above ↻ Sync
await load(new URL("./components/tipJar/tipJar.js", import.meta.url));
// the sidebar's 👁: privacy on / off (Settings › Features)
await load(new URL("./components/privacyToggle/privacyToggle.js", import.meta.url));
// the sidebar's profile: open another one, New profile
await load(new URL("./components/profileSwitch/profileSwitch.js", import.meta.url));

export const $view = document.getElementById("view");
/** The focused element, inside components too (document.activeElement is the component then). */
const focused = () => {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
/** You're in a field: a redraw now would take your cursor away. */
const typing = () => !!focused()?.matches?.("input, textarea, select, [contenteditable]");
let ready = false;
/** The folders are set up (setup.js): Sync and storage changes may run. */
export const markReady = () => (ready = true);

export async function route() {
  const hash = location.hash || "#/";
  // a page's "leave?" check (the editor's unsaved changes) belongs to the page drawn until now: the page drawn
  // next sets its own
  window.__beforeLeave = null;
  document
    .querySelectorAll("[data-nav]")
    .forEach((a) =>
      a.classList.toggle(
        "active",
        hash === a.getAttribute("href") ||
          (a.dataset.nav === "library" && hash.startsWith("#/model")) ||
          (a.dataset.nav === "templates" && hash.startsWith("#/templates")) ||
          (a.dataset.nav === "inserts" && hash.startsWith("#/insert")) ||
          (a.dataset.nav === "sell" && hash.startsWith("#/sell")) ||
          (a.dataset.nav === "settings" && /^#\/(settings|import)/.test(hash)),
      ),
    );
  if (!ready) {
    // the sidebar's profile switch as soon as the profile is known, while its data still loads
    const s = await init({ opened: () => readProfiles().catch((e) => console.error("Graal: profiles", e)) });
    if (s === "setup") return renderSetup();
    if (s === "reconnect") return renderReconnect();
    if (s === "profile") return renderProfiles();
    // a profile just created: what you'll use and its models folder first
    if (sessionStorage.getItem(NEW_PROFILE)) {
      sessionStorage.removeItem(NEW_PROFILE);
      return renderNewProfile();
    }
    ready = true;
    setLanguage(state.settings.uiLanguage); // the components' labels
    if (state.loadErrors.length) toast(state.loadErrors.join(" · "), "error");
    showLastSync();
    showFeatures();
    showUpdates();
    // Settings › Sync: by itself when it's due (no dialog; a toast says what it did), then shown in place
    if (syncDue(state.settings)) runSync(refresh, { auto: true });
  }
  // the sidebar's New profile: the profiles, with the way back
  if (hash === "#/profiles") return renderProfiles();
  // the sidebar's count of log entries that want a look
  refreshBadge();
  // an address no route has: the models
  const to = matchRoute(ROUTES, hash) || matchRoute(ROUTES, "#/");
  // the start page is the models: with them turned off, the games
  if (to.pattern === "" && !routeOn(state.settings, "")) return void location.replace("#/games");
  // a page of a part that's turned off (Settings › Features): said, with the way to turn it on
  if (!routeOn(state.settings, to.pattern)) {
    current = null;
    const off = Object.assign(document.createElement("g-page-error"), { feature: routeFeature(to.pattern) });
    return void $view.replaceChildren(off);
  }
  try {
    const { page } = await to.route();
    // another address while the page loaded: that one is drawn instead
    if ((location.hash || "#/") !== hash) return;
    const r = page.open?.({ params: to.params, query: to.query, redraw: route }) || {};
    $view.replaceChildren(r.element || document.createElement(page.tag));
    current = page;
    if (!r.after) return;
    await Promise.resolve(); // the page drawn (one batch of renders, renderedCallbacks included)
    r.after($view);
  } catch (e) {
    console.error(e);
    current = null;
    $view.replaceChildren(Object.assign(document.createElement("g-page-error"), { error: e.message }));
  }
}

/** the page shown (its module's `page`) */
let current = null;
let refreshing = false;

/**
 * Data changed elsewhere (Sync, the capture panel, a site's results, another tab): the page shows it in place –
 * every component draws again (and the page's own refresh), so open rows, the scroll position and your place stay.
 * While you're in a field it waits until you leave it (a redraw would put back the value you're changing).
 */
function refresh() {
  if (refreshing || !ready) return;
  refreshing = true;
  const run = () => {
    if (typing()) return void document.addEventListener("focusout", () => setTimeout(run), { once: true });
    refreshing = false;
    bumpData();
    renderAll();
    current?.refresh?.();
  };
  run();
}

document.getElementById("sync").addEventListener("click", () => ready && runSync(refresh));

/**
 * Updates (features/update): once after Graal was updated, What's new over the page; a newer release on GitHub
 * (looked for once a day) is said once, Settings offers it.
 */
async function showUpdates() {
  try {
    const releases = await afterUpdate();
    if (releases.length) {
      await load(new URL("./components/whatsNew/whatsNew.js", import.meta.url));
      const dialog = Object.assign(document.createElement("g-whats-new"), { releases });
      dialog.addEventListener("close", () => dialog.remove());
      document.body.append(dialog);
      refreshBadge();
    }
    await checkForUpdate();
    const version = await announceOnce();
    if (version) toast(format(labels.updateAvailable, { version }));
  } catch (e) {
    console.error("Graal: updates", e);
  }
}

/**
 * The sidebar's pages of the parts turned on (Settings › Features, app/features.js): flipping a switch shows or hides
 * them at once; the page you're on goes when its part is turned off.
 */
function showFeatures() {
  let first = true;
  effect(() => {
    const s = rs.settings;
    JSON.stringify(s.features); // every switch
    document.querySelectorAll("[data-route]").forEach((a) => (a.hidden = !routeOn(s, a.dataset.route)));
    const to = matchRoute(ROUTES, location.hash || "#/");
    // the first time, route() is drawing the page itself
    if (!first && to && !routeOn(s, to.pattern)) queueMicrotask(route);
    first = false;
  });
}

/** "Last synced: 30 Nov, 15:40" next to ↻ Sync. */
function showLastSync() {
  const at = state.settings.lastSync;
  document.getElementById("lastSync").textContent = at
    ? format(labels.lastSynced, {
        at: new Date(at).toLocaleString(undefined, {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }),
      })
    : labels.notSynced;
}
window.addEventListener("mg:synced", showLastSync);
// publish results recorded on the sites while the app is open
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local") return;
  // another profile opened (here or in another tab): this tab opens again on it (app/profiles.js)
  if (ch.profile) return location.reload();
  if (!ready) return;
  // one at a time (a burst of changes doesn't apply the same queue twice); a failure is shown, the queue stays
  panelWork = panelWork
    .then(() => onPanelChange(ch))
    .catch((e) => {
      console.error(e);
      toast(format(labels.cantApplyPanel, { error: e.message }), "error");
    });
});
let panelWork = Promise.resolve();
async function onPanelChange(ch) {
  // a site profile saved in the capture panel: into the config folder (shops.json)
  if (ch.shopProfiles) await syncShopProfiles(state.store);
  // a forum recognised, taught or taken off (the rich editor, features/forum-editor): into forums.json
  if (ch.forumProfiles) await syncForumProfiles();
  // rules taught / practice pages saved in the capture panel that it couldn't write itself
  if (Object.keys(ch).some((k) => (k.startsWith("ruleChange:") || k.startsWith("training:")) && ch[k].newValue))
    await applyQueued();
  // the capture panel saved an order straight into bgg.json: read it again and show it
  if (ch.bggChangedAt?.newValue) {
    await reloadBgg();
    toast(labels.orderAdded);
    refresh();
  }
  // purchases saved by the order-capture panel on a shop's page
  if (Object.keys(ch).some((k) => k.startsWith("purchase:") && ch[k].newValue)) {
    const n = await applyPurchases();
    if (n) {
      toast(format(labels.purchasesAdded, { n }));
      refresh();
    }
  }
  // a portal taught in the teaching panel: into portals.json (Settings › Portals shows it)
  if (Object.keys(ch).some((k) => k.startsWith("portalTaught:") && ch[k].newValue)) {
    const names = await applyTaughtPortals(rs.portals);
    if (names.length) toast(format(labels.portalTaught, { portals: names.join(", ") }));
  }
  // a listing seen after putting an offer up on a portal: into the offer (Sell)
  if (Object.keys(ch).some((k) => k.startsWith("portalListed:") && ch[k].newValue)) {
    const done = await applyListedOffers(rs.sell);
    if (done.length) toast(format(labels.listed, { n: done.length }));
  }
  if (!Object.keys(ch).some((k) => k.startsWith("result:") && ch[k].newValue)) return;
  const done = await applySiteResults();
  if (!done.length) return;
  toast(format(labels.recordedOn, { models: done.map((m) => m.title).join(", ") }));
  refresh();
}

// a config file had changed elsewhere (another app tab, an edit by hand): the save merged it in, so show it
window.addEventListener("mg:file-merged", (e) => {
  const { path, conflicts = [] } = e.detail || {};
  const n = conflicts.length;
  toast(n ? format(labels.mergedBoth, { path, n }) : format(labels.merged, { path }));
  refresh();
});

window.addEventListener("hashchange", (e) => {
  // staying: the address goes back to the page you're on
  if (window.__beforeLeave && !window.__beforeLeave())
    return history.replaceState(null, "", new URL(e.oldURL).hash || "#/");
  route();
});
route();
