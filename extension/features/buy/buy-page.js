// Buy page (#/buy, Settings › Features: Buying): what's missing from your collection. One tab for now, Missing
// expansions: a row per game you own with the expansions BGG lists for it that you don't have, opening to the list.
// Built from components (components/, docs/component-framework.md): <g-buy-page> and <g-buy-row>; what they share is
// in buy-data.js, the logic in missing.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/buyPage/buyPage.js", import.meta.url));

export const page = { tag: "g-buy-page" };
