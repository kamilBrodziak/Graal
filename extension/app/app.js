// The MyGrail tab: the router (#/…) and app-wide listeners. Pages:
//   app/setup.js (first start, reconnect) · app/prepare.js (#/prepare) · features/settings/settings-page.js (#/settings/<tab>)
//   features/models/models-page.js (#/) · model-page.js (#/model/…) · template-page.js · import-page.js · plans-page.js
//   features/games/games-page.js (#/games) · features/orders/orders-page.js (#/orders) · features/log/log-page.js (#/log)
import { toast } from "../core/ui/dom.js";
import { load } from "../core/ui/component/component.js";
import { state, init, reloadBgg, applySiteResults, applyPurchases, applyQueued } from "./state.js";
import { syncShopProfiles } from "../features/orders/panel-sync.js";
import { renderModel, newModel } from "../features/models/model-page.js";
import { renderTemplatePage } from "../features/models/template-page.js";
import { renderImport } from "../features/models/import-page.js";
import { renderGames } from "../features/games/games-page.js";
import { renderPlans } from "../features/models/plans-page.js";
import { renderOrders } from "../features/orders/orders-page.js";
import { renderLog, refreshBadge } from "../features/log/log-page.js";
import { runSync, syncDue } from "../features/sync/sync.js";
import { renderPrepare } from "./prepare.js";
import { renderSetup, renderReconnect } from "./setup.js";
import { renderModels } from "../features/models/models-page.js";
import { renderSettings } from "../features/settings/settings-page.js";
import { setLanguage, moduleLabels, format } from "../core/ui/component/labels.js";

// the toasts' words (app.labels.json)
const labels = await moduleLabels(import.meta.url);
await load(new URL("./components/pageError/pageError.js", import.meta.url));
// the sidebar's status line (core/data/autosave.js: how the last save went)
await load(new URL("./components/saveStatus/saveStatus.js", import.meta.url));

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
          (a.dataset.nav === "settings" && /^#\/(settings|import)/.test(hash)),
      ),
    );
  if (!ready) {
    const s = await init();
    if (s === "setup") return renderSetup();
    if (s === "reconnect") return renderReconnect();
    ready = true;
    setLanguage(state.settings.uiLanguage); // the components' labels
    if (state.loadErrors.length) toast(state.loadErrors.join(" · "), "error");
    showLastSync();
    // Settings › Sync: by itself when it's due (no dialog; a toast says what it did)
    // when it ends, the page is redrawn with what it found – unless you're typing (the form would lose your place)
    if (syncDue(state.settings)) runSync(() => !typing() && route(), { auto: true });
  }
  // the sidebar's count of log entries that want a look
  refreshBadge();
  // "?…" after a page: its parameters (the Orders page's "?add=" / "?open="), not part of its name
  const [, page, arg] = hash.split("?")[0].split("/");
  try {
    if (!page) return renderModels($view);
    if (page === "model" && arg === "new") return newModel($view);
    if (page === "model") return renderModel($view, decodeURIComponent(arg));
    if (page === "template") return renderTemplatePage($view);
    if (page === "import") return renderImport($view);
    if (page === "games") return renderGames($view);
    if (page === "plans") return renderPlans($view);
    if (page === "orders") return renderOrders($view);
    if (page === "log") return renderLog($view);
    if (page === "prepare") return renderPrepare(hash.split("/").slice(2));
    if (page === "settings") return renderSettings($view, arg);
    renderModels($view);
  } catch (e) {
    console.error(e);
    $view.replaceChildren(Object.assign(document.createElement("g-page-error"), { error: e.message }));
  }
}

document.getElementById("sync").addEventListener("click", () => ready && runSync(() => route()));

/** "Last synced: 30 Nov, 15:40" next to ↻ Sync. */
function showLastSync() {
  const at = state.settings.lastSync;
  document.getElementById("lastSync").textContent = at
    ? `Last synced: ${new Date(at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
    : "Not synced yet";
}
window.addEventListener("mg:synced", showLastSync);
// publish results recorded on the sites while the app is open
chrome.storage.onChanged.addListener((ch, area) => {
  if (!ready || area !== "local") return;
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
  // rules taught / practice pages saved in the capture panel that it couldn't write itself
  if (Object.keys(ch).some((k) => (k.startsWith("ruleChange:") || k.startsWith("training:")) && ch[k].newValue))
    await applyQueued();
  // the capture panel saved an order straight into bgg.json: read it again (and redraw unless you're typing)
  if (ch.bggChangedAt?.newValue) {
    await reloadBgg();
    toast(labels.orderAdded);
    if (!typing() && /^#\/(games|orders)/.test(location.hash || "")) route();
  }
  // purchases saved by the order-capture panel on a shop's page
  if (Object.keys(ch).some((k) => k.startsWith("purchase:") && ch[k].newValue)) {
    const n = await applyPurchases();
    if (n) {
      toast(format(labels.purchasesAdded, { n }));
      if ((location.hash || "").startsWith("#/games")) route();
    }
  }
  if (!Object.keys(ch).some((k) => k.startsWith("result:") && ch[k].newValue)) return;
  const done = await applySiteResults();
  if (done.length) toast(format(labels.recordedOn, { models: done.map((m) => m.title).join(", ") }));
}

// a config file had changed elsewhere (another app tab, an edit by hand): the save merged it in, so show it
window.addEventListener("mg:file-merged", (e) => {
  const { path, conflicts = [] } = e.detail || {};
  const n = conflicts.length;
  toast(
    n
      ? `${path} was changed elsewhere too: merged (${n} value${n > 1 ? "s" : ""} changed in both places: kept this tab's)`
      : `${path} was changed elsewhere too: merged`,
  );
  if (!typing()) route();
});

window.addEventListener("hashchange", (e) => {
  // staying: the address goes back to the page you're on
  if (window.__beforeLeave && !window.__beforeLeave())
    return history.replaceState(null, "", new URL(e.oldURL).hash || "#/");
  route();
});
route();
