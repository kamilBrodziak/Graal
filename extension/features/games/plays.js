// @ts-check
// Your plays from BGG (Sync reads them: bgg-api.js fetchPlays), kept in bgg.json:
//   plays: { items: { "<play id>": Play }, total (BGG's count), at (when read) }
// Play: { id, date, gameId, name, quantity, length (minutes), location, players (how many), won, incomplete,
//   noWinStats, comment, who: [{ name, username, win, new, score?, color?, start?, rating? }] } (bgg-xml.js)
// Who won what in them, per player or together: play-results.js.
// Each game's numplays and lastPlayed come from them once they're read (the collection's count only changes when the
// game's status does, so it falls behind).

/** Plays read from BGG into the db. complete: every play was read (the ones not among them were deleted). */
/** @param {any} db @param {{ plays: any[], total: number, complete: boolean }} read @param {string} [at] */
export function mergePlays(db, read, at = new Date().toISOString()) {
  const before = db.plays?.items || {};
  const items = read.complete ? {} : { ...before };
  for (const p of read.plays) items[p.id] = p;
  const added = Object.keys(items).filter((id) => !before[id]).length;
  const removed = Object.keys(before).filter((id) => !items[id]).length;
  db.plays = { items, total: read.total, at };
  playCounts(db);
  return { added, removed, total: Object.keys(items).length };
}

/** The plays kept before Graal read who played (their scores, comments): the next sync reads every play again. */
export const lacksPlayers = (/** @type {any} */ db) => Object.values(db?.plays?.items || {}).some((p) => !p.who);

/** A play that says whether you won: you're in it, it was finished and BGG counts it in win statistics. @param {any} p */
export const countsWin = (p) => p.won !== null && p.won !== undefined && !p.incomplete && !p.noWinStats;

/** Each game's numplays and lastPlayed from the plays (games with none: 0). */
export function playCounts(db) {
  if (!db.plays) return;
  const by = playsByGame(db);
  for (const it of Object.values(db.items)) {
    const list = by.get(it.id) || [];
    const n = list.reduce((a, p) => a + (p.quantity || 1), 0);
    if (!n && !it.numplays && !it.lastPlayed) continue;
    it.numplays = n;
    it.lastPlayed = list.reduce((a, p) => (p.date > a ? p.date : a), "") || null;
  }
}

/** game id -> its plays. @param {any} db @returns {Map<string, any[]>} */
export function playsByGame(db) {
  const by = new Map();
  for (const p of Object.values(db.plays?.items || {}))
    (by.get(p.gameId) || by.set(p.gameId, []).get(p.gameId)).push(p);
  return by;
}

/**
 * A game's plays in numbers: { count, days (different days played), first, last, minutes (played, where logged), timed (how many
 * plays have their time), won
 * (of the plays you're in), withYou, perYear: [[year, count]] (newest first), players (the most common count) }.
 * @param {any[]} plays
 */
export function playStats(plays) {
  const count = plays.reduce((a, p) => a + (p.quantity || 1), 0);
  const dates = plays
    .map((p) => p.date)
    .filter(Boolean)
    .sort();
  /** @type {Map<string, number>} */
  const years = new Map();
  /** @type {Map<number, number>} */
  const players = new Map();
  for (const p of plays) {
    const y = (p.date || "").slice(0, 4);
    if (y) years.set(y, (years.get(y) || 0) + (p.quantity || 1));
    if (p.players) players.set(p.players, (players.get(p.players) || 0) + 1);
  }
  const mine = plays.filter(countsWin);
  return {
    count,
    days: new Set(dates).size,
    first: dates[0] || "",
    last: dates[dates.length - 1] || "",
    minutes: plays.reduce((a, p) => a + (p.length || 0) * (p.quantity || 1), 0),
    timed: plays.reduce((a, p) => a + (p.length ? p.quantity || 1 : 0), 0),
    won: mine.filter((p) => p.won).length,
    withYou: mine.length,
    perYear: [...years].sort((a, b) => b[0].localeCompare(a[0])),
    players: [...players].sort((a, b) => b[1] - a[1])[0]?.[0] || null,
  };
}
