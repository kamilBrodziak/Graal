// @ts-check
// Stats › Plays · the filters: what each one holds and which plays pass (pure; core/filters.js has the kinds and how
// they work, plays-filters.js the choices and the words).
import { DATE_PRESETS, inRange } from "../../core/filters.js";

/** How a play ended, in the filter's order. */
export const STATES = ["won", "lost", "winner", "none", "unfinished"];
/** How a play is won (features/games/play-results.js playKind). */
export const KINDS = ["versus", "together", "solo"];

/** @type {Record<string, import('../../core/filters.js').Def>} */
export const FILTERS = {
  game: { kind: "list", search: true },
  date: { kind: "range", type: "date", presets: DATE_PRESETS },
  time: { kind: "range", type: "number", min: 0, step: 5, whole: true, picks: ["without"] },
  place: { kind: "list", search: true },
  comment: { kind: "range", picks: ["with", "without"] },
  result: { kind: "list", values: STATES },
  kind: { kind: "list", values: KINDS },
  count: { kind: "range", type: "number", min: 1, step: 1, whole: true },
  players: { kind: "list", search: true },
};

/** The Filters panel's categories: one is shown at a time. */
export const GROUPS = [
  { id: "play", filters: ["game", "date", "time", "place", "comment"] },
  { id: "result", filters: ["result", "kind"] },
  { id: "players", filters: ["players", "count"] },
];

/**
 * A row of the table (plays-data.js allRows).
 * @typedef {{ play: any, result: { state: string, kind: string }, who: { person: { id: string, name: string } }[] }} Row
 */

/** @type {Record<string, (v: any, row: Row) => boolean>} */
export const TESTS = {
  game: (v, { play }) => v.includes(play.gameId),
  date: (v, { play }) => inRange(play.date, v),
  time: (v, { play }) => (v.pick ? !play.length : inRange(play.length || null, v)),
  place: (v, { play }) => v.includes(play.location),
  comment: (v, { play }) => !!play.comment === (v.pick === "with"),
  result: (v, { result }) => v.includes(result.state),
  kind: (v, { result }) => v.includes(result.kind),
  count: (v, { play, who }) => inRange(who.length || play.players || null, v),
  // the plays with all of them, not any
  players: (v, { who }) => v.every((/** @type {string} */ id) => who.some((w) => w.person.id === id)),
};
