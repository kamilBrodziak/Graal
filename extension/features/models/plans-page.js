// Plans page (#/plans): future updates of existing inserts and new inserts – the game, what the insert will cover
// (expansions, ALL IN, upgrades), a text in each language – saved in plans.json; the forum post's "plans" sections list
// the open ones. Create model / Update model turns a plan into a model. Built from components
// (docs/component-framework.md): <g-plans-page> and the components it uses; what they share is in plans-data.js.
// A model's "translate this plan" link (state.focusKey "plan:<id>") opens that plan with its text in view.
import { load } from "../../core/ui/component/component.js";
import { reveal } from "../../core/ui/marks.js";
import { state } from "../../app/state.js";
import { view, plans } from "./plans-data.js";

await load(new URL("./components/plansPage/plansPage.js", import.meta.url));

export async function renderPlans($view) {
  const key = state.focusKey?.startsWith("plan:") ? state.focusKey : "";
  delete state.focusKey;
  const p = key && plans().items.find((x) => `plan:${x.id}` === key);
  if (p) {
    view.tab = p.done ? "done" : p.kind;
    if (!p.done) view.open.add(p.id);
  }
  $view.replaceChildren(document.createElement("g-plans-page"));
  if (!p) return;
  await Promise.resolve(); // the page drawn (one batch of renders, renderedCallbacks included)
  reveal(key);
}
