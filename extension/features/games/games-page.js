// Games page (#/games): your BGG games (owned / preordered / previously owned, each its own tab with cost tiles) as a
// table – one row per game, sorted and filtered by its columns; a row opens to its inner tabs: Bought, Materials,
// Insert, Names, Total. Built from components (components/, docs/component-framework.md): <g-games-page> and the
// components it uses; what they share is in games-data.js, the view state and the table's columns in view.js.
import { load } from "../../core/ui/component/component.js";
import { deepAll } from "../../core/ui/marks.js";
import { state } from "../../app/state.js";
import { view, rowOfItem } from "./view.js";

// the page's components (all of them: each loads the ones its template uses)
await load(new URL("./components/gamesPage/gamesPage.js", import.meta.url));

export async function renderGames($view) {
  // "#/games?show=kind:id" (the Orders page's "Saves as" links): that item's row open, on its tab, in view
  const show = new URLSearchParams((location.hash.split("?")[1] || "").trim()).get("show");
  const at = show && state.bgg ? rowOfItem(state.bgg, show) : null;
  if (show) history.replaceState(null, "", "#/games");
  if (at) {
    Object.assign(view, { tab: at.tab, q: "" });
    view.open.add(at.key);
  }
  $view.replaceChildren(document.createElement("g-games-page"));
  if (!at) return;
  await Promise.resolve(); // the page drawn (one batch of renders, renderedCallbacks included)
  deepAll($view, "g-game-row")
    .find((r) => r.rowKey === at.key)
    ?.scrollIntoView({ block: "center" });
}
