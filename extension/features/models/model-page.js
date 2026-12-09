// Model page (#/model/<id>, #/model/new): a model's listing – the form (Basics, Files & photos, Numbers, Description,
// Tags & notes), its numbers on the sites, the preview, publishing. Built from components (components/,
// docs/component-framework.md): <g-model-page> and the components it uses; what they share is model-data.js.
import { load } from "../../core/ui/component/component.js";
import { newId } from "../../core/id.js";
import { state, latestTemplate } from "../../app/state.js";
import { emptyModel } from "./template.js";
import { openModel, mp } from "./model-data.js";

await load(new URL("./components/modelPage/modelPage.js", import.meta.url));
await load(new URL("../../app/components/pageError/pageError.js", import.meta.url));

export const page = {
  tag: "g-model-page",
  /** #/model/new: an empty model (with the game when it came from the Games page's "+ model"); #/model/<id>: a copy
   * of the model (saved by itself after every change) – or "not found". */
  open({ params }) {
    if (params.id === "new") return void openModel(emptyFor(), true);
    const found = state.models.find((m) => m.id === params.id);
    if (!found) return { element: Object.assign(document.createElement("g-page-error"), { modelId: params.id }) };
    openModel(structuredClone(found), false);
  },
  /** Sync or a site changed the model: shown again from the saved one – unless a change of yours isn't saved yet
   * (its save merges with what changed on disk). */
  refresh() {
    const m = mp.model;
    if (!m || mp.dirty || m.id.startsWith("new-")) return;
    const found = state.models.find((x) => x.id === m.id);
    if (found) openModel(structuredClone(found), false);
  },
};

function emptyFor() {
  const m = emptyModel(newId("new-"), latestTemplate());
  m.sections.closing = {};
  m.customTitle = false;
  const g = state.pendingGame && state.bgg.items[state.pendingGame];
  delete state.pendingGame;
  if (g) {
    m.game = g.name;
    m.bggId = g.id;
  }
  return m;
}
