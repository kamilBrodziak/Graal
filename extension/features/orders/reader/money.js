// @ts-check
// Amounts on shop pages: "1 234,56 zł", "$1,234.50", "234.94 zł". An amount needs a currency sign next to it.
import { defaultRules } from "./rules.js";

/** "1 234,56" / "1,234.50" / "16,99" -> 1234.56 / 1234.5 / 16.99 */
export function toNumber(s) {
  let t = String(s).replace(/[ \u00a0\u202f]/g, "");
  const lastSep = Math.max(t.lastIndexOf(","), t.lastIndexOf("."));
  // the last separator followed by 1-2 digits is the decimal point; the rest are thousands separators
  if (lastSep >= 0 && t.length - lastSep - 1 <= 2)
    t = t.slice(0, lastSep).replace(/[.,]/g, "") + "." + t.slice(lastSep + 1);
  else t = t.replace(/[.,]/g, "");
  return Math.round(Number(t) * 100) / 100;
}

const matches = (text, rules) => [...String(text || "").matchAll(rules.money.moneyRe)].filter((m) => m[1] || m[3]);
const toMoney = (m, rules) => {
  const sym = m[1] || m[3];
  return { amount: toNumber(m[2]), currency: rules.money.currencies[sym.toLowerCase()] || sym.toUpperCase() };
};

/** The first amount with a currency -> { amount, currency }, or null. */
export function parseMoney(text, rules = defaultRules()) {
  const m = matches(text, rules)[0];
  return m ? toMoney(m, rules) : null;
}

/** Every amount with a currency, in order. */
export const allMoney = (text, rules = defaultRules()) => matches(text, rules).map((m) => toMoney(m, rules));

/** The text without its amounts ("Total: 12,00 zł" -> "Total: "). */
export const withoutMoney = (text, rules = defaultRules()) =>
  String(text || "").replace(new RegExp(rules.money.moneyRe.source, "gi"), "");

/** Only an amount on the line (a label's value on the next line): no letters besides the currency. */
export const isAmountLine = (line, rules = defaultRules()) =>
  line != null && /^[\s+−(-]*[^A-Za-zÀ-ž]*$/.test(String(line).replace(new RegExp(rules.money.sym, "gi"), ""));

export const round2 = (x) => Math.round(x * 100) / 100;
