// Template page (#/template): the description template – titles, variables, sections, translations, versions – with
// a preview on sample data. Built from components (components/, docs/component-framework.md): <g-template-page> and
// the components it uses; what they share is template-data.js. Opened from a model's "translate in the template"
// link, it shows that field (state.templateFocus).
import { load } from "../../core/ui/component/component.js";
import { openTemplate, goToKey } from "./template-data.js";

await load(new URL("./components/templatePage/templatePage.js", import.meta.url));

export function renderTemplatePage($view) {
  const focus = openTemplate();
  $view.replaceChildren(document.createElement("g-template-page"));
  if (focus) goToKey(focus);
}
