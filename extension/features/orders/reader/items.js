// @ts-check
// One product block (a row with a price) -> { name, qty, price (unit), tax (unit, on top), currency, variant?,
// bundle? }. Which lines are names, details, quantities: rules/lines.json.
import { defaultRules } from "./rules.js";
import { parseMoney, allMoney, withoutMoney, isAmountLine } from "./money.js";
import { parseDate } from "./dates.js";
import { labelOf } from "./summary.js";

/** A line that can be a product's name: has words, isn't a detail, label, amount, date, toggle or notice. */
export function isNameLine(line, rules = defaultRules()) {
  const l = String(line || "");
  // (a detail in brackets doesn't make it one: "Kostka K6 (Wybierz ilość w zestawie: 1)")
  const plain = l.replace(/\s\([^()]*\)/g, "");
  return (
    /[A-Za-zÀ-ž]{3}/.test(l) &&
    !rules.meta.test(plain) &&
    !labelOf(l, rules) &&
    !parseMoney(l, rules) &&
    !/^\(\d+\)/.test(l) &&
    !rules.bundleToggle.test(l) &&
    !rules.notName.test(l) &&
    !parseDate(l, rules)
  );
}

/** A line that can be a variant ("Polish", "Sundrop"): a short word line that isn't an amount, toggle, notice or date. */
const isVariantLine = (l, rules) =>
  /\p{L}{2}/u.test(l) &&
  l.length <= 40 &&
  !parseMoney(l, rules) &&
  !rules.bundleToggle.test(l) &&
  !rules.notName.test(l) &&
  !parseDate(l, rules);

/**
 * A bundle's product cards -> [{ name, variant }]. A card is its name, "Quantity: 1", then maybe a variant line
 * ("Polish, Sundrop"); without quantity lines, one name per line.
 */
export function memberCards(lines, rules = defaultRules()) {
  const ls = (lines || []).map((l) => String(l).trim()).filter(Boolean);
  const qty = ls.map((l, i) => (rules.quantityLine.test(l) ? i : -1)).filter((i) => i > 0);
  if (!qty.length) return ls.filter((l) => isNameLine(l, rules)).map((name) => ({ name, variant: "" }));
  return qty
    .map((q, k) => {
      const end = k + 1 < qty.length ? qty[k + 1] - 1 : ls.length;
      const variant = ls
        .slice(q + 1, end)
        .filter((l) => /\p{L}{2}/u.test(l) && !rules.bundleToggle.test(l) && !parseMoney(l, rules))
        .join(", ");
      return { name: ls[q - 1], variant };
    })
    .filter((c) => isNameLine(c.name, rules) || /^(?:[a-z]{2}\s+)?\p{L}/u.test(c.name));
}

/** The products listed in a bundle: their names. */
export const memberNames = (lines, rules = defaultRules()) => memberCards(lines, rules).map((c) => c.name);

/**
 * "Boss Pledge (369 USD)", "Barrage - New Lands - 22 EUR": a name with its price at the end of the same line (order
 * forms) -> the name, or "".
 */
function nameWithPrice(line, rules) {
  const m = String(line).match(/^(.*\p{L}.*?)\s*(?:\(([^()]+)\)|\s[-–]\s([^()]+?))\s*\*?\s*$/u);
  if (!m || !isAmountLine((m[2] || m[3]).replace(/\*$/, ""), rules) || !parseMoney(m[2] || m[3], rules)) return "";
  return isNameLine(m[1], rules) ? m[1].trim() : "";
}

function quantityOf(lines, rules) {
  let qty = 1;
  for (const l of lines)
    for (const re of rules.quantity) {
      const m = l.match(re);
      if (m) {
        qty = Number(m[1]);
        break;
      }
    }
  // a table row: a cell with just a small number is the quantity
  const bare = lines.filter((l) => /^\d{1,3}$/.test(l));
  if (bare.length === 1 && qty === 1) qty = Number(bare[0]);
  return qty || 1;
}

/** @returns {{ item: any, why: string, rule?: string, phrase?: string, text?: string }} item null when it isn't a product (why says so) */
export function readItemWhy(row, rules = defaultRules()) {
  let lines = (row.lines || []).map((l) => String(l).trim()).filter(Boolean);
  // a bundle's block can include its products: they're members, not lines of this item
  const bi = lines.findIndex((l) => rules.bundleToggle.test(l));
  const cards = bi >= 0 ? memberCards(lines.slice(bi + 1), rules) : [];
  if (bi >= 0) lines = lines.slice(0, bi + 1);
  // the block's summary part (Allegro: delivery and the total inside the product's block)
  const firstMoney = lines.findIndex((l) => parseMoney(l, rules));
  const summaryAt = lines.findIndex((l, k) => firstMoney >= 0 && k > firstMoney && rules.summaryStart.test(l));
  if (summaryAt > 0) lines = lines.slice(0, summaryAt);
  if (!lines.length || lines.length > 14)
    return { item: null, why: lines.length ? "too many lines for a product" : "empty" };
  const info = lines.find((l) => rules.orderInfo.test(l));
  if (info)
    return {
      item: null,
      why: "the order's details, not a product",
      rule: "lines.orderInfo",
      phrase: rules.orderInfo.which(info),
      text: info,
    };
  lines = lines.filter((l) => !rules.groupHeadings.test(l));
  const first = lines.find((l) => !parseMoney(l, rules) || /[A-Za-zÀ-ž]{3}/.test(withoutMoney(l, rules)));
  if (!first) return { item: null, why: "no text" };
  const kind = labelOf(first, rules);
  if (kind)
    return {
      item: null,
      why: `a summary line (${kind})`,
      rule: `summary.labels.${kind}`,
      phrase: rules.labels[kind].which(first),
      text: first,
    };
  // the name: the first title-like line (later ones are options / notes); "Od" + the seller's link isn't a name
  const name = lines.find(
    (l, k) => isNameLine(l, rules) && !(k > 0 && rules.seller.test(lines[k - 1])) && !rules.sellerLine.test(l),
  );
  const named = name || lines.map((l) => nameWithPrice(l, rules)).find(Boolean);
  if (!named) return { item: null, why: "no line looks like a name", text: lines.join(" | ") };
  let tax = 0;
  const prices = [];
  for (const l of lines) {
    const ms = allMoney(l, rules);
    if (!ms.length) continue;
    if (rules.taxLine.test(l) && /^\s*\+/.test(l))
      tax = ms[0].amount; // "+$23.00 (tax)": added on top
    else prices.push(...ms);
  }
  if (!prices.length) return { item: null, why: "no price" };
  // the variant: short word lines after its "Quantity: 1" (Gamefound: "Polish", "Sundrop")
  const qi = lines.findIndex((l) => rules.quantityLine.test(l));
  const variant =
    qi >= 0
      ? lines
          .slice(qi + 1)
          .filter((l) => isVariantLine(l, rules))
          .slice(0, 2)
          .join(", ")
      : "";
  // a table row has the unit price, then the line total: the first amount is the unit price
  const item = {
    name: named,
    qty: quantityOf(lines, rules),
    price: prices[0].amount,
    tax,
    currency: prices[0].currency,
    ...(variant ? { variant } : {}),
    ...(bi >= 0 ? { bundle: true, members: cards.map((c) => c.name), variants: cards.map((c) => c.variant) } : {}),
  };
  return { item, why: "a product" };
}

/** A product block -> the product, or null. */
export const readItem = (row, rules = defaultRules()) => readItemWhy(row, rules).item;
