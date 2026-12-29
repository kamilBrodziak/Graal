// Market › Sales (#/sales, Settings › Features: Selling): what your sales brought and what they gained or lost.
// Built from components (components/, docs/component-framework.md): <g-earnings-sales>; what it shares with Tips is in
// earnings-data.js, the figures in book.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/earningsSales/earningsSales.js", import.meta.url));

export const page = { tag: "g-earnings-sales" };
