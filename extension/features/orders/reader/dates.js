// @ts-check
// Dates on order pages: "2023-02-04", "04.02.2023", "21 sierpień 2025", "3 Sty, 2024", "March 4, 2024", "02/18/26".
import { defaultRules } from "./rules.js";

const iso = (y, m, d) =>
  y > 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31
    ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    : null;

const monthOf = (word, rules) => {
  const w = word.toLowerCase();
  for (const [k, v] of rules.months) if (w.startsWith(k)) return v;
  return 0;
};

/** -> "YYYY-MM-DD" or null. dd.mm.yyyy unless the second number can't be a month (then US mm/dd); "26" is 2026. */
export function parseDate(text, rules = defaultRules()) {
  const s = String(text || "");
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/);
  if (m) return +m[2] > 12 ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
  // a two-digit year ("Paid with Credit Card on 02/18/26", BackerKit)
  m = s.match(/(?<![\d./])(\d{1,2})[./](\d{1,2})[./](\d{2})(?![\d./])/);
  if (m) return +m[2] > 12 ? iso(2000 + +m[3], +m[1], +m[2]) : iso(2000 + +m[3], +m[2], +m[1]);
  m = s.match(/\b(\d{1,2})\s+([A-Za-zÀ-žąćęłńóśźż]{3,})\.?,?\s+(\d{4})\b/);
  if (m && monthOf(m[2], rules)) return iso(+m[3], monthOf(m[2], rules), +m[1]);
  m = s.match(/\b([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m && monthOf(m[1], rules)) return iso(+m[3], monthOf(m[1], rules), +m[2]);
  return null;
}

/** The order date: a labelled one (dates.json `labels`), else the earliest date on the page. */
export function readDate(lines, rules = defaultRules(), trace = null) {
  for (let i = 0; i < lines.length; i++) {
    const phrase = rules.dateLabel.which(lines[i]);
    if (!phrase) continue;
    const d = parseDate(lines[i], rules) || parseDate(lines[i + 1], rules);
    if (d) {
      trace?.add("date", `date ${d}`, { rule: "dates.labels", phrase, text: lines[i] });
      return d;
    }
  }
  const d =
    lines
      .map((l) => parseDate(l, rules))
      .filter(Boolean)
      .sort()[0] || null;
  if (d) trace?.add("date", `date ${d}: the earliest date on the page (no labelled one)`, {});
  return d;
}
