// @ts-check
// The order's summary: subtotal, shipping, fee, discount, tax, remaining installments and the total, from the page's
// text lines ("Label: 12,00 zł", or the label with its amount on the next line). Labels: rules/summary.json.
import { defaultRules } from "./rules.js";
import { allMoney, withoutMoney, isAmountLine, round2 } from "./money.js";

/** The kind of summary line ("shipping", "total"…) or null. Lines over 60 characters are never labels. */
export function labelOf(line, rules = defaultRules()) {
  const t = String(line || "").trim();
  if (!t || t.length > 60 || rules.notLabel.test(t)) return null;
  for (const k of rules.labelOrder) if (rules.labels[k].test(t)) return k;
  return null;
}

const labelOfLine = (line, rules) =>
  // (the whole line: its amount may be what says it's no label)
  !rules.notLabel.test(line) &&
  (labelOf(
    withoutMoney(line, rules)
      .replace(/[:\s]*$/, "")
      .trim(),
    rules,
  ) ||
    labelOf(line, rules));

/**
 * The lines the summary is read from: up to a payment schedule (its lines repeat "Total paid" per installment),
 * without carousels after the order's total (a card's "BEZPŁATNA dostawa piątek" + the next card's price would be
 * a shipping line; a menu's "Polecamy" before the total doesn't count) until the next summary heading.
 */
export function summaryLines(allLines, rules = defaultRules(), trace = null) {
  const cut = allLines.findIndex((l) => rules.installments.test(l));
  if (cut > 0)
    trace?.add("summary", "stops at a payment schedule", {
      rule: "sections.installments",
      phrase: rules.installments.which(allLines[cut]),
      text: allLines[cut],
    });
  let inRec = false;
  let totalSeen = false;
  return (cut > 0 ? allLines.slice(0, cut) : allLines).filter((l) => {
    const t = String(l || "").trim();
    if (labelOf(t.replace(/[:\s]*$/, ""), rules) === "total") totalSeen = true;
    if (
      !inRec &&
      totalSeen &&
      t.length <= 100 &&
      !/\d/.test(t) &&
      (rules.recommendations.test(t) || rules.otherOrders.test(t))
    ) {
      inRec = true;
      trace?.add("summary", "skips a recommendations section", {
        rule: "sections.recommendations",
        phrase: rules.recommendations.which(t) || rules.otherOrders.which(t),
        text: t,
      });
    } else if (inRec && t.length <= 40 && !/\d/.test(t) && rules.summaryHeadings.test(t)) inRec = false;
    return !inRec;
  });
}

/**
 * -> { subtotal, shipping, fee, discount, tax, remaining, prepaid, shippingTax, pledge, total }: each { amount,
 * currency, label }. The last of each wins; a total in `currency` (the products') over one in another.
 */
export function readSummary(lines, rules = defaultRules(), trace = null, currency = "") {
  /** @type {Record<string, any>} */
  const out = {};
  const totals = [];
  const lastMoney = (t) => allMoney(t, rules).pop() || null;
  for (let i = 0; i < lines.length; i++) {
    const kind = labelOfLine(lines[i], rules);
    if (!kind) continue;
    const label = lines[i].trim();
    let money = lastMoney(lines[i]);
    if (!money && isAmountLine(lines[i + 1], rules)) money = lastMoney(lines[i + 1]);
    // one short word between ("Tax (VAT):", "Poland", "$58.42")
    if (
      !money &&
      lines[i + 1] &&
      !/\d/.test(lines[i + 1]) &&
      lines[i + 1].length <= 20 &&
      isAmountLine(lines[i + 2], rules)
    )
      money = lastMoney(lines[i + 2]);
    // "Original price", "£9.00", "Discounted price", "£5.00": the last is what it cost
    if (rules.originalPrice.test(lines[i + 1]) && rules.discountedPrice.test(lines[i + 3]))
      money = lastMoney(lines[i + 4]) || money;
    const why = {
      rule: `summary.labels.${kind}`,
      phrase: rules.labels[kind].which(withoutMoney(label, rules)) || rules.labels[kind].which(label),
      text: label,
    };
    if (money && kind === "total") totals.push({ ...money, label });
    else if (money && kind === "discount" && out.discount && !rules.discountTotal.test(label)) {
      // several promotions add up (a coupon and "Darmowa dostawa"); "Total discounts" replaces them
      if (money.amount) {
        out.discount = {
          ...out.discount,
          amount: round2(Math.abs(out.discount.amount) + Math.abs(money.amount)),
          label: `${out.discount.label} + ${label}`,
        };
        trace?.add("summary", `discount + ${money.amount}`, why);
      }
    } else if (money) {
      out[kind] = { ...money, label };
      trace?.add("summary", `${kind} = ${money.amount} ${money.currency}`, why);
    } else if (kind === "shipping" && rules.freeShipping.test(`${lines[i]} ${lines[i + 1] || ""}`)) {
      out.shipping = { amount: 0, currency: null, label };
      trace?.add("summary", "shipping = 0 (free)", {
        ...why,
        phrase: rules.freeShipping.which(`${lines[i]} ${lines[i + 1] || ""}`),
      });
    }
  }
  // the total: a paid one over a generic one, a non-zero one over 0 ("Do zapłaty: 0,00 zł" once it's paid); the last of those
  const own = totals.filter((t) => t.currency === currency);
  const nonZero = (own.length ? own : totals).filter((t) => t.amount > 0);
  const pool = nonZero.length ? nonZero : totals;
  const paid = pool.filter((t) => rules.paidTotal.test(t.label));
  const isPaid = paid.length > 0;
  const total = (isPaid ? paid : pool).at(-1);
  if (total) {
    out.total = total;
    trace?.add(
      "summary",
      `total = ${total.amount} ${total.currency}${isPaid ? " (the paid total)" : ""} of ${totals.length} total line(s)`,
      {
        rule: isPaid ? "summary.paidTotal" : "summary.labels.total",
        phrase: isPaid
          ? rules.paidTotal.which(total.label)
          : rules.labels.total.which(withoutMoney(total.label, rules)),
        text: total.label,
      },
    );
  }
  // paid so far + installments still due = the order's total
  if (out.total && out.remaining?.amount > 0) {
    out.total = {
      ...out.total,
      amount: round2(out.total.amount + out.remaining.amount),
      label: `${out.total.label} + ${out.remaining.label}`,
    };
    trace?.add("summary", `total + remaining installments = ${out.total.amount}`, {});
  }
  return out;
}
