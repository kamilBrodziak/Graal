// @ts-check
// The page's rows (blocks with a price, from ../page/snapshot.js) -> the order's products. Skips recommendation
// sections, payment schedules and offers; joins a bundle's product cards to the bundle (rules/sections.json).
import { defaultRules } from "./rules.js";
import { readItemWhy, memberCards } from "./items.js";
import { labelOf } from "./summary.js";

export function readRows(rows, rules = defaultRules(), trace = null) {
  const items = [];
  const seen = new Set();
  let last = null;
  // product titles are headings too: rows after "Other users added" sit under the previous card's title, so a
  // recommendation section lasts until the summary
  let recommended = false;
  for (const r of rows || []) {
    const section = r.section || "";
    const first = (r.lines || [])[0] || "";
    // your other orders, once this one's products were found
    const other = items.length > 0 && rules.otherOrders.test(section);
    if (other || rules.recommendations.test(section)) {
      if (!recommended)
        trace?.add("rows", other ? "your other orders: rows skipped" : "recommendations: rows skipped", {
          rule: other ? "sections.otherOrders" : "sections.recommendations",
          phrase: (other ? rules.otherOrders : rules.recommendations).which(section),
          text: section,
        });
      recommended = true;
      continue;
    }
    if (recommended) {
      if (rules.summaryHeadings.test(section) || labelOf(first, rules)) recommended = false;
      else continue;
    }
    if (rules.installments.test(section)) {
      trace?.add("rows", "payment schedule row skipped", {
        rule: "sections.installments",
        phrase: rules.installments.which(section),
        text: first,
      });
      continue;
    }
    const offer = (r.lines || []).find((l) => rules.offers.test(l));
    if (offer) {
      trace?.add("rows", "offer skipped", { rule: "sections.offers", phrase: rules.offers.which(offer), text: first });
      continue;
    }
    // "show products (N)" outside the price's block: the product before it is a bundle
    if (r.mark) {
      if (last && !last.bundle) Object.assign(last, { bundle: true, members: [], variants: [] });
      continue;
    }
    // a product card without a price after a bundle ("Quantity: 1"): one of its products
    if (r.member) {
      const c = memberCards(r.lines, rules)[0];
      if (c?.name && last?.bundle && !last.members.includes(c.name)) {
        last.members.push(c.name);
        (last.variants ||= []).push(c.variant);
      }
      continue;
    }
    const { item, why, ...from } = readItemWhy(r, rules);
    if (!item) {
      if (from.rule) trace?.add("rows", `not a product: ${why}`, from);
      continue;
    }
    last = item;
    const key = `${item.name}|${item.price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // the page section it sat under (teaching: a section you always skip is suggested as one to skip)
    if (section) item.section = section;
    items.push(item);
    trace?.add(
      "item",
      `${item.name}: ${item.qty} × ${item.price}${item.tax ? ` + ${item.tax} tax` : ""} ${item.currency}${item.bundle ? " (bundle)" : ""}`,
      { text: first },
    );
  }
  return items;
}
