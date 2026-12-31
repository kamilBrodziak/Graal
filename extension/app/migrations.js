// @ts-check
// Data clean-ups run when the app loads, in this order. Each one is safe to run again (it changes nothing once
// done) and returns true when it changed something; the changed file is then saved. Add new ones at the end.
// A migration that ran is recorded in bgg.json (`migrations: { id: when }`) and not run again – unless it has
// `always` (one whose rules keep improving). To run one again (an old backup copied back), delete its id there.
import { foldVat } from "../features/games/costs.js";
import { linkByName } from "../features/games/bgg.js";
import { migrateOrders, splitOrders, ownOrders, discountsToOrders } from "../features/orders/data.js";
import { resolveBundleNewItems, bundleVariantsToItems, bundlesToYourGames } from "../features/orders/purchases.js";

/** @type {{ id: string, file: "bgg", why: string, always?: boolean, run: (bgg: any) => any }[]} run -> false, or true / what it changed */
export const MIGRATIONS = [
  {
    id: "2026-11-26-fold-vat",
    file: "bgg",
    why: "Prices from before VAT was dropped: the VAT goes into the price and shipping (prices are tax included).",
    run: (bgg) =>
      [...Object.values(bgg.items), ...Object.values(bgg.extras)].map((it) => foldVat(it.paid)).some(Boolean),
  },
  {
    id: "2026-11-27-orders",
    file: "bgg",
    why: "Shipping moved from each item to its order (one order per order link).",
    run: (bgg) => migrateOrders(bgg) > 0,
  },
  {
    id: "2026-11-30-split-orders",
    file: "bgg",
    why: "Orders merged by links compared without '?…' (forum private messages): one order per link.",
    run: (bgg) => splitOrders(bgg) > 0,
  },
  {
    id: "link-expansions",
    file: "bgg",
    always: true,
    why: "Expansions a CSV import couldn't link to their game by name (the rules got better since): linked now.",
    run: (bgg) => {
      const linked = () => Object.values(bgg.items).filter((it) => (it.baseIds || []).length).length;
      const before = linked();
      linkByName(bgg);
      return linked() !== before;
    },
  },
  {
    id: "2026-11-30-bundle-new-items",
    file: "bgg",
    why: "Bundles captured before new items were created with them still listed them as 'new': they're your upgrades / expansions of the bundle's game now.",
    run: (bgg) => {
      const made = resolveBundleNewItems(bgg);
      return made.length ? made : false;
    },
  },
  {
    id: "2026-11-30-own-orders",
    file: "bgg",
    why: "Orders became the one place for a purchase's link, date and currency: an order whose date was none of its items' took theirs, an item that still disagreed with its order and every priced item in no order got an order of its own (no shipping; regroup them on the Orders page).",
    run: (bgg) => {
      const out = ownOrders(bgg);
      return out.length ? out : false;
    },
  },
  {
    id: "2026-12-01-bundle-variants",
    file: "bgg",
    why: "A captured bundle's products kept their variant on the bundle; it's on each item now (paid.variant), where the Games page shows and edits it.",
    run: (bgg) => {
      const moved = bundleVariantsToItems(bgg);
      return moved && (moved.length ? moved : true);
    },
  },
  {
    id: "2026-12-28-bundle-games",
    file: "bgg",
    why: "Bundles saved with a game you don't have (the original of a newer edition that's yours) weren't listed or counted: they're with your game now.",
    run: (bgg) => bundlesToYourGames(bgg),
  },
  {
    id: "2026-12-31-order-discounts",
    file: "bgg",
    why: "An order's discount was divided equally over its items (a cheap one could end up free); it's on the order now, and each item's share is by its price.",
    run: (bgg) => discountsToOrders(bgg),
  },
];

/**
 * Runs the migrations not run yet on the loaded data and records them.
 * -> { changed: the ones that changed something [{ id, why, details? }], recorded: a new one was recorded }
 */
export function runMigrations(data, now = new Date().toISOString()) {
  const changed = [];
  let recorded = false;
  for (const m of MIGRATIONS) {
    const file = data[m.file];
    const done = (file.migrations ||= {});
    if (done[m.id] && !m.always) continue;
    const r = m.run(file);
    if (r) changed.push({ id: m.id, why: m.why, ...(typeof r === "object" ? { details: r } : {}) });
    if (!m.always) {
      done[m.id] = now;
      recorded = true;
    }
  }
  return { changed, recorded };
}
