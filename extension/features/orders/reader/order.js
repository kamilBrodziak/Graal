// @ts-check
// Reading a shop's order page, stage by stage:
//   snapshot (../page/snapshot.js: rows with prices + the page's text lines)
//   -> rows.js     the products (skipping recommendations, schedules, offers; bundles and their cards)
//   -> summary.js  subtotal / shipping / discount / tax / total from the text lines
//   -> fixups.js   corrections learned from real pages (named, in order, can be turned off per shop)
//   -> dates.js    the order date
// Words and patterns: ../rules/*.json. Every decision is in `trace` (why it read what it read).
import { rulesFor } from "./rules.js";
import { readRows } from "./rows.js";
import { summaryLines, readSummary } from "./summary.js";
import { runFixups } from "./fixups.js";
import { readDate } from "./dates.js";
import { Trace } from "./trace.js";

/**
 * @param {{ rows?: any[], lines?: string[], url?: string, title?: string }} snapshot
 * @param {{ rules?: import("./rules.js").Rules, userRules?: any }} [opts] rules: already compiled; userRules: your rules/orders.json
 * @returns {{ items: any[], summary: Record<string, any>, date: string | null, currency: string | null, site: string | null, project: string | null, trace: Trace }}
 */
export function readOrder(snapshot, { rules, userRules = null } = {}) {
  const R = rules || rulesFor(snapshot.url || "", userRules);
  const trace = new Trace();
  if (R.site) trace.add("rules", `shop rules: ${R.site}`, { rule: `sites.${R.site}` });
  const items = readRows(snapshot.rows, R, trace);
  const allLines = snapshot.lines || [];
  const lines = summaryLines(allLines, R, trace);
  const summary = readSummary(lines, R, trace);
  const ctx = runFixups({ items, summary, lines, rules: R }, trace);
  // the order's currency: the most common one on its products and summary
  const counts = {};
  for (const c of [...ctx.items.map((i) => i.currency), ...Object.values(ctx.summary).map((s) => s.currency)].filter(
    Boolean,
  ))
    counts[c] = (counts[c] || 0) + 1;
  const currency = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  // the game the whole order is for, named by the page's title (a crowdfunding project: sites.json `project`)
  const project = R.project?.exec(snapshot.title || "")?.[1]?.trim() || null;
  if (project)
    trace.add("project", `the order's project: ${project} (the page's title)`, { rule: `sites.${R.site}.project` });
  return {
    items: ctx.items,
    summary: ctx.summary,
    date: readDate(allLines, R, trace),
    currency,
    site: R.site,
    project,
    trace,
  };
}
