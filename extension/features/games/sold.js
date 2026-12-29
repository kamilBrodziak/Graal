// Games page · Previously owned: how each thing was sold (Market › Sales), for the row's total and the filters. The
// figures are earnings/book.js saleOf's; with Selling or Orders & prices turned off there are none.
import { computed } from "../../core/vendor/reactivity.js";
import { features } from "../../app/reactive-state.js";
import { convert, sales } from "../earnings/earnings-data.js";
import { saleOf } from "../earnings/book.js";
import { kidsOf } from "./games-data.js";
import { tabOf, view } from "./view.js";

const rows = computed(() => sales());

/** The open tab says how things were sold. */
export const soldHere = () => tabOf().id === "prevowned" && tabOf().tiles && features().sell;

/** How an item was sold (saleOf), in the page's currency; null on the other tabs. `game`: it has a row of its own, with what's in it. */
export function soldOf(it, game = false) {
  if (!soldHere()) return null;
  return saleOf(rows.value, it.id, game ? kidsOf(it).map((x) => x.id) : [], view.currency, convert);
}
