// #/prepare: builds a publish job for a site panel that couldn't read the folders itself, then returns to its tab.
import { h, clear } from "../core/ui/dom.js";
import { state } from "./state.js";
import { buildJob } from "../features/publish/job.js";
import { $view } from "./app.js";

/* ---------- job for a site panel that couldn't read the folders itself ---------- */

export async function renderPrepare([site, id, mode, tabId]) {
  const model = state.models.find((m) => m.id === decodeURIComponent(id || ""));
  const msg = h("p", "Preparing…");
  const btn = h("button.primary", { hidden: true }, "Allow access and prepare");
  clear(
    $view,
    h(
      "div.center.card",
      h("h1", "Preparing for the site panel"),
      h("p.muted", model ? model.title : "Model not found"),
      msg,
      btn,
    ),
  );
  if (!model) return;
  const go = async () => {
    try {
      await buildJob(state, site, model, { mode, report: (t) => (msg.textContent = t || "Done.") });
      msg.textContent = "Done – back to the site…";
      setTimeout(() => chrome.runtime.sendMessage({ type: "focusTab", tabId }), 400);
    } catch (e) {
      if (e.name === "NeedsPermission") {
        msg.textContent = e.message;
        btn.hidden = false;
      } else msg.textContent = `Couldn't prepare it: ${e.message}`;
    }
  };
  btn.onclick = () => ((btn.hidden = true), go());
  go();
}
