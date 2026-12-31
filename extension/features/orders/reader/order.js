// @ts-check
// Reading a shop's order page, stage by stage:
//   snapshot (../page/snapshot.js: rows with prices + the page's text lines)
//   -> line-items.js  the products from the page's lines, for the shops that need it (rules/sites.json `lineItems`), else
//   -> rows.js     the products (skipping recommendations, schedules, offers; bundles and their cards)
//   -> summary.js  subtotal / shipping / discount / tax / total from the text lines
//   -> fixups.js   corrections learned from real pages (named, in order, can be turned off per shop)
//   -> dates.js    the order date
// Words and patterns: ../rules/*.json. Every decision is in `trace` (why it read what it read).
import { rulesFor } from "./rules.js";
import { readRows } from "./rows.js";
import { readLineItems, pairColumns } from "./line-items.js";
import { summaryLines, readSummary } from "./summary.js";
import { runFixups } from "./fixups.js";
import { readDateWhy } from "./dates.js";
import { Trace } from "./trace.js";

/** The value there's most of (the first on a tie), or null. */
function mostCommon(list) {
  const counts = {};
  for (const c of list.filter(Boolean)) counts[c] = (counts[c] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/**
 * @param {{ rows?: any[], lines?: string[], url?: string, title?: string }} snapshot
 * @param {{ rules?: import("./rules.js").Rules, userRules?: any, dateOrder?: string, today?: string }} [opts] rules: already compiled; userRules: your rules/orders.json;
 *   dateOrder: "mdy" when 04/11/25 is April 11 to you (Settings); today: YYYY-MM-DD
 * @returns {{ items: any[], summary: Record<string, any>, date: string | null, dateOr: string | null, currency: string | null, site: string | null, project: string | null, trace: Trace }}
 */
export function readOrder(snapshot, { rules, userRules = null, dateOrder = "", today = undefined } = {}) {
  const R = rules || rulesFor(snapshot.url || "", userRules);
  const trace = new Trace();
  if (R.site) trace.add("rules", `shop rules: ${R.site}`, { rule: `sites.${R.site}` });
  // the game the whole order is for, named by the page's title (a crowdfunding project: sites.json `project`)
  const project = R.project?.exec(snapshot.title || "")?.[1]?.trim() || null;
  if (project)
    trace.add("project", `the order's project: ${project} (the page's title)`, { rule: `sites.${R.site}.project` });
  const allLines = snapshot.lines || [];
  const byLine = readLineItems(allLines, R, trace);
  const items = byLine?.items || readRows(snapshot.rows, R, trace);
  const lines = summaryLines(pairColumns(byLine?.rest || allLines, R), R, trace);
  const summary = readSummary(lines, R, trace, mostCommon(items.map((i) => i.currency)) || "");
  // the products' own discounts say more than a line of the summary (Shopify names it without its amount)
  if (byLine?.discount)
    summary.discount = { amount: byLine.discount, currency: byLine.currency, label: "the products' discounts" };
  const ctx = runFixups({ items, summary, lines, rules: R, project }, trace);
  // the order's currency: its products' (the delivery can be paid in another), else the summary's
  const currency =
    mostCommon(ctx.items.filter((i) => i.price).map((i) => i.currency)) ||
    mostCommon(Object.values(ctx.summary).map((s) => s.currency));
  const { date, or } = readDateWhy(allLines, R, trace, { dateOrder, today });
  return {
    items: ctx.items,
    summary: ctx.summary,
    date,
    dateOr: or,
    currency,
    site: R.site,
    project,
    trace,
  };
}
