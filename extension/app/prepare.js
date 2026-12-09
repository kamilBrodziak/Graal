// #/prepare: builds a publish job for a site panel that couldn't read the folders itself, then returns to its tab.
// The screen is <g-prepare-screen>; this module runs the job and keeps its state (the reactive `job` it shows).
import { load } from "../core/ui/component/component.js";
import { reactive } from "../core/vendor/reactivity.js";
import { state } from "./state.js";
import { buildJob } from "../features/publish/job.js";

await load(new URL("./components/prepareScreen/prepareScreen.js", import.meta.url));

export const page = {
  tag: "g-prepare-screen",
  /** #/prepare/<site>/<model id>/<mode>/<the panel's tab id> */
  open({ params }) {
    return { element: prepare(params) };
  },
};

function prepare({ site, id, mode, tabId }) {
  const model = state.models.find((m) => m.id === id);
  const job = reactive({
    found: Boolean(model),
    modelId: model?.id || "",
    modelTitle: model?.title || "",
    status: "working", // working · access (folder access to allow) · failed · done
    text: "",
    run,
  });
  if (model) run();

  async function run() {
    job.status = "working";
    job.text = "";
    try {
      await buildJob(state, site, model, { mode, report: (t) => (job.text = t || "") });
      job.status = "done";
      setTimeout(() => chrome.runtime.sendMessage({ type: "focusTab", tabId }), 400);
    } catch (e) {
      job.status = e.name === "NeedsPermission" ? "access" : "failed";
      job.text = e.message;
    }
  }
  return Object.assign(document.createElement("g-prepare-screen"), { job });
}
