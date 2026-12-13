// The Inserts page (#/inserts, Settings › Features: Models): other people's inserts, added by their link (Printables,
// MakerWorld, a shop) or from a shop's tab (the right-click item). Built from components: <g-inserts-page>; what the
// Inserts pages share is inserts-data.js, the logic insert.js, the reading sources.js / shop.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/insertsPage/insertsPage.js", import.meta.url));

export const page = { tag: "g-inserts-page" };
