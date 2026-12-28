// @ts-check
// Posts · the period a summary is about: a month ("2026-03") or a year ("2026"). A date in bgg.json or sell.json
// ("2026-03-14", with a time or not) is in it when it starts with it.

/** @param {string | undefined} date @param {string} period */
export const inPeriod = (date, period) => !!period && String(date || "").startsWith(`${period}-`);

/** The period before: the previous month, the previous year. @param {string} period */
export function periodBefore(period) {
  const [y, m] = period.split("-").map(Number);
  if (!m) return String(y - 1);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** This month's or this year's period. @param {"month" | "year"} kind @param {Date} [now] */
export const currentPeriod = (kind, now = new Date()) =>
  kind === "year" ? String(now.getFullYear()) : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

/**
 * The period a new post is most likely about: the month that ended; the year going on, or in January and February
 * the one that ended. @param {"month" | "year"} kind @param {Date} [now]
 */
export function usualPeriod(kind, now = new Date()) {
  const cur = currentPeriod(kind, now);
  return kind === "month" || now.getMonth() < 2 ? periodBefore(cur) : cur;
}

/**
 * The periods to pick from, newest first: from this month (years: next year, for what you're waiting for) down to the
 * first date there is (at least the previous one).
 * @param {"month" | "year"} kind @param {string[]} dates @param {Date} [now]
 */
export function periods(kind, dates, now = new Date()) {
  const cur = currentPeriod(kind, now);
  const first = dates.reduce((a, d) => (/^\d{4}-\d{2}/.test(d || "") && d < a ? d : a), `${periodBefore(cur)}-00`);
  const last = first.slice(0, cur.length);
  const out = kind === "year" ? [String(Number(cur) + 1)] : [];
  for (let p = cur; p >= last && Number(p.slice(0, 4)) > 1900; p = periodBefore(p)) out.push(p);
  return out;
}

/** A period as a post says it: "March 2026", "2026". @param {string} period @param {string} lang */
export function periodName(period, lang) {
  if (!period.includes("-")) return period;
  return new Date(`${period}-15T12:00`).toLocaleDateString(lang, { month: "long", year: "numeric" });
}

/** A month alone: "March". @param {string} period @param {string} lang */
export const monthName = (period, lang) => new Date(`${period}-15T12:00`).toLocaleDateString(lang, { month: "long" });

/** The parts a period's post can have. What you're waiting for is about now, so only this year and the next have it;
 * nothing has happened yet next year. @param {"month" | "year"} kind @param {string} period @param {Date} [now] */
export function partsOf(kind, period, now = new Date()) {
  if (kind === "month") return ["bought", "sold", "played"];
  const cur = currentPeriod("year", now);
  if (period > cur) return ["waiting"];
  return period === cur ? ["bought", "sold", "played", "waiting"] : ["bought", "sold", "played"];
}
