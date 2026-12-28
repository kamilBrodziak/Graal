// @ts-check
// Models page · the filters: what each one holds and which models pass (pure; core/filters.js has the kinds and how they
// work, models-filters.js gives the models' facts and the words).
import { DATE_PRESETS, LONG_AGO_PRESETS, inRange } from "../../core/filters.js";

/** Where a model is published: one of these at a time. @type {Record<string, (on: (site: string) => boolean) => boolean>} */
const SITES = {
  printables: (on) => on("printables"),
  makerworld: (on) => on("makerworld"),
  both: (on) => on("printables") && on("makerworld"),
  onlyPrintables: (on) => on("printables") && !on("makerworld"),
  onlyMakerworld: (on) => on("makerworld") && !on("printables"),
  forum: (on) => on("forum"),
  notForum: (on) => (on("printables") || on("makerworld")) && !on("forum"),
  none: (on) => !on("printables") && !on("makerworld"),
};

/** @type {import('../../core/filters.js').Def} */
const COUNT = { kind: "range", type: "number", min: 0, step: 1, whole: true };

/** @type {Record<string, import('../../core/filters.js').Def>} */
export const FILTERS = {
  site: { kind: "range", picks: Object.keys(SITES) },
  changed: { kind: "range", picks: ["yes", "no"] },
  outdated: { kind: "range", picks: ["yes", "no"] },
  published: { kind: "range", type: "date", presets: DATE_PRESETS },
  siteUpdated: { kind: "range", type: "date", presets: LONG_AGO_PRESETS },
  downloads: COUNT,
  likes: COUNT,
  makes: COUNT,
  game: { kind: "list", search: true },
};

/** The Filters panel's categories: one is shown at a time. */
export const GROUPS = [
  { id: "publishing", filters: ["site", "changed", "outdated"] },
  { id: "dates", filters: ["published", "siteUpdated"] },
  { id: "numbers", filters: ["downloads", "likes", "makes"] },
  { id: "about", filters: ["game"] },
];

/**
 * What the filters look at in a model; models-filters.js works each out only when a filter asks. The counts are both
 * sites' together, null for a model without numbers.
 * @typedef {{ on: (site: string) => boolean, changed: boolean, outdated: boolean, published: string, siteUpdated: string,
 *   downloads: number | null, likes: number | null, makes: number | null, game: string }} Row
 */

/** @type {Record<string, (v: any, row: Row) => boolean>} */
export const TESTS = {
  site: (v, row) => SITES[v.pick](row.on),
  changed: (v, row) => row.changed === (v.pick === "yes"),
  outdated: (v, row) => row.outdated === (v.pick === "yes"),
  published: (v, row) => inRange(row.published, v),
  siteUpdated: (v, row) => inRange(row.siteUpdated, v),
  downloads: (v, row) => inRange(row.downloads, v),
  likes: (v, row) => inRange(row.likes, v),
  makes: (v, row) => inRange(row.makes, v),
  game: (v, row) => v.includes(row.game),
};
