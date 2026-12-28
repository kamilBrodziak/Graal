// Stats › Plays · the filters on your plays (`filters`: app/page-filters.js – the column menus and the Filters panel
// change the same ones), their choices, and the plays they leave, sorted.
import { pageFilters } from "../../app/page-filters.js";
import { moduleLabels } from "../../core/ui/component/labels.js";
import { norm } from "../games/bgg.js";
import { FILTERS, GROUPS, STATES, TESTS } from "./filters.js";
import { view, allRows, fromFirst, playersList, search } from "./plays-data.js";

const labels = await moduleLabels(import.meta.url);

/** What a play has of a list filter: [value, its name]. */
const VALUE = {
  game: (r) => [r.play.gameId, r.play.name],
  place: (r) => [r.play.location, r.play.location],
  result: (r) => [r.result.state],
  kind: (r) => [r.result.kind],
};

/** A list filter's values with how many plays have each: the most common first (results: always in the same order). */
function values(id) {
  if (id === "players") return playersList().map((p) => ({ value: p.id, label: p.name, n: p.count }));
  const by = new Map();
  for (const r of allRows()) {
    const [value, label] = VALUE[id](r);
    if (!value) continue;
    const row = by.get(value) || { value, label, n: 0 };
    by.set(value, row);
    row.n++;
  }
  if (id === "result") return STATES.filter((s) => by.has(s)).map((s) => by.get(s));
  return [...by.values()].sort((a, b) => b.n - a.n || a.value.localeCompare(b.value));
}

function valueName(id, value) {
  if (id === "result" || id === "kind") return labels[`${id}_${value}`];
  if (id === "place") return value;
  return values(id).find((x) => x.value === value)?.label || value;
}

export const filters = pageFilters({
  id: "plays",
  defs: FILTERS,
  groups: GROUPS,
  view,
  labels,
  tests: TESTS,
  values,
  valueName,
  changed: fromFirst,
});

/** Only a game's plays (nothing else filtered). */
export function onlyGame(id) {
  search("");
  filters.clearAll();
  filters.choose("game", id, true);
}

const playerNames = (r) => r.who.map((w) => w.person.name).join(", ");

const SORTS = {
  game: (a, b) => a.play.name.localeCompare(b.play.name),
  date: (a, b) => (a.play.date || "").localeCompare(b.play.date || "") || Number(a.play.id) - Number(b.play.id) || 0,
  result: (a, b) => STATES.indexOf(a.result.state) - STATES.indexOf(b.result.state),
  players: (a, b) => (a.play.players || 0) - (b.play.players || 0) || playerNames(a).localeCompare(playerNames(b)),
  time: (a, b) => (a.play.length || 0) - (b.play.length || 0),
  place: (a, b) => (a.play.location || "").localeCompare(b.play.location || ""),
};

/** The plays the search and the filters leave, sorted (the newest first between equal ones). */
export function rows() {
  const passes = filters.matcher();
  const words = norm(view.q).split(" ").filter(Boolean);
  return allRows()
    .filter((r) => words.every((w) => r.words.includes(w)) && passes(r))
    .sort((a, b) => (view.desc ? -1 : 1) * SORTS[view.sort](a, b) || SORTS.date(b, a));
}
