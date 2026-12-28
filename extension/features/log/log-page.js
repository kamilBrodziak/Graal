// The Log's own address (#/log): it's in Settings (#/settings/log), so that opens on it. What Graal did on its own or for
// you (the config folder's logs/activity-YYYY-MM.json, written with state.store.log) – purchases applied, merges with
// changes made elsewhere, migrations, rechecks, fixes, rules taught, publishing: <g-log-page>; what its components share
// is in log-data.js.
import { page as settings } from "../settings/settings-page.js";

export const page = {
  tag: "g-settings-page",
  open() {
    settings.open({ params: { tab: "log" } });
  },
  refresh: settings.refresh,
};
