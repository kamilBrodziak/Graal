// @ts-check
// BoardGameGeek's XML API answers read into plain objects (pure: no fetch, works without DOMParser so tests run in
// Node). /collection -> one row per collection entry (a copy: `collid`), /thing -> a game's details, /plays -> your
// plays. bgg.js merges them into bgg.json.

/** Status flags in display order: [key, colour class]. */
export const STATUSES = [
  ["own", "ok"],
  ["preordered", "accent"],
  ["prevowned", "muted"],
  ["fortrade", "warn"],
  ["wishlist", "info"],
  ["wanttobuy", "info"],
  ["want", "info"],
  ["wanttoplay", "info"],
];
export const STATUS_KEYS = STATUSES.map((s) => s[0]);

/** BGG's language names -> our language codes (an edition in one of these gets its name stored as names[code]). */
const LANG_CODES = {
  polish: "pl",
  english: "en",
  german: "de",
  french: "fr",
  spanish: "es",
  italian: "it",
  czech: "cs",
  dutch: "nl",
  portuguese: "pt",
  japanese: "ja",
  chinese: "zh",
  korean: "ko",
  russian: "ru",
  hungarian: "hu",
  ukrainian: "uk",
  swedish: "sv",
  danish: "da",
  norwegian: "no",
  finnish: "fi",
};
/** BGG's name of one of our language codes ("pl" -> "Polish"), or "". */
export function languageName(code) {
  const name = Object.keys(LANG_CODES).find((k) => LANG_CODES[k] === code);
  return name ? name[0].toUpperCase() + name.slice(1) : "";
}
export function langCodes(languages) {
  return String(languages || "")
    .split(/[;,]/)
    .map((x) => LANG_CODES[x.trim().toLowerCase()])
    .filter(Boolean);
}

/** { pl: "Zaginiona wyspa Arnak" } when your edition's name differs from BGG's English name and its language is known. */
export function localNames(name, original, languages) {
  if (!original || !name || name === original) return undefined;
  const codes = langCodes(languages).filter((c) => c !== "en");
  return codes.length ? Object.fromEntries(codes.map((c) => [c, name])) : undefined;
}

/* ---------- a tiny parser for BGG's flat structure ---------- */

export function decodeEntities(s) {
  return String(s ?? "")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attrs(tag) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = decodeEntities(m[2]);
  return out;
}

/** [{ attrs, body }] for each <tag ...>...</tag> (or self-closing <tag/>); not for nested tags of the same name. */
function xmlElements(xml, tag = "item") {
  const out = [];
  const re = new RegExp(`<${tag}\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/${tag}>)`, "g");
  for (const m of String(xml).matchAll(re)) out.push({ attrs: attrs(m[1]), body: m[3] || "" });
  return out;
}

const childText = (body, tag) => {
  const m = body.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? decodeEntities(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : "";
};
const childAttrs = (body, tag) => [...body.matchAll(new RegExp(`<${tag}\\b([^>]*?)/?>`, "g"))].map((m) => attrs(m[1]));
/** <tag value="…"/>'s value. */
const valueOf = (body, tag) => (childAttrs(body, tag)[0] || {}).value;

/** BGG error/queue messages in an XML body, or "". */
export function xmlError(xml) {
  const s = String(xml);
  const m =
    s.match(/<error\b[^>]*>\s*<message>([\s\S]*?)<\/message>/) ||
    s.match(/<errors?>[\s\S]*?<message>([\s\S]*?)<\/message>/) ||
    s.match(/^\s*(?:<\?xml[^>]*>\s*)?<message>([\s\S]*?)<\/message>/);
  return m ? decodeEntities(m[1]).trim() : "";
}

export const num = (v) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Number(v));
export const flag = (v) => v === "1" || v === 1 || v === true || v === "true";
/** A number that's 0 when BGG doesn't know it: null then. */
const known = (v) => num(v) || null;
const round = (v, digits = 2) => (v === null ? null : Math.round(v * 10 ** digits) / 10 ** digits);

/* ---------- editions (BGG's "versions") ---------- */

/**
 * The box of an edition in mm and kg (BGG gives inches and pounds), or null when BGG has no size for it.
 * @returns {{ w: number, l: number, d: number, kg: number | null } | null}
 */
function boxOf(body) {
  const inch = (tag) => known(valueOf(body, tag));
  const [w, l, d] = ["width", "length", "depth"].map(inch);
  if (!w || !l || !d) return null;
  const lb = inch("weight");
  return {
    w: Math.round(w * 25.4),
    l: Math.round(l * 25.4),
    d: Math.round(d * 25.4),
    kg: lb ? round(lb * 0.4536) : null,
  };
}

/** A version <item> (in a collection entry or a game's versions): { id, name, year, langs, publishers, box }. */
function editionOf({ attrs: a, body }) {
  const links = childAttrs(body, "link");
  const names = childAttrs(body, "name");
  return {
    id: String(a.id || ""),
    name: (names.find((n) => n.type === "primary") || names[0] || {}).value || "",
    year: known(valueOf(body, "yearpublished")),
    langs: links.filter((l) => l.type === "language").map((l) => l.value),
    publishers: links.filter((l) => l.type === "boardgamepublisher").map((l) => l.value),
    box: boxOf(body),
  };
}

/* ---------- ratings and ranks (/collection and /thing with stats=1) ---------- */

/** BGG's community numbers: { average, bayes, usersRated, rank, ranks: [{ name, rank }], owned?, weight?… }. */
function ratingsOf(body) {
  const ranks = childAttrs(body, "rank")
    .map((r) => ({ id: r.name, name: r.friendlyname || r.name, rank: known(r.value), type: r.type }))
    .filter((r) => r.rank);
  /** @type {Record<string, any>} */
  const out = {
    average: round(known(valueOf(body, "average"))),
    bayes: round(known(valueOf(body, "bayesaverage"))),
    usersRated: num(valueOf(body, "usersrated")),
    rank: (ranks.find((r) => r.type === "subtype") || {}).rank || null,
    ranks: ranks.filter((r) => r.type !== "subtype").map(({ id, name, rank }) => ({ id, name, rank })),
  };
  // only in /thing's statistics
  for (const [k, tag] of [
    ["owned", "owned"],
    ["trading", "trading"],
    ["wanting", "wanting"],
    ["wishing", "wishing"],
    ["comments", "numcomments"],
    ["weightVotes", "numweights"],
  ])
    if (childAttrs(body, tag).length) out[k] = num(valueOf(body, tag));
  if (childAttrs(body, "averageweight").length) out.weight = round(known(valueOf(body, "averageweight")));
  return out;
}

/* ---------- /collection ---------- */

/**
 * /collection response -> one row per collection entry (a copy; the same game can be in it more than once, each with
 * its own collid, status, edition and price). `type` overrides the subtype (BGG reports expansions as "boardgame"
 * unless filtered).
 */
export function parseCollectionXml(xml, type = null) {
  // version=1 nests an <item> (your edition) inside <version>: read it apart, so the entries stay flat
  const editions = [];
  const flat = String(xml).replace(/<version>([\s\S]*?)<\/version>/g, (m, inner) => {
    const v = xmlElements(inner)[0];
    editions.push(v ? editionOf(v) : null);
    return `<editionref n="${editions.length - 1}"/>`;
  });
  return xmlElements(flat).map(({ attrs: a, body }) => {
    const st = childAttrs(body, "status")[0] || {};
    const shown = childText(body, "name");
    const original = childText(body, "originalname");
    const ref = childAttrs(body, "editionref")[0];
    const edition = ref ? editions[Number(ref.n)] : null;
    const pi = childAttrs(body, "privateinfo")[0] || {};
    const statsTag = body.match(/<stats\b[\s\S]*?<\/stats>/);
    const stats = statsTag ? statsTag[0] : "";
    const rating = stats ? known((childAttrs(stats, "rating")[0] || {}).value) : null;
    return {
      id: String(a.objectid),
      collid: a.collid ? String(a.collid) : "",
      name: original || shown,
      names: localNames(shown, original, (edition?.langs || []).join(";")),
      paid: pi.pricepaid
        ? { price: num(pi.pricepaid), currency: pi.pp_currency || "", date: pi.acquisitiondate || "" }
        : undefined,
      type: type || (a.subtype === "boardgameexpansion" ? "expansion" : "game"),
      year: num(childText(body, "yearpublished")),
      image: childText(body, "image"),
      thumbnail: childText(body, "thumbnail"),
      numplays: num(childText(body, "numplays")),
      status: Object.fromEntries(STATUS_KEYS.map((k) => [k, flag(st[k])])),
      modified: st.lastmodified || "",
      wishlistPriority: st.wishlist === "1" ? num(st.wishlistpriority) : null,
      edition: edition && (edition.id || edition.name) ? edition : null,
      rating,
      ratings: stats ? { ...ratingsOf(stats), owned: num((childAttrs(stats, "stats")[0] || {}).numowned) } : undefined,
      from: pi.acquiredfrom || "",
      quantity: num(pi.quantity),
      value: num(pi.currvalue) ? { price: num(pi.currvalue), currency: pi.cv_currency || "" } : null,
      location: pi.inventorylocation || "",
      comment: childText(body, "comment"),
      privateComment: childText(body, "privatecomment"),
      condition: childText(body, "conditiontext"),
      wishlistComment: childText(body, "wishlistcomment"),
    };
  });
}

/* ---------- /thing ---------- */

/**
 * A game's blurb from BGG's description: its first paragraph (BGG encodes the text twice: "&amp;#10;"), up to
 * `max` characters – cut at the last sentence that fits, else at a word with "…".
 * @param {string} description @param {number} [max]
 */
export function blurbOf(description, max = 320) {
  const text = decodeEntities(description || "");
  const para =
    text
      .split(/\n\s*\n|\n/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .find((p) => p.length > 1) || "";
  if (para.length <= max) return para;
  const cut = para.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (end > max / 3) return cut.slice(0, end + 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

/**
 * The community's polls: player counts it's best with / recommended at (a count's votes: Best, Recommended, Not
 * recommended – best when Best has the most, recommended when Best + Recommended beat Not recommended), the age it
 * suggests and how much the game depends on its language (1 none … 5 unplayable in another language).
 */
function pollsOf(body) {
  // <poll-summary> (BGG's own words for the same) would read as a <poll>
  const only = body.replace(/<poll-summary\b[\s\S]*?<\/poll-summary>/g, "");
  const polls = Object.fromEntries(xmlElements(only, "poll").map((p) => [p.attrs.name, p]));
  /** @type {{ best: string[], recommended: string[], age: number | null, language: number | null, votes: number }} */
  const out = { best: [], recommended: [], age: null, language: null, votes: 0 };
  const players = polls.suggested_numplayers;
  if (players) {
    out.votes = num(players.attrs.totalvotes) || 0;
    for (const r of xmlElements(players.body, "results")) {
      const votes = Object.fromEntries(childAttrs(r.body, "result").map((x) => [x.value, num(x.numvotes) || 0]));
      const [b, rec, no] = [votes.Best || 0, votes.Recommended || 0, votes["Not Recommended"] || 0];
      if (!b && !rec && !no) continue;
      if (b > rec && b > no) out.best.push(r.attrs.numplayers);
      if (b + rec > no) out.recommended.push(r.attrs.numplayers);
    }
  }
  const top = (p, key) => {
    const rs = p ? childAttrs(p.body, "result").filter((x) => num(x.numvotes)) : [];
    if (!rs.length) return null;
    return num(rs.reduce((a, x) => (num(x.numvotes) > num(a.numvotes) ? x : a))[key]);
  };
  out.age = top(polls.suggested_playerage, "value");
  out.language = top(polls.language_dependence, "level");
  return out;
}

/** /thing response (stats=1, versions=1 when asked) -> details per item. */
export function parseThingXml(xml) {
  // versions=1 nests an <item> per edition inside <versions>: read them apart, so the items stay flat
  const versionLists = [];
  const flat = String(xml).replace(/<versions>([\s\S]*?)<\/versions>/g, (m, inner) => {
    versionLists.push(xmlElements(inner).map(editionOf));
    return `<versionsref n="${versionLists.length - 1}"/>`;
  });
  return xmlElements(flat).map(({ attrs: a, body }) => {
    const names = childAttrs(body, "name");
    const links = childAttrs(body, "link");
    const of = (t) => links.filter((l) => l.type === t);
    const exp = of("boardgameexpansion");
    // a number BGG gives as <minplayers value="1"/>; 0 (not known) is null
    const val = (tag) => known(valueOf(body, tag));
    const ref = childAttrs(body, "versionsref")[0];
    const versions = ref ? versionLists[Number(ref.n)] : null;
    const statistics = body.match(/<statistics\b[\s\S]*?<\/statistics>/);
    return {
      id: String(a.id),
      type: a.type === "boardgameexpansion" ? "expansion" : "game",
      name: (names.find((n) => n.type === "primary") || names[0] || {}).value || "",
      year: num(valueOf(body, "yearpublished")),
      image: childText(body, "image"),
      thumbnail: childText(body, "thumbnail"),
      blurb: blurbOf(childText(body, "description")),
      designers: of("boardgamedesigner")
        .map((l) => l.value)
        .filter((v) => v !== "(Uncredited)"),
      publishers: of("boardgamepublisher").map((l) => l.value),
      categories: of("boardgamecategory").map((l) => l.value),
      mechanics: of("boardgamemechanic").map((l) => l.value),
      minPlayers: val("minplayers"),
      maxPlayers: val("maxplayers"),
      minPlayTime: val("minplaytime") ?? val("playingtime"),
      maxPlayTime: val("maxplaytime") ?? val("playingtime"),
      minAge: val("minage"),
      polls: pollsOf(body),
      ratings: statistics ? ratingsOf(statistics[0]) : undefined,
      // the languages BGG has an edition in, and the editions (versions=1)
      languages: versions ? [...new Set(versions.flatMap((v) => v.langs))].sort() : undefined,
      versions: versions || undefined,
      // on an expansion, inbound links point to its base game(s); on a base game, outbound ones list its expansions
      baseLinks: exp.filter((l) => l.inbound === "true").map((l) => ({ id: String(l.id), name: l.value })),
      expansionLinks: exp.filter((l) => l.inbound !== "true").map((l) => ({ id: String(l.id), name: l.value })),
    };
  });
}

/* ---------- /plays ---------- */

/** A play's player, with only what BGG has for them (a rating of 0: none). @param {Record<string, string>} p */
function playerOf(p) {
  /** @type {Record<string, any>} */
  const out = { name: (p.name || "").trim(), username: p.username || "", win: flag(p.win), new: flag(p.new) };
  for (const [key, v] of [
    ["score", p.score],
    ["color", p.color],
    ["start", p.startposition],
  ])
    if (v && v.trim()) out[key] = v.trim();
  if (known(p.rating)) out.rating = known(p.rating);
  return out;
}

/**
 * /plays page -> { total, plays }. A play: { id, date, gameId, name, quantity, length (minutes), location, players
 * (how many played), won (you won: the player with your username), incomplete, noWinStats (BGG's "don't count in win
 * statistics"), comment, who: [{ name, username, win, new, score, color, start, rating }] (the players; what BGG has
 * nothing for is left out) }.
 * @param {string} xml @param {string} [username]
 */
export function parsePlaysXml(xml, username = "") {
  const head = String(xml).match(/<plays\b([^>]*)>/);
  const total = head ? num(attrs(head[1]).total) || 0 : 0;
  const me = username.trim().toLowerCase();
  const plays = xmlElements(xml, "play").map(({ attrs: a, body }) => {
    const item = childAttrs(body, "item")[0] || {};
    const players = childAttrs(body, "player");
    const mine = me ? players.find((p) => (p.username || "").toLowerCase() === me) : null;
    return {
      id: String(a.id),
      date: a.date || "",
      gameId: String(item.objectid || ""),
      name: item.name || "",
      quantity: num(a.quantity) || 1,
      length: known(a.length),
      location: a.location || "",
      players: players.length,
      won: mine ? flag(mine.win) : null,
      incomplete: flag(a.incomplete),
      noWinStats: flag(a.nowinstats),
      comment: childText(body, "comments"),
      who: players.map(playerOf),
    };
  });
  return { total, plays };
}
