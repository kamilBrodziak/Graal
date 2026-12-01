// Models page (#/): your models as cards, and the Statistics tab (downloads, likes, makes from Printables and
// MakerWorld, as Sync reads them). Built from components (components/, docs/component-framework.md): <g-models-page>
// and the components it uses; what they share is in models-data.js, the numbers' logic in stats.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/modelsPage/modelsPage.js", import.meta.url));

export function renderModels($view) {
  $view.replaceChildren(document.createElement("g-models-page"));
}
