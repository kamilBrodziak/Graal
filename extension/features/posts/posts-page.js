// Posts page (#/stats/posts): a month or a year of your games as a post – what you bought, sold, played, and what you're
// waiting for – written live from your data with its template (#/templates/month, /year). Built from components
// (components/): <g-posts-page>, <g-post-view>; what they share is in posts-data.js.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/postsPage/postsPage.js", import.meta.url));

export const page = { tag: "g-posts-page" };
