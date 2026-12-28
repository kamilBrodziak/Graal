// Orders page (#/orders): what was bought together – each order's items, shipping and what you paid, read and edited
// in place as a receipt (the capture panel's order editor: features/orders/components). Built from components
// (docs/component-framework.md): <g-orders-page> and the components it uses; what they share is in orders-data.js.
// Links in: "#/orders?add=bgg:123" (the Games page's "+ add to an order…": a new order with that item),
// "?open=<order id>" (its "→ order": that order open and in view).
import { load } from "../../core/ui/component/component.js";
import { view, startNew } from "./orders-data.js";
import { filters } from "./orders-filters.js";
import { state } from "../../app/state.js";

await load(new URL("./components/ordersPage/ordersPage.js", import.meta.url));

export const page = {
  tag: "g-orders-page",
  open({ query }) {
    if (query.get("add")) startNew(query.get("add"));
    const want = query.get("open");
    if (want && state.bgg.orders?.[want]) {
      view.open.add(want);
      // its row is there whatever was searched or filtered
      Object.assign(view, { tab: "all", q: "" });
      filters.clearAll();
    }
    if (query.toString()) history.replaceState(null, "", "#/orders");
    if (!want) return;
    return {
      after: ($view) =>
        $view
          .querySelector("g-orders-page")
          ?.shadowRoot?.querySelector(`g-order-row[data-id="${CSS.escape(want)}"]`)
          ?.scrollIntoView({ block: "center" }),
    };
  },
};
