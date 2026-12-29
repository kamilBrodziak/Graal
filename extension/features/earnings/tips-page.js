// Models › Tips (#/tips, Settings › Features: Tips): the tips you got, by model and site, read
// from PayPal's report (paypal.js) or typed in. Built from components: <g-earnings-tips>.
import { load } from "../../core/ui/component/component.js";

await load(new URL("./components/earningsTips/earningsTips.js", import.meta.url));

export const page = { tag: "g-earnings-tips" };
