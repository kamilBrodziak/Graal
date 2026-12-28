// Stats › Plays (#/stats/plays): every play Sync read from BGG as a table – searched, filtered and sorted by its
// columns; a row opens to all BGG knows about the play. Built from components (components/): <g-plays-page>,
// <g-plays-table>, <g-play-row>, <g-play-detail>; what they share is in plays-data.js
// and plays-filters.js.
import { load } from "../../core/ui/component/component.js";
import { onlyGame } from "./plays-filters.js";

await load(new URL("./components/playsPage/playsPage.js", import.meta.url));

export const page = {
  tag: "g-plays-page",
  /** "#/stats/plays?game=<id>" (a game's Stats tab): that game's plays */
  open({ query }) {
    const game = query.get("game");
    if (!game) return;
    history.replaceState(null, "", "#/stats/plays");
    onlyGame(game);
  },
};
