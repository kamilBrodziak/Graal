// @ts-check
// Stats page · what your games are worth to you in plays: a game's cost (the Games page's Total: with its
// expansions, upgrades, bundles, sleeves and insert) against how often and how long you played it.

/**
 * @typedef {{ item: any, cost: number, plays: number, minutes: number }} GameValue
 * cost: in the page's currency (0: no price); minutes: the time logged in its plays.
 */

const perPlayOf = (/** @type {GameValue} */ g) => (g.plays ? g.cost / g.plays : null);
const perHourOf = (/** @type {GameValue} */ g) => (g.minutes ? g.cost / (g.minutes / 60) : null);

/**
 * The whole collection's figures: the priced games you played, what they cost, per play and per hour (of the ones
 * with time logged).
 * @param {GameValue[]} games
 */
export function valueTotals(games) {
  const played = games.filter((g) => g.cost > 0 && g.plays > 0);
  const cost = played.reduce((a, g) => a + g.cost, 0);
  const plays = played.reduce((a, g) => a + g.plays, 0);
  const timed = played.filter((g) => g.minutes > 0);
  const hours = timed.reduce((a, g) => a + g.minutes, 0) / 60;
  const timedCost = timed.reduce((a, g) => a + g.cost, 0);
  return {
    games: played.length,
    cost,
    plays,
    perPlay: plays ? cost / plays : 0,
    hours,
    perHour: hours ? timedCost / hours : 0,
    timed: timed.length,
  };
}

/**
 * The priced, played games by what a play (or an hour) cost: [{ ...game, value }], cheapest first.
 * @param {GameValue[]} games @param {"play" | "hour"} [per]
 */
export function valueRanking(games, per = "play") {
  const of = per === "hour" ? perHourOf : perPlayOf;
  return games
    .filter((g) => g.cost > 0)
    .map((g) => ({ ...g, value: of(g) }))
    .filter((g) => g.value !== null)
    .sort((a, b) => a.value - b.value || String(a.item.name).localeCompare(String(b.item.name)));
}

/**
 * The games a play still costs more than `target` for, with how many more plays bring it down to it: [{ ...game,
 * perPlay, needed }], fewest needed first. Unplayed games count too (their first plays).
 * @param {GameValue[]} games @param {number} target
 */
export function toTarget(games, target) {
  if (!(target > 0)) return [];
  return games
    .filter((g) => g.cost > 0)
    .map((g) => ({ ...g, perPlay: perPlayOf(g), needed: Math.ceil(g.cost / target - 1e-9) - g.plays }))
    .filter((g) => g.needed > 0)
    .sort((a, b) => a.needed - b.needed || b.cost - a.cost);
}

/**
 * The games you own and never played: { count, priced, cost, games (most expensive first) }.
 * @param {GameValue[]} games
 */
export function unplayed(games) {
  const none = games.filter((g) => !g.plays).sort((a, b) => b.cost - a.cost);
  return {
    count: none.length,
    priced: none.filter((g) => g.cost > 0).length,
    cost: none.reduce((a, g) => a + g.cost, 0),
    games: none,
  };
}
