// Settings page (#/settings, #/settings/<tab>): folders, accounts, publishing, languages, currencies, materials, Sync –
// a tab each. Built from components (docs/component-framework.md): <g-settings-page> and the components it uses; what
// they share is settings-data.js. The defaults and how a loaded settings.json is completed: app/settings.js.
import { load } from "../../core/ui/component/component.js";
import { openSettings, onRedraw } from "./settings-data.js";

await load(new URL("./components/settingsPage/settingsPage.js", import.meta.url));

export const page = {
  tag: "g-settings-page",
  /** another config folder picked: the page is opened again from it (redraw) */
  open({ params, redraw }) {
    onRedraw(redraw);
    openSettings(params.tab);
  },
};
