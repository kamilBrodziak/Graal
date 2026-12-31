// @ts-check
// Products read from the page's text lines instead of its price blocks, for shops whose blocks say too little (an
// amount split over elements, a product's price in a block of its own): which lines start one is in rules/sites.json
// (`lineItems`). And receipts printed as two columns (all the labels, then all the amounts).
import { defaultRules } from "./rules.js";
import { parseMoney, isAmountLine, round2 } from "./money.js";
import { isNameLine } from "./items.js";

/** The product's name: under the line that starts it, or (`nameAbove`) the closest one over it. */
function nameOf(block, above, rules) {
  const isName = (l) => isNameLine(l, rules) && !rules.originalPrice.test(l) && !rules.discountedPrice.test(l);
  return above ? [...above].reverse().find(isName) : block.find(isName);
}

/**
 * -> { items, discount (what's off the products, together), currency, rest (the page's lines without them) }, or null
 * when the shop has no such rule or the page no such lines.
 * @param {string[]} lines
 */
export function readLineItems(lines, rules = defaultRules(), trace = null) {
  const spec = rules.lineItems;
  if (!spec) return null;
  const first = lines.findIndex((l) => spec.each.test(l));
  if (first < 0) return null;
  const end = lines.findIndex((l, i) => i > first && spec.end.test(l));
  const to = end < 0 ? lines.length : end;
  const starts = [];
  for (let i = first; i < to; i++) if (spec.each.test(lines[i])) starts.push(i);
  const items = [];
  let discount = 0;
  for (const [k, at] of starts.entries()) {
    const block = lines.slice(at + (spec.nameAbove ? 0 : 1), starts[k + 1] ?? to);
    const name = nameOf(block, spec.nameAbove ? lines.slice(Math.max(0, at - 4), at) : null, rules);
    // "(-£2.00)": off this product
    const off = block.filter((l) => /^\(?\s*[-−]/.test(l)).map((l) => parseMoney(l, rules)?.amount || 0);
    const priced = block.filter((l) => !/^\(?\s*[-−]/.test(l) && parseMoney(l, rules));
    if (!name || !priced.length) continue;
    const qtyLine = block.find((l) => /^\d{1,3}$/.test(l) || rules.quantity.some((re) => re.test(l))) || "";
    const qty = Number(qtyLine.match(/\d+/)?.[0]) || 1;
    const full = block.findIndex((l) => rules.originalPrice.test(l));
    const unit = priced.find((l) => /\/\s*(ea|each|szt\.?)$/i.test(l));
    const money = /** @type {{ amount: number, currency: string }} */ (
      parseMoney(unit || (full >= 0 && block[full + 1]) || priced[0], rules) || parseMoney(priced[0], rules)
    );
    const isLineTotal = !unit && full >= 0;
    let price = isLineTotal ? round2(money.amount / qty) : money.amount;
    let less = round2(off.reduce((a, b) => a + b, 0));
    // given for free: it cost nothing, and its price isn't a discount on the others
    if (less >= round2(price * qty)) [price, less] = [0, 0];
    items.push({ name, qty, price, tax: 0, currency: money.currency });
    discount = round2(discount + less);
    trace?.add("item", `${name}: ${qty} × ${price} ${money.currency}`, { rule: `sites.${rules.site}.lineItems` });
  }
  if (!items.length) return null;
  const rest = [...lines.slice(0, spec.nameAbove ? Math.max(0, first - 1) : first), ...lines.slice(to)];
  return { items, discount, currency: items[0].currency, rest };
}

/**
 * A receipt printed as columns ("Reward:", "Shipping:", "Paid:", then "£60.00", "£10.00", "+£70.00") -> each label
 * with its amount on one line. Lines that aren't such a run stay as they are.
 * @param {string[]} lines
 */
export function pairColumns(lines, rules = defaultRules()) {
  const out = [];
  const isLabel = (l) => /^\p{L}[^:\d]{1,30}:$/u.test(String(l || "").trim());
  const isAmount = (l) => isAmountLine(l, rules) && !!parseMoney(l, rules);
  for (let i = 0; i < lines.length; i++) {
    let n = 0;
    while (isLabel(lines[i + n])) n++;
    if (n < 2 || !lines.slice(i + n, i + 2 * n).every(isAmount) || lines.length < i + 2 * n) {
      out.push(lines[i]);
      continue;
    }
    for (let k = 0; k < n; k++) out.push(`${lines[i + k]} ${lines[i + n + k].replace(/^\s*\+/, "")}`);
    i += 2 * n - 1;
  }
  return out;
}
