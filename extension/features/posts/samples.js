// @ts-check
// Posts · the made-up collection the template page previews: a March with games bought (one still on its way), sold and
// played, and a wishlist.
import { periodScope, wantScope } from "./scope.js";

const item = (
  /** @type {string} */ id,
  /** @type {string} */ name,
  /** @type {any} */ status,
  /** @type {any} */ more = {},
) => ({
  id,
  name,
  type: "game",
  inCollection: true,
  status,
  ...more,
});
const paid = (/** @type {number} */ day, /** @type {number} */ price) => ({
  paid: { price, currency: "PLN", date: `2026-03-${String(day).padStart(2, "0")}` },
});
const wish = (/** @type {number} */ wishlistPriority, wishlistComment = "") => ({
  copies: [{ wishlistPriority, wishlistComment }],
});

const DB = {
  items: Object.fromEntries(
    [
      item("266192", "Wingspan", { own: true }, paid(4, 180)),
      item("300580", "Wingspan: Oceania Expansion", { own: true }, { type: "expansion", ...paid(4, 110) }),
      item("342942", "Ark Nova", { preordered: true }, paid(12, 220)),
      item("174430", "Gloomhaven", { wishlist: true }, wish(1, "the Polish edition")),
      item("169786", "Scythe", { wishlist: true }, wish(1)),
      item("199792", "Everdell", { wishlist: true }, wish(3)),
      item("230802", "Azul", { wanttobuy: true }),
    ].map((it) => [it.id, it]),
  ),
  extras: { x1: { id: "x1", baseId: "266192", name: "Wooden tokens", kind: "upgrade", ...paid(9, 60) } },
};
const PURCHASES = [
  ["bgg:266192", 4, 180],
  ["bgg:300580", 4, 110],
  ["bgg:342942", 12, 220],
  ["extra:x1", 9, 60],
].map(([key, day, amount]) => ({ key, amount, date: `2026-03-${String(day).padStart(2, "0")}` }));
const OFFERS = [
  { game: "Catan", type: "game", items: [], price: { currency: "PLN" }, sales: [{ at: "2026-03-20", amount: 90 }] },
];
const play = (/** @type {string} */ gameId, /** @type {string} */ name, /** @type {string} */ date, quantity = 1) => ({
  gameId,
  name,
  date,
  quantity,
  length: 75,
  won: quantity > 1,
});
const PLAYS = [
  play("266192", "Wingspan", "2026-03-05", 3),
  play("266192", "Wingspan", "2026-03-22"),
  play("230802", "Azul", "2026-03-14", 2),
  play("230802", "Azul", "2026-02-11", 2),
  play("13", "Catan", "2025-06-01"),
  play("13", "Catan", "2026-03-01"),
];

/** The variables of the made-up post of a kind. @param {string} kind @param {import("./scope.js").PostOpts} opts */
export function sampleScope(kind, opts) {
  if (kind === "want") return wantScope({ db: DB }, opts);
  const what =
    kind === "year"
      ? { period: "2026", parts: ["bought", "sold", "played", "waiting"] }
      : { period: "2026-03", parts: ["bought", "sold", "played"] };
  const data = { db: DB, offers: OFFERS, plays: PLAYS, purchases: PURCHASES };
  return periodScope(data, { ...what, prices: true }, opts);
}
