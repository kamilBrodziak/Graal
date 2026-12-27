// @ts-check
// Corrections after the first reading, each learned from a real shop page. They run in this order; a shop can turn
// one off in rules/sites.json (`fixups.off: ["id"]`). Each returns true when it changed something (for the trace).
import { round2 } from "./money.js";
import { isNameLine } from "./items.js";

const gross = (i) => (Number(i.price) + Number(i.tax || 0)) * (Number(i.qty) || 1);

/** @typedef {{ items: any[], summary: Record<string, any>, lines: string[], rules: import("./rules.js").Rules }} Ctx */
/** @type {{ id: string, why: string, run: (ctx: Ctx) => boolean }[]} */
export const FIXUPS = [
  {
    id: "subtotal-row",
    why: "A 'product' whose amount is the sum of the others is a subtotal (a pledge's total under the project's name).",
    run(ctx) {
      if (ctx.items.length <= 2) return false;
      const sums = ctx.items.filter(
        (it) => Math.abs(gross(it) - ctx.items.filter((x) => x !== it).reduce((a, x) => a + gross(x), 0)) <= 0.02,
      );
      if (!sums.length) return false;
      // only one is the subtotal: with a free (0.00) line, the one real product equals the others too (Gamefound:
      // "Project, Items: 2, $491.94" over a bundle of $399.95 + $91.99 tax and a free gift). The subtotal card has
      // no tax split and isn't a bundle; else the first (it sits above the lines).
      const sub = sums.find((it) => !it.bundle && !it.tax) ?? sums[0];
      ctx.items = ctx.items.filter((it) => it !== sub);
      return true;
    },
  },
  {
    id: "single-unpriced-product",
    why: "No priced product, but one '1x Name' line and a subtotal (taniaksiazka): that product costs the subtotal.",
    run(ctx) {
      const sub = ctx.summary.subtotal;
      if (ctx.items.length || !(sub?.amount > 0)) return false;
      const { lines, rules } = ctx;
      const at = lines
        .map((l, k) => (/^(\d+)\s*[x×]$/i.test(l) && isNameLine(lines[k + 1] || "", rules) ? k : -1))
        .filter((k) => k >= 0);
      if (at.length !== 1) return false;
      const qty = Number(lines[at[0]].match(/^(\d+)/)[1]) || 1;
      const name = lines[at[0] + 1].replace(rules.trailingShop.re, "").trim();
      ctx.items = [{ name, qty, price: round2(sub.amount / qty), tax: 0, currency: sub.currency, fromSubtotal: true }];
      return true;
    },
  },
  {
    id: "line-totals",
    why: "Gamefound shows a line's total ('€40.00, Quantity: 2' is both): when the subtotal only adds up that way, prices become unit prices.",
    run(ctx) {
      const sub = ctx.summary.subtotal?.amount;
      if (sub == null || !ctx.items.some((i) => i.qty > 1)) return false;
      const near = (a) => Math.abs(a - sub) <= 0.02;
      const sum = (f) => ctx.items.reduce((a, i) => a + f(i), 0);
      const asLine = sum((i) => i.price);
      const asLineGross = sum((i) => i.price + (i.tax || 0));
      const asUnit = sum((i) => i.price * (i.qty || 1));
      const asUnitGross = sum((i) => (i.price + (i.tax || 0)) * (i.qty || 1));
      if (!((near(asLine) || near(asLineGross)) && !near(asUnit) && !near(asUnitGross))) return false;
      ctx.items = ctx.items.map((i) =>
        i.qty > 1 ? { ...i, price: round2(i.price / i.qty), tax: round2((i.tax || 0) / i.qty) } : i,
      );
      return true;
    },
  },
  {
    id: "crossed-shipping",
    why: "The products alone make the total: the shipping shown was crossed out (free delivery, Allegro).",
    run(ctx) {
      const { items, summary } = ctx;
      if (!summary.total || !(summary.shipping?.amount > 0) || !items.length || items.some((i) => i.tax)) return false;
      const sumItems = items.reduce((x, i) => x + gross(i), 0);
      if (Math.abs(sumItems - Math.abs(summary.discount?.amount || 0) - summary.total.amount) >= 0.02) return false;
      summary.shipping = { ...summary.shipping, amount: 0, crossed: true };
      return true;
    },
  },
];

/** Runs the fixups (minus the ones the shop turned off), noting each that changed something. */
export function runFixups(ctx, trace = null) {
  for (const f of FIXUPS) {
    if (ctx.rules.fixupsOff.has(f.id)) continue;
    if (f.run(ctx)) trace?.add("fixup", f.why, { rule: `fixups.${f.id}` });
  }
  return ctx;
}
