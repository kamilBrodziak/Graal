// #/log: what MyGrail did on its own or for you (the config folder's logs/activity-YYYY-MM.json, written with
// state.store.log): purchases applied, merges with changes made elsewhere, migrations, rechecks, fixes, rules
// taught. Newest first, the last three months; a kind filter; details on click.
import { h, clear } from "../core/ui/dom.js";
import { state } from "./state.js";

const KINDS = {
  purchase: "Captured orders",
  merge: "Merged changes",
  migration: "Data clean-ups",
  recheck: "Rechecks",
  fix: "Fixes",
  rules: "Rules taught",
  publish: "Publishing",
};
let kind = ""; // the filter, kept while the app is open

export async function renderLog($view) {
  const list = h("div.loglist", h("p.muted", "Reading…"));
  const pick = h(
    "select",
    { style: { width: "auto" }, onchange: (e) => ((kind = e.target.value), draw()) },
    [["", "Everything"], ...Object.entries(KINDS)].map(([v, l]) => h("option", { value: v, selected: v === kind }, l)),
  );
  clear(
    $view,
    h("div.toolbar", h("h1.grow", "Activity"), pick),
    h(
      "p.hint",
      "What MyGrail did on its own or for you. Kept in the config folder (logs/); earlier versions of your files are in backups/.",
    ),
    list,
  );
  const entries = await state.store.activity(3);
  function draw() {
    const shown = entries.filter((e) => !kind || e.kind === kind);
    if (!shown.length) return clear(list, h("p.muted", "Nothing yet."));
    let day = "";
    clear(
      list,
      shown.flatMap((e) => {
        const d = e.at.slice(0, 10);
        const head = d !== day ? ((day = d), h("div.sec-h", new Date(e.at).toLocaleDateString())) : null;
        return [
          head,
          h(
            "details.logentry",
            h(
              "summary",
              h("span.small.muted", new Date(e.at).toLocaleTimeString()),
              " ",
              h("span.badge", KINDS[e.kind] || e.kind),
              " ",
              e.text,
            ),
            e.details !== undefined
              ? h("pre.small", JSON.stringify(e.details, null, 2))
              : h("div.small.muted", "No details."),
          ),
        ];
      }),
    );
  }
  draw();
}
