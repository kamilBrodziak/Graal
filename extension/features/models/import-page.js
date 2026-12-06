// Import page (#/import): your already published models (Printables descriptions + MakerWorld links and dates) as
// models, once, to set MyGrail up. Built from components: <g-import-page>; what it shares is import-data.js.
import { load } from "../../core/ui/component/component.js";
import { openImport } from "./import-data.js";

await load(new URL("./components/importPage/importPage.js", import.meta.url));

export function renderImport($view) {
  openImport();
  $view.replaceChildren(document.createElement("g-import-page"));
}
