// @ts-check
// Who won your plays, and with what score: per player where players play against each other, together where the game
// is played against (BGG's plays don't say which: the game's "Cooperative Game" mechanic and who won do). The Games
// page's Stats tab and Stats › Plays draw it.

/**
 * @typedef {{ name: string, username: string, win: boolean, new: boolean, score?: string, color?: string,
 *   start?: string, rating?: number }} Player a play's player (bgg-xml.js)
 * @typedef {{ id: string, name: string, you: boolean }} Person
 * @typedef {{ of: (p: Player) => Person }} People
 */

const low = (/** @type {string | undefined} */ s) => (s || "").trim().toLowerCase();
const times = (/** @type {any} */ p) => p.quantity || 1;

/**
 * The people in your plays: `of(player)` -> who it is, the same person in every play – by BGG username, or by name (a
 * name that has one username in other plays is that user's). name: the one in their newest play; "" when BGG has
 * neither.
 * @param {any[]} plays @param {string} [me] your BGG username
 * @returns {People}
 */
export function peopleOf(plays, me = "") {
  /** @type {Map<string, Set<string>>} */
  const users = new Map();
  const all = [...plays]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .flatMap((p) => /** @type {Player[]} */ (p.who || []));
  for (const w of all)
    if (w.name && w.username)
      (users.get(low(w.name)) || users.set(low(w.name), new Set()).get(low(w.name)))?.add(low(w.username));
  const idOf = (/** @type {Player} */ w) => {
    if (w.username) return `u:${low(w.username)}`;
    const known = users.get(low(w.name));
    if (known?.size === 1) return `u:${[...known][0]}`;
    return w.name ? `n:${low(w.name)}` : "";
  };
  /** @type {Map<string, string>} */
  const names = new Map();
  for (const w of all) if (w.name && !names.has(idOf(w))) names.set(idOf(w), w.name);
  const mine = me.trim() ? `u:${low(me)}` : null;
  return {
    of: (w) => {
      const id = idOf(w);
      return { id, name: names.get(id) || w.username || "", you: id === mine };
    },
  };
}

/** A game BGG lists as cooperative (semi-cooperative and team games have winners of their own). @param {any} item */
export const isCoop = (item) => (item?.mechanics || []).includes("Cooperative Game");

/**
 * How a play is won: "together" (all of them against the game, alone too), "solo" (one player of a game that isn't
 * cooperative) or "versus". A cooperative game played with some winners only (a traitor, its competitive mode) is
 * versus; a game whose mechanics Graal doesn't know is together when everyone won.
 * @param {any} play @param {any} item the game in your collection, when it is
 * @returns {"together" | "solo" | "versus"}
 */
export function playKind(play, item) {
  /** @type {Player[]} */
  const who = play.who || [];
  const n = who.length || play.players || 0;
  const won = who.filter((w) => w.win).length;
  if (n <= 1) return isCoop(item) ? "together" : "solo";
  if (isCoop(item)) return won === 0 || won === n ? "together" : "versus";
  return won === n && !item?.mechanics?.length ? "together" : "versus";
}

/**
 * How a play ended: { kind, state, winners }. state: "won" / "lost" (you, or all of you together), "winner" (someone
 * won and you weren't in it), "none" (no winner noted), "unfinished".
 * @param {any} play @param {any} item @param {People} people
 */
export function playResult(play, item, people) {
  const kind = playKind(play, item);
  /** @type {Player[]} */
  const who = play.who || [];
  const winners = who.filter((w) => w.win).map(people.of);
  const done = (/** @type {string} */ state) => ({ kind, state, winners });
  if (play.incomplete) return done("unfinished");
  if (!who.length) return done(play.won === true ? "won" : play.won === false ? "lost" : "none");
  if (kind === "together") return done(winners.length ? "won" : "lost");
  if (!winners.length) return done("none");
  if (play.won === true || winners.some((w) => w.you)) return done("won");
  return done(play.won === false || who.some((w) => people.of(w).you) ? "lost" : "winner");
}

/** A score as a number, null when there's none ("12,5" too). @param {string | undefined} s */
export function scoreOf(s) {
  const n = Number(String(s ?? "").replace(",", "."));
  return s && isFinite(n) ? n : null;
}

/**
 * A game's results: { players: [{ …Person, won, of }] (against each other; most wins first), versus (plays with a
 * winner), noWinner (plays without one: not counted), together: { won, of, best (score) }, solo: { won, of },
 * scores: [{ …Person, best, average, plays }] (highest first; not the ones played together), average: { all, winners }
 * (the players' scores; the ones played together only when there are no others; null: none) }. Unfinished plays and the
 * ones BGG leaves out of win statistics count nowhere.
 * @param {any[]} plays @param {any} item @param {People} people
 */
export function gameResults(plays, item, people) {
  /** @type {Map<string, Person & { won: number, of: number }>} */
  const players = new Map();
  /** @type {Map<string, Person & { list: number[] }>} */
  const scored = new Map();
  /** every score, and the winners': of the plays against each other or alone, and of the ones together */
  const all = { own: /** @type {number[]} */ ([]), together: /** @type {number[]} */ ([]) };
  const won = { own: /** @type {number[]} */ ([]), together: /** @type {number[]} */ ([]) };
  const mean = (/** @type {number[]} */ list) => (list.length ? list.reduce((a, n) => a + n, 0) / list.length : null);
  const out = {
    versus: 0,
    noWinner: 0,
    together: { won: 0, of: 0, best: /** @type {number | null} */ (null) },
    solo: { won: 0, of: 0 },
  };
  for (const p of plays) {
    if (p.incomplete || p.noWinStats || !p.who?.length) continue;
    const kind = playKind(p, item);
    /** @type {Player[]} */
    const who = p.who;
    const winners = who.filter((w) => w.win).length;
    if (kind !== "versus") {
      out[kind].of += times(p);
      if (winners) out[kind].won += times(p);
    } else if (!winners) out.noWinner += times(p);
    else {
      out.versus += times(p);
      for (const w of who) {
        const person = people.of(w);
        if (!person.id) continue;
        const row = players.get(person.id) || { ...person, won: 0, of: 0 };
        players.set(person.id, row);
        row.of += times(p);
        if (w.win) row.won += times(p);
      }
    }
    // a play where nobody has more than 0 has no scores: the app that logged it filled them in
    if (!who.some((w) => scoreOf(w.score))) continue;
    for (const w of who) {
      const score = scoreOf(w.score);
      if (score === null) continue;
      const side = kind === "together" ? "together" : "own";
      all[side].push(score);
      if (w.win) won[side].push(score);
      if (kind === "together") {
        out.together.best = Math.max(out.together.best ?? score, score);
        continue;
      }
      const person = people.of(w);
      if (!person.id) continue;
      const row = scored.get(person.id) || { ...person, list: [] };
      scored.set(person.id, row);
      row.list.push(score);
    }
  }
  const byName = (/** @type {Person} */ a, /** @type {Person} */ b) => a.name.localeCompare(b.name);
  const side = all.own.length ? "own" : "together";
  return {
    ...out,
    average: { all: mean(all[side]), winners: mean(won[side]) },
    players: [...players.values()].sort((a, b) => b.won - a.won || a.of - b.of || byName(a, b)),
    scores: [...scored.values()]
      .map(({ list, ...person }) => ({
        ...person,
        best: Math.max(...list),
        average: list.reduce((a, n) => a + n, 0) / list.length,
        plays: list.length,
      }))
      .sort((a, b) => b.best - a.best || byName(a, b)),
  };
}
