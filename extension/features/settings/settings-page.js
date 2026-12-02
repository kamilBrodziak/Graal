// Settings page (#/settings, #/settings/<tab>): folders, accounts, publishing, languages, currencies, materials, Sync –
// a tab each. Built from components (docs/component-framework.md): <g-settings-page> and the components it uses; what
// they share is settings-data.js. The defaults and how a loaded settings.json is completed: app/settings.js.
import { load } from "../../core/ui/component/component.js";
import { openSettings, onRedraw } from "./settings-data.js";

await load(new URL("./components/settingsPage/settingsPage.js", import.meta.url));

export function renderSettings($view, tab) {
  onRedraw(() => renderSettings($view));
  openSettings(tab);
  $view.replaceChildren(document.createElement("g-settings-page"));
}
