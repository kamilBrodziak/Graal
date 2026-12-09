// Log page (#/log): what MyGrail did on its own or for you (the config folder's logs/activity-YYYY-MM.json, written
// with state.store.log) – purchases applied, merges with changes made elsewhere, migrations, rechecks, fixes, rules
// taught, publishing. Built from components (docs/component-framework.md): <g-log-page> and the components it uses;
// what they share is in log-data.js.
import { load } from "../../core/ui/component/component.js";
import { loadLog } from "./log-data.js";

await load(new URL("./components/logPage/logPage.js", import.meta.url));

export const page = {
  tag: "g-log-page",
  open() {
    loadLog();
  },
  /** new entries (a purchase applied, a merge): read again */
  refresh() {
    loadLog();
  },
};
