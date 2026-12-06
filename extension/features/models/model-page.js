// Model page (#/model/<id>, #/model/new): a model's listing – the form (Basics, Files & photos, Numbers, Description,
// Tags & notes), its numbers on the sites, the preview, publishing. Built from components (components/,
// docs/component-framework.md): <g-model-page> and the components it uses; what they share is model-data.js.
import { load } from "../../core/ui/component/component.js";
import { newId } from "../../core/id.js";
import { state, latestTemplate } from "../../app/state.js";
import { emptyModel } from "./template.js";
import { openModel } from "./model-data.js";

await load(new URL("./components/modelPage/modelPage.js", import.meta.url));
await load(new URL("../../app/components/pageError/pageError.js", import.meta.url));

const mount = ($view) => $view.replaceChildren(document.createElement("g-model-page"));

/** #/model/new: an empty model (with the game when it came from the Games page's "+ model"). */
export function newModel($view) {
  const m = emptyModel(newId("new-"), latestTemplate());
  m.sections.closing = {};
  m.customTitle = false;
  const g = state.pendingGame && state.bgg.items[state.pendingGame];
  delete state.pendingGame;
  if (g) {
    m.game = g.name;
    m.bggId = g.id;
  }
  openModel(m, true);
  mount($view);
}

/** #/model/<id>: a copy of the model (saved by itself after every change). */
export function renderModel($view, id) {
  const found = state.models.find((m) => m.id === id);
  if (!found) {
    $view.replaceChildren(Object.assign(document.createElement("g-page-error"), { modelId: id }));
    return;
  }
  openModel(structuredClone(found), false);
  mount($view);
}
