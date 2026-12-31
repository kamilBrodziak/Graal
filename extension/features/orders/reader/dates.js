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

/**
 * -> "YYYY-MM-DD" or null. dd.mm.yyyy; 03/10/2025 too, unless `monthFirst` or the second number can't be a month (then
 * US mm/dd); "26" is 2026.
 */
export function parseDate(text, rules = defaultRules(), monthFirst = false) {
  const s = String(text || "");
  let m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = numericIn(s);
  if (m) {
    const [a, b, y] = [+m[1], +m[3], +m[4] < 100 ? 2000 + +m[4] : +m[4]];
    const us = b > 12 || (monthFirst && m[2] === "/" && a <= 12);
    return us ? iso(y, a, b) : iso(y, b, a);
  }
  m = s.match(/\b(\d{1,2})\s+([A-Za-zÀ-žąćęłńóśźż]{3,})\.?,?\s+(\d{4})\b/);
  if (m && monthOf(m[2], rules)) return iso(+m[3], monthOf(m[2], rules), +m[1]);
  m = s.match(/\b([A-Za-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m && monthOf(m[1], rules)) return iso(+m[3], monthOf(m[1], rules), +m[2]);
  return null;
}

/** "04.02.2023", "02/18/26" (BackerKit) -> [, first, separator, second, year], or null. */
const numericIn = (s) =>
  s.match(/\b(\d{1,2})([./])(\d{1,2})[./](\d{4})\b/) ||
  s.match(/(?<![\d./])(\d{1,2})([./])(\d{1,2})[./](\d{2})(?![./]?\d)/);

/** "Dec 30", "28 kwietnia" without a year (a labelled date only) -> the latest such day that has been, or null. */
function parseYearless(text, rules, today) {
  const s = String(text || "");
  let m = s.match(/\b(\d{1,2})\s+([A-Za-zÀ-žąćęłńóśźż]{3,})\b/);
  let [day, month] = m ? [+m[1], monthOf(m[2], rules)] : [0, 0];
  if (!month) {
    m = s.match(/\b([A-Za-z]{3,})\.?\s+(\d{1,2})\b/);
    if (m) [day, month] = [+m[2], monthOf(m[1], rules)];
  }
  if (!month) return null;
  const year = Number(today.slice(0, 4));
  const d = iso(year, month, day);
  return d && d > today ? iso(year - 1, month, day) : d;
}

/**
 * Which number of "04/11/25" is the month on this page: its other dates say when one can only be read one way
 * ("06/30/2025"), else the shop (sites.json `dateOrder`), else your Settings. -> { monthFirst, sure }
 */
function orderOfNumbers(lines, rules, dateOrder) {
  for (const l of lines) {
    const m = numericIn(String(l));
    if (!m || m[2] !== "/") continue;
    if (+m[3] > 12 && +m[1] <= 12) return { monthFirst: true, sure: true };
    if (+m[1] > 12 && +m[3] <= 12) return { monthFirst: false, sure: true };
  }
  if (rules.monthFirst) return { monthFirst: true, sure: true };
  return { monthFirst: dateOrder === "mdy", sure: false };
}

const now = () => new Date().toISOString().slice(0, 10);

/**
 * The order date: a labelled one (dates.json `labels`), else when it was sent (`lateLabels`), else the earliest date on
 * the page that has been. `or`: the other way to read a date like 04/11/25 when nothing on the page says which.
 * @param {string[]} lines
 * @param {any} [rules] @param {any} [trace]
 * @param {{ dateOrder?: string, today?: string }} [options] dateOrder: "mdy" (month first; Settings), else day first
 * @returns {{ date: string | null, or: string | null }}
 */
export function readDateWhy(lines, rules = defaultRules(), trace = null, options = {}) {
  const { dateOrder = "", today = now() } = options;
  const { monthFirst, sure } = orderOfNumbers(lines, rules, dateOrder);
  const read = (l) => {
    const date = parseDate(l, rules, monthFirst);
    const other = !sure && date ? parseDate(l, rules, !monthFirst) : null;
    if (!other || other === date) return { date, or: null };
    // one of the two hasn't been yet: it's the other
    if (date > today && other <= today) return { date: other, or: null };
    return { date, or: other > today ? null : other };
  };
  for (const { rule, name } of [
    { rule: rules.dateLabel, name: "dates.labels" },
    { rule: rules.lateDateLabel, name: "dates.lateLabels" },
  ])
    for (let i = 0; i < lines.length; i++) {
      const phrase = rule.which(lines[i]);
      if (!phrase) continue;
      const at = [lines[i], lines[i + 1]].find((l) => parseDate(l, rules));
      const d = at ? read(at) : { date: parseYearless(lines[i], rules, today), or: null };
      if (!d.date) continue;
      trace?.add("date", `date ${d.date}${d.or ? ` (or ${d.or})` : ""}`, { rule: name, phrase, text: lines[i] });
      return d;
    }
  const all = lines.map(read).filter((d) => d.date);
  const been = all.filter((d) => d.date <= today);
  const d = (been.length ? been : all).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!d) return { date: null, or: null };
  trace?.add("date", `date ${d.date}: the earliest date on the page (no labelled one)`, {});
  return d;
}

/** The order date (readDateWhy's), or null. */
export const readDate = (lines, rules = defaultRules(), trace = null, opts = {}) =>
  readDateWhy(lines, rules, trace, opts).date;
