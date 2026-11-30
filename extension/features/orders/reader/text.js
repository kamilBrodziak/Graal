// @ts-check
// Text pasted from an invoice (a PDF, an e-mail) -> a page reading like ../page/snapshot.js makes, for readOrder:
// every line with an amount is a row, with the lines without one just before it (the product's name, up to 3);
// every line is a text line (the summary and the date are read from them as on a page).
import { parseMoney } from "./money.js";
import { defaultRules } from "./rules.js";

/** An invoice row on one line ("1 Quacks 1 szt. 122,99 zł 122,99 zł") -> its name, quantity and amounts as lines. */
function splitRow(line, rules) {
  // the amounts: matches with a currency sign (the pattern alone also matches bare numbers: the row number)
  const amounts = [...line.matchAll(new RegExp(rules.money.moneyRe.source, "gi"))].filter((x) => x[1] || x[3]);
  if (!amounts.length) return [line];
  const at = amounts[0].index ?? -1;
  const head = at > 0 ? line.slice(0, at).trim() : "";
  if (!/\p{L}{3}/u.test(head)) return [line];
  // "1 " / "1." (the row number) before the name; "2 szt." / "2 pcs" / "x2" (the quantity) after it
  const m = head.match(/^(?:\d+[.)]?\s+)?(.*?)(?:\s+(?:x\s*)?(\d+)\s*(?:szt\.?|pcs\.?|x)?)?$/iu);
  const name = (m?.[1] || head).trim();
  return [name, ...(m?.[2] ? [`Quantity: ${m[2]}`] : []), ...amounts.map((x) => x[0].trim())];
}

/**
 * @param {string} text @param {any} [rules] compiled rules (rulesFor): their currency signs
 * @returns {{ rows: { lines: string[], img: boolean, section: string }[], lines: string[], url: string, title: string }}
 */
export function textSnapshot(text, rules = defaultRules()) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/[\s\u00a0]+/g, " ").trim())
    .filter(Boolean);
  const rows = [];
  let before = [];
  for (const l of lines) {
    if (parseMoney(l, rules)) {
      rows.push({ lines: [...before.slice(-3), ...splitRow(l, rules)], img: false, section: "" });
      before = [];
    } else before.push(l);
  }
  return { rows, lines, url: "", title: "" };
}
