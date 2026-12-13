// Stats page (#/stats): your games in numbers – Spending (while Orders & prices is on), Plays and Collection, each a
// grid of statistics you can turn off one by one (⚙ Customize). Built from components (components/,
// docs/component-framework.md): <g-stats-page>, a component per tab and <g-stat-card>; what they share is in
// stats-data.js, the figures in spending.js, value.js, play-figures.js and collection.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/statsPage/statsPage.js", import.meta.url));

export const page = { tag: "g-stats-page" };
