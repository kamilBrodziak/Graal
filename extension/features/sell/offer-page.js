// An offer's page (#/sell/<id>): what it sells, its price and exchange, its photos (a folder), where it's listed and
// whether it sold, beside the preview as each portal gets it. Built from components: <g-sell-offer-page>; what the
// Sell pages share is sell-data.js.
import { load } from "../../core/ui/component/component.js";
import { sv } from "./sell-data.js";

await load(new URL("./components/sellOfferPage/sellOfferPage.js", import.meta.url));

export const page = {
  tag: "g-sell-offer-page",
  open({ params }) {
    if (sv.id !== params.id) sv.otab = "contents";
    sv.id = params.id;
  },
};
