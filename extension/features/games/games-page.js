// Games page (#/games): your BGG games (owned / preordered / previously owned, each its own tab with cost tiles) as a
// table – one row per game, sorted and filtered by its columns; a row opens to its inner tabs: Bought, Materials,
// Insert, Names, Total. Built from components (components/, docs/component-framework.md): <g-games-page> and the
// components it uses; what they share is in games-data.js, the view state and the table's columns in view.js.
import { load } from "../../core/ui/component/component.js";

// the page's components (all of them: each loads the ones its template uses)
await load(new URL("./components/gamesPage/gamesPage.js", import.meta.url));

export function renderGames($view) {
  $view.replaceChildren(document.createElement("g-games-page"));
}
