// Sell (#/sell): your offers – the ones for sale, the sold ones, and the list post of those still for sale – and
// "New offer" from a game in your collection. Built from components: <g-sell-page>; what the Sell pages share is
// sell-data.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/sellPage/sellPage.js", import.meta.url));

export const page = { tag: "g-sell-page" };
