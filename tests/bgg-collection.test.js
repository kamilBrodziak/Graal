// BGG collection beyond the basics: copies (collid), a partial ("modified since") sync, ratings and ranks, editions
// and the box size, the community's polls, plays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeClock } from "./helpers/fake-clock.js";
import {
  parseCollectionXml,
  parseThingXml,
  parsePlaysXml,
  parseCollectionCsv,
  emptyDb,
  mergeCollection,
  mergeDetails,
  needsDetails,
  boxOf,
  boxText,
  countsText,
  fetchPlays,
  fetchCollection,
} from "../extension/features/games/bgg.js";
import { mergePlays, playStats, playsByGame, lacksPlayers } from "../extension/features/games/plays.js";
import { renderBlocks } from "../extension/features/models/template/render.js";
import { defaultTemplate } from "../extension/features/models/template/defaults.js";
import { emptyModel } from "../extension/features/models/template/model.js";
import { gameBox } from "../extension/features/models/context.js";

// a game twice in the collection: an owned Polish edition (with its box) and a previously owned copy
const COLLECTION = `<items totalitems="3">
  <item objecttype="thing" objectid="3076" subtype="boardgame" collid="101">
    <name sortindex="1">Puerto Rico (edycja polska)</name>
    <originalname>Puerto Rico</originalname>
    <yearpublished>2014</yearpublished>
    <stats minplayers="3" maxplayers="5" numowned="80000">
      <rating value="8.5">
        <usersrated value="70000" />
        <average value="7.95123" />
        <bayesaverage value="7.81" />
        <ranks>
          <rank type="subtype" id="1" name="boardgame" friendlyname="Board Game Rank" value="40" bayesaverage="7.81" />
          <rank type="family" id="5497" name="strategygames" friendlyname="Strategy Game Rank" value="30" bayesaverage="7.8" />
        </ranks>
      </rating>
    </stats>
    <status own="1" prevowned="0" fortrade="0" want="0" wanttoplay="1" wanttobuy="0" wishlist="0" preordered="0" lastmodified="2026-01-02 10:00:00" />
    <numplays>4</numplays>
    <privateinfo pp_currency="PLN" pricepaid="150.00" cv_currency="PLN" currvalue="120" quantity="1" acquisitiondate="2026-01-01" acquiredfrom="Example Shop" inventorylocation="Shelf 2">
      <privatecomment>Gift</privatecomment>
    </privateinfo>
    <comment>Great game</comment>
    <version>
      <item type="boardgameversion" id="555">
        <thumbnail>t.jpg</thumbnail>
        <link type="boardgameversion" id="3076" value="Puerto Rico" inbound="true" />
        <name type="primary" sortindex="1" value="Polish edition" />
        <link type="boardgamepublisher" id="9" value="Example Publisher" />
        <yearpublished value="2014" />
        <productcode value="" />
        <width value="11.6535" />
        <length value="11.6535" />
        <depth value="2.83465" />
        <weight value="4.2" />
        <link type="language" id="2" value="Polish" />
      </item>
    </version>
  </item>
  <item objecttype="thing" objectid="3076" subtype="boardgame" collid="102">
    <name sortindex="1">Puerto Rico</name>
    <yearpublished>2002</yearpublished>
    <stats minplayers="3" maxplayers="5" numowned="80000"><rating value="N/A"><average value="7.95" /></rating></stats>
    <status own="0" prevowned="1" fortrade="0" want="0" wanttoplay="0" wanttobuy="0" wishlist="0" preordered="0" lastmodified="2020-01-01 10:00:00" />
    <numplays>4</numplays>
  </item>
  <item objecttype="thing" objectid="12" subtype="boardgame" collid="103">
    <name sortindex="1">Ra</name>
    <status own="0" prevowned="0" fortrade="0" want="0" wanttoplay="0" wanttobuy="0" wishlist="1" wishlistpriority="2" preordered="0" lastmodified="2020-01-01 10:00:00" />
    <wishlistcomment>Second edition</wishlistcomment>
  </item>
</items>`;

const THING = `<items>
  <item type="boardgame" id="3076">
    <name type="primary" sortindex="1" value="Puerto Rico" />
    <yearpublished value="2002" />
    <minplayers value="3" /><maxplayers value="5" /><minage value="12" />
    <poll name="suggested_numplayers" title="User Suggested Number of Players" totalvotes="100">
      <results numplayers="2"><result value="Best" numvotes="1" /><result value="Recommended" numvotes="5" /><result value="Not Recommended" numvotes="60" /></results>
      <results numplayers="3"><result value="Best" numvotes="20" /><result value="Recommended" numvotes="40" /><result value="Not Recommended" numvotes="5" /></results>
      <results numplayers="4"><result value="Best" numvotes="60" /><result value="Recommended" numvotes="20" /><result value="Not Recommended" numvotes="1" /></results>
      <results numplayers="5"><result value="Best" numvotes="30" /><result value="Recommended" numvotes="40" /><result value="Not Recommended" numvotes="2" /></results>
      <results numplayers="5+"><result value="Best" numvotes="0" /><result value="Recommended" numvotes="0" /><result value="Not Recommended" numvotes="20" /></results>
    </poll>
    <poll-summary name="suggested_numplayers" title="User Suggested Number of Players">
      <result name="bestwith" value="Best with 4 players" />
    </poll-summary>
    <poll name="suggested_playerage" title="User Suggested Player Age" totalvotes="10">
      <results><result value="10" numvotes="3" /><result value="12" numvotes="7" /></results>
    </poll>
    <poll name="language_dependence" title="Language Dependence" totalvotes="10">
      <results><result level="1" value="No necessary in-game text" numvotes="9" /><result level="2" value="Some" numvotes="1" /></results>
    </poll>
    <link type="boardgamemechanic" id="2" value="Variable Phase Order" />
    <link type="boardgamecategory" id="1" value="Economic" />
    <versions>
      <item type="boardgameversion" id="555">
        <name type="primary" sortindex="1" value="Polish edition" />
        <yearpublished value="2014" />
        <width value="11.6535" /><length value="11.6535" /><depth value="2.83465" /><weight value="0" />
        <link type="language" id="2" value="Polish" />
      </item>
      <item type="boardgameversion" id="556">
        <name type="primary" sortindex="1" value="English edition" />
        <yearpublished value="2002" />
        <width value="12" /><length value="12" /><depth value="3" /><weight value="0" />
        <link type="language" id="1" value="English" />
      </item>
      <item type="boardgameversion" id="557">
        <name type="primary" sortindex="1" value="German edition" />
        <yearpublished value="2002" />
        <width value="0" /><length value="0" /><depth value="0" />
        <link type="language" id="3" value="German" />
      </item>
    </versions>
    <statistics page="1">
      <ratings>
        <usersrated value="70001" /><average value="7.96" /><bayesaverage value="7.82" />
        <ranks><rank type="subtype" id="1" name="boardgame" friendlyname="Board Game Rank" value="41" bayesaverage="7.82" /></ranks>
        <stddev value="1.4" /><median value="0" />
        <owned value="80001" /><trading value="900" /><wanting value="400" /><wishing value="5000" />
        <numcomments value="9000" /><numweights value="5000" /><averageweight value="3.27" />
      </ratings>
    </statistics>
  </item>
</items>`;

test("a game in the collection twice: one entry, a copy each, the statuses of both", () => {
  const rows = parseCollectionXml(COLLECTION, "game");
  assert.equal(rows.length, 3);
  const [a] = rows;
  assert.equal(a.collid, "101");
  assert.deepEqual(a.edition.box, { w: 296, l: 296, d: 72, kg: 1.91 });
  assert.deepEqual(a.edition.langs, ["Polish"]);
  assert.deepEqual(
    [a.from, a.location, a.privateComment, a.comment],
    ["Example Shop", "Shelf 2", "Gift", "Great game"],
  );
  assert.deepEqual(a.value, { price: 120, currency: "PLN" });
  assert.equal(a.rating, 8.5);
  assert.deepEqual(
    [a.ratings.average, a.ratings.bayes, a.ratings.rank, a.ratings.owned, a.ratings.ranks],
    [7.95, 7.81, 40, 80000, [{ id: "strategygames", name: "Strategy Game Rank", rank: 30 }]],
  );
  assert.equal(rows[1].rating, null); // "N/A"
  assert.equal(rows[2].wishlistPriority, 2);

  const db = emptyDb();
  const r = mergeCollection(db, rows, "api");
  assert.deepEqual(r, { added: 2, updated: 0, removed: 0 });
  const pr = db.items["3076"];
  assert.equal(pr.copies.length, 2);
  assert.deepEqual(
    pr.copies.map((c) => c.status),
    [{ own: true, wanttoplay: true }, { prevowned: true }],
  );
  // the owned copy names the game; both statuses count
  assert.deepEqual([pr.name, pr.names.pl, pr.year], ["Puerto Rico", "Puerto Rico (edycja polska)", 2014]);
  assert.ok(pr.status.own && pr.status.prevowned && pr.status.wanttoplay && !pr.status.wishlist);
  assert.equal(pr.paid.price, 150);
  assert.equal(pr.rating, 8.5);
  assert.deepEqual(boxOf(pr), { w: 296, l: 296, d: 72, kg: 1.91, edition: "Polish edition", yours: true });
  assert.equal(boxText(boxOf(pr)), "296 × 296 × 72 mm");
  assert.equal(db.collectionVersion, 2);
  assert.ok(db.lastFull);
});

test("a partial sync changes only the copies in it and never removes a game", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionXml(COLLECTION, "game"), "api", { at: "2026-01-01T00:00:00.000Z" });
  const changed = parseCollectionXml(COLLECTION, "game")
    .filter((x) => x.collid === "102")
    .map((x) => ({ ...x, status: { ...x.status, prevowned: false, fortrade: true } }));
  const r = mergeCollection(db, changed, "api", { partial: true, at: "2026-02-01T00:00:00.000Z" });
  assert.deepEqual(r, { added: 0, updated: 1, removed: 0 });
  const pr = db.items["3076"];
  assert.equal(pr.copies.length, 2);
  assert.ok(pr.status.own && pr.status.fortrade && !pr.status.prevowned);
  assert.ok(db.items["12"].inCollection); // not in the partial listing, still there
  assert.equal(db.lastApi, "2026-02-01T00:00:00.000Z");
  assert.equal(db.lastFull, "2026-01-01T00:00:00.000Z");
  // a full listing without Ra: it leaves the collection
  mergeCollection(
    db,
    parseCollectionXml(COLLECTION, "game").filter((x) => x.id !== "12"),
    "api",
  );
  assert.equal(db.items["12"].inCollection, false);
});

test("the API asks for what changed since the last sync (a day earlier), with stats and editions", async (t) => {
  fakeClock(t);
  const urls = [];
  const fake = async (url) => (urls.push(url), { status: 200, ok: true, text: async () => "<items></items>" });
  await fetchCollection("someone", "tok", () => {}, fake, { since: "2026-03-10T12:00:00.000Z" });
  assert.ok(
    urls.every((u) => u.includes("modifiedsince=2026-03-09") && u.includes("stats=1") && u.includes("version=1")),
  );
  urls.length = 0;
  await fetchCollection("someone", "tok", () => {}, fake);
  assert.ok(urls.every((u) => !u.includes("modifiedsince")));
});

test("details: statistics, polls, mechanics, languages and the editions in your languages", () => {
  const [d] = parseThingXml(THING);
  assert.deepEqual(d.polls, { best: ["4"], recommended: ["3", "4", "5"], age: 12, language: 1, votes: 100 });
  assert.deepEqual(d.mechanics, ["Variable Phase Order"]);
  assert.deepEqual(d.languages, ["English", "German", "Polish"]);
  assert.equal(d.name, "Puerto Rico"); // the editions' names don't count
  assert.deepEqual(
    [d.ratings.weight, d.ratings.owned, d.ratings.wishing, d.ratings.rank, d.ratings.weightVotes],
    [3.27, 80001, 5000, 41, 5000],
  );
  const db = emptyDb();
  mergeCollection(db, parseCollectionXml(COLLECTION, "game").slice(1), "api"); // only the copy without an edition
  mergeDetails(db, [d], { langs: ["English"] });
  const pr = db.items["3076"];
  assert.deepEqual(
    pr.versions.map((v) => v.id),
    ["556"],
  );
  assert.equal(pr.ratings.average, 7.96); // details' numbers are newer
  assert.ok(!needsDetails(db).includes("3076"));
  // no copy with a box: the size BGG's editions in your languages have
  assert.deepEqual(boxOf(pr), { w: 305, l: 305, d: 76, kg: null, edition: "English edition", yours: false });
  assert.equal(countsText(["1", "2", "3", "5", "6+"]), "1–3, 5, 6+");
});

test("the {{box}} variable: the model's game's box, its line left out without one", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionXml(COLLECTION, "game"), "api");
  const data = { bgg: db, games: {}, settings: {}, templates: [], plans: { items: [] } };
  const template = defaultTemplate();
  const model = { ...emptyModel("m1", template), game: "Puerto Rico", bggId: "3076" };
  assert.equal(gameBox(data, model), "296 × 296 × 72 mm");
  const supports = (ctx) =>
    renderBlocks(model, template, ctx)
      .find((b) => b.sid === "supports")
      .parts.flatMap((p) => p.list || []);
  assert.ok(supports({ box: gameBox(data, model) }).includes("**Box:** 296 × 296 × 72 mm"));
  assert.ok(!supports({}).some((x) => /Box:/.test(x)));
});

const plays = (n, from = 0) =>
  `<plays username="someone" userid="1" total="${n}" page="1">${Array.from(
    { length: Math.min(100, n - from) },
    (_, i) =>
      `<play id="${n - from - i}" date="2026-0${1 + (i % 3)}-1${i % 10}" quantity="1" length="${i % 2 ? 60 : 0}" incomplete="0" nowinstats="0" location="">
  <item name="Puerto Rico" objecttype="thing" objectid="3076"><subtypes><subtype value="boardgame" /></subtypes></item>
  <players><player username="someone" userid="1" name="Me" win="${i % 2}" /><player username="" userid="0" name="Friend" win="0" /></players>
</play>`,
  ).join("")}</plays>`;

test("plays: read with their players, counted per game", () => {
  const r = parsePlaysXml(plays(3), "Someone");
  assert.equal(r.total, 3);
  assert.deepEqual(Object.keys(r.plays[0]).sort(), [
    "comment",
    "date",
    "gameId",
    "id",
    "incomplete",
    "length",
    "location",
    "name",
    "noWinStats",
    "players",
    "quantity",
    "who",
    "won",
  ]);
  assert.deepEqual(r.plays[1].who, [
    { name: "Me", username: "someone", win: true, new: false },
    { name: "Friend", username: "", win: false, new: false },
  ]);
  assert.deepEqual([r.plays[0].players, r.plays[0].won, r.plays[1].won], [2, false, true]);
  const db = emptyDb();
  mergeCollection(db, parseCollectionXml(COLLECTION, "game"), "api");
  mergePlays(db, { ...r, complete: true });
  assert.equal(db.items["3076"].numplays, 3);
  assert.equal(db.items["3076"].lastPlayed, "2026-03-12");
  const s = playStats(playsByGame(db).get("3076"));
  assert.deepEqual([s.count, s.won, s.withYou, s.minutes, s.timed, s.players], [3, 1, 3, 60, 1, 2]);
  // a complete read drops plays deleted on BGG; a partial one keeps them
  mergePlays(db, { plays: r.plays.slice(0, 1), total: 1, complete: true });
  assert.equal(db.items["3076"].numplays, 1);
});

test("plays: scores, colours, ratings and the comment; only what BGG has", () => {
  const { plays: list } =
    parsePlaysXml(`<plays total="1"><play id="9" date="2026-01-01" quantity="1" length="0" incomplete="0" nowinstats="1" location="Home">
  <item name="Puerto Rico" objecttype="thing" objectid="3076"></item>
  <comments>Close &amp; fun</comments>
  <players><player username="" userid="0" name="Anna" startposition="1" color="Red" score="0" new="1" rating="8" win="0" />
  <player username="" userid="0" name="" startposition="" color="" score="" new="0" rating="0" win="0" /></players></play></plays>`);
  assert.deepEqual([list[0].comment, list[0].noWinStats], ["Close & fun", true]);
  assert.deepEqual(list[0].who, [
    { name: "Anna", username: "", win: false, new: true, score: "0", color: "Red", start: "1", rating: 8 },
    { name: "", username: "", win: false, new: false },
  ]);
  assert.ok(lacksPlayers({ plays: { items: { a: { id: "a" }, 9: list[0] } } }));
  assert.ok(!lacksPlayers({ plays: { items: { 9: list[0] } } }));
});

test("plays: a normal sync stops at the first page of plays it knows, unless the count is off", async (t) => {
  fakeClock(t);
  const pages = [];
  const fake = (n) => async (url) => {
    const page = Number(url.match(/page=(\d+)/)[1]);
    pages.push(page);
    return { status: 200, ok: true, text: async () => plays(n, (page - 1) * 100) };
  };
  const known = new Set(Array.from({ length: 250 }, (_, i) => String(i + 1)));
  let r = await fetchPlays("someone", "tok", () => {}, { known }, fake(250));
  assert.deepEqual([pages, r.complete], [[1], false]);
  pages.length = 0;
  // one known play less than BGG counts (one logged with an old date): it reads on to the end
  known.delete("5");
  r = await fetchPlays("someone", "tok", () => {}, { known }, fake(250));
  assert.deepEqual([pages, r.complete, r.plays.length], [[1, 2, 3], true, 250]);
});

test("the CSV export gives copies, ratings and editions too", () => {
  const csv = `objectname,objectid,collid,rating,own,prevowned,wishlist,average,baverage,rank,version_languages,version_nickname,acquiredfrom,itemtype
"Puerto Rico",3076,101,8,1,0,0,7.95,7.81,40,Polish,Polish edition,Example Shop,standalone
"Puerto Rico",3076,102,,0,1,0,7.95,7.81,40,,,,standalone
`;
  const db = emptyDb();
  mergeCollection(db, parseCollectionCsv(csv), "csv");
  const pr = db.items["3076"];
  assert.equal(pr.copies.length, 2);
  assert.deepEqual(
    [pr.rating, pr.ratings.rank, pr.copies[0].from, pr.copies[0].edition.name],
    [8, 40, "Example Shop", "Polish edition"],
  );
  assert.ok(pr.status.own && pr.status.prevowned);
});
