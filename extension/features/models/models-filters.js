// Models page · the filters on your models (`filters`: app/page-filters.js): a model's facts for filters.js, the games to
// pick; and the models the page shows, sorted.
import { pageFilters } from "../../app/page-filters.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { FILTERS, GROUPS, TESTS } from "./filters.js";
import { lib, models, hasNumbers, on, outdated, perMonth, total } from "./models-data.js";
import { publishedAt, siteUpdatedAt, modifiedAt, changedSincePublished, byDateDesc } from "./published.js";

const labels = await moduleLabels(import.meta.url);

const day = (iso) => String(iso || "").slice(0, 10);
const count = (m, key) => (hasNumbers(m) ? total(m, key) : null);

/** A model's row for filters.js TESTS. */
const factsOf = (m) => ({
  on: (site) => on(m, site),
  get changed() {
    return changedSincePublished(m);
  },
  get outdated() {
    return outdated(m);
  },
  get published() {
    return day(publishedAt(m));
  },
  get siteUpdated() {
    return day(siteUpdatedAt(m));
  },
  get downloads() {
    return count(m, "downloads");
  },
  get likes() {
    return count(m, "likes");
  },
  get makes() {
    return count(m, "makes");
  },
  game: m.game || "",
});

/** The games your models are for, with how many each has: the most first. */
function games() {
  const by = new Map();
  for (const m of models()) if (m.game) by.set(m.game, (by.get(m.game) || 0) + 1);
  return [...by].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

export const filters = pageFilters({
  id: "models",
  defs: FILTERS,
  groups: GROUPS,
  view: lib,
  labels,
  tests: TESTS,
  values: games,
});

const BY_DATE = {
  modified: modifiedAt,
  published: publishedAt,
  siteUpdated: siteUpdatedAt,
  created: (m) => m.createdAt,
};
const BY_COUNT = {
  downloads: (m) => total(m, "downloads"),
  likes: (m) => total(m, "likes"),
  makes: (m) => total(m, "makes"),
  perMonth,
};
const byTitle = (a, b) => (a.title || "").localeCompare(b.title || "");

/** The models the search and the filters leave, sorted. */
export function shownModels() {
  const q = lib.q.trim().toLowerCase();
  const passes = filters.matcher();
  const list = models()
    .filter((m) => !q || `${m.title} ${m.game}`.toLowerCase().includes(q))
    .filter((m) => passes(factsOf(m)));
  let sorter = byTitle;
  if (BY_DATE[lib.sort]) sorter = byDateDesc(BY_DATE[lib.sort]);
  else if (BY_COUNT[lib.sort]) sorter = (a, b) => BY_COUNT[lib.sort](b) - BY_COUNT[lib.sort](a);
  return list.sort((a, b) => sorter(a, b) || byTitle(a, b));
}
