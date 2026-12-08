// Orders page (#/orders): what was bought together – each order's items, shipping and what you paid, read and edited
// in place as a receipt (the capture panel's order editor: features/orders/components). Built from components
// (docs/component-framework.md): <g-orders-page> and the components it uses; what they share is in orders-data.js.
// Links in: "#/orders?add=bgg:123" (the Games page's "+ add to an order…": a new order with that item),
// "?open=<order id>" (its "→ order": that order open and in view).
import { load } from "../../core/ui/component/component.js";
import { view, startNew } from "./orders-data.js";
import { state } from "../../app/state.js";

await load(new URL("./components/ordersPage/ordersPage.js", import.meta.url));

export async function renderOrders($view) {
  const q = new URLSearchParams((location.hash.split("?")[1] || "").trim());
  if (q.get("add")) startNew(q.get("add"));
  const want = q.get("open");
  if (want && state.bgg.orders?.[want]) view.open.add(want);
  if (q.toString()) history.replaceState(null, "", "#/orders");
  $view.replaceChildren(document.createElement("g-orders-page"));
  if (!want) return;
  await Promise.resolve(); // the page drawn (one batch of renders, renderedCallbacks included)
  $view
    .querySelector("g-orders-page")
    ?.shadowRoot?.querySelector(`g-order-row[data-id="${CSS.escape(want)}"]`)
    ?.scrollIntoView({ block: "center" });
}
