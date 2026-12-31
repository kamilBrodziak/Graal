import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeClock } from "./helpers/fake-clock.js";
import {
  parseCollectionXml,
  parseThingXml,
  parseCollectionCsv,
  parseCsv,
  emptyDb,
  mergeCollection,
  mergeDetails,
  linkByName,
  needsDetails,
  yearText,
  search,
  expansionsOf,
  findGame,
  shortExpansionName,
  mainStatus,
  xmlError,
  fetchCollection,
} from "../extension/features/games/bgg.js";
import { autoTitle, matchFolder } from "../extension/core/text.js";

// shapes as documented for xmlapi2 /collection and /thing
const COLLECTION_GAMES = `<?xml version="1.0" encoding="utf-8" standalone="yes"?>
<items totalitems="2" termsofuse="https://boardgamegeek.com/xmlapi/termsofuse" pubdate="Thu, 26 Nov 2026">
  <item objecttype="thing" objectid="3076" subtype="boardgame" collid="1">
    <name sortindex="1">Puerto Rico</name>
    <yearpublished>2002</yearpublished>
    <image>https://cf.geekdo-images.com/pr.jpg</image>
    <thumbnail>https://cf.geekdo-images.com/pr_t.jpg</thumbnail>
    <status own="1" prevowned="0" fortrade="0" want="0" wanttoplay="0" wanttobuy="0" wishlist="0" preordered="0" lastmodified="2024-01-01 10:00:00" />
    <numplays>12</numplays>
  </item>
  <item objecttype="thing" objectid="12" subtype="boardgame" collid="2">
    <name sortindex="1">Ra &amp; Friends</name>
    <yearpublished>1999</yearpublished>
    <status own="0" prevowned="1" fortrade="0" want="0" wanttoplay="0" wanttobuy="0" wishlist="0" preordered="0" lastmodified="2024-01-01 10:00:00" />
    <numplays>0</numplays>
  </item>
</items>`;

const COLLECTION_EXPANSIONS = `<items totalitems="1">
  <item objecttype="thing" objectid="4000" subtype="boardgameexpansion" collid="3">
    <name sortindex="1">Puerto Rico: Expansion I – New Buildings</name>
    <yearpublished>2009</yearpublished>
    <status own="1" prevowned="0" fortrade="0" want="0" wanttoplay="0" wanttobuy="0" wishlist="0" preordered="0" lastmodified="2024-01-01 10:00:00" />
  </item>
</items>`;

const THING = `<items termsofuse="https://boardgamegeek.com/xmlapi/termsofuse">
  <item type="boardgame" id="3076">
    <thumbnail>https://cf.geekdo-images.com/pr_t.jpg</thumbnail>
    <image>https://cf.geekdo-images.com/pr.jpg</image>
    <name type="primary" sortindex="1" value="Puerto Rico" />
    <name type="alternate" sortindex="1" value="Puerto Rico Deluxe" />
    <yearpublished value="2002" />
    <minplayers value="3" />
    <maxplayers value="5" />
    <playingtime value="150" />
    <minplaytime value="90" />
    <maxplaytime value="150" />
    <minage value="12" />
    <link type="boardgamecategory" id="1" value="Economic" />
    <link type="boardgameexpansion" id="4000" value="Puerto Rico: Expansion I – New Buildings" />
    <link type="boardgameexpansion" id="4001" value="Puerto Rico: Expansion II – The Nobles" />
    <link type="boardgamedesigner" id="117" value="Andreas Seyfarth" />
    <link type="boardgamepublisher" id="2" value="alea" />
    <link type="boardgamepublisher" id="3" value="Rio Grande Games" />
  </item>
  <item type="boardgameexpansion" id="4000">
    <name type="primary" sortindex="1" value="Puerto Rico: Expansion I – New Buildings" />
    <yearpublished value="2009" />
    <link type="boardgameexpansion" id="3076" value="Puerto Rico" inbound="true" />
    <link type="boardgamedesigner" id="3" value="(Uncredited)" />
  </item>
</items>`;

const CSV = `objectname,objectid,rating,numplays,own,fortrade,want,wanttobuy,wanttoplay,prevowned,preordered,wishlist,yearpublished,itemtype,comment
"Puerto Rico",3076,8,12,1,0,0,0,0,0,0,0,2002,standalone,
"Puerto Rico: Expansion I – New Buildings",4000,,0,1,0,0,0,0,0,0,0,2009,expansion,"has ""quotes"", and commas"
"Ra & Friends",12,,0,0,0,0,0,0,1,0,0,1999,standalone,
"Brass: Birmingham",224517,,0,0,0,0,0,0,0,0,1,2018,standalone,
`;

test("collection XML parses names, entities, status and type", () => {
  const g = parseCollectionXml(COLLECTION_GAMES, "game");
  assert.equal(g.length, 2);
  assert.deepEqual(
    [g[0].id, g[0].name, g[0].year, g[0].numplays, g[0].status.own, g[0].type],
    ["3076", "Puerto Rico", 2002, 12, true, "game"],
  );
  assert.equal(g[1].name, "Ra & Friends");
  assert.equal(g[1].status.prevowned, true);
  assert.equal(parseCollectionXml(COLLECTION_EXPANSIONS)[0].type, "expansion");
});

test("thing XML gives designers, publishers and expansion links both ways", () => {
  const [pr, ex] = parseThingXml(THING);
  assert.equal(pr.name, "Puerto Rico");
  assert.deepEqual(pr.designers, ["Andreas Seyfarth"]);
  assert.deepEqual(pr.publishers, ["alea", "Rio Grande Games"]);
  // the facts a sale portal asks for
  assert.deepEqual(
    [pr.minPlayers, pr.maxPlayers, pr.minPlayTime, pr.maxPlayTime, pr.minAge, pr.categories],
    [3, 5, 90, 150, 12, ["Economic"]],
  );
  assert.equal(ex.minAge, null);
  assert.deepEqual(
    pr.expansionLinks.map((l) => l.id),
    ["4000", "4001"],
  );
  assert.equal(ex.type, "expansion");
  assert.deepEqual(ex.baseLinks, [{ id: "3076", name: "Puerto Rico" }]);
  assert.deepEqual(ex.designers, []);
});

test("BGG error and queue messages are recognised", () => {
  assert.equal(
    xmlError(`<errors><error><message>Invalid username specified</message></error></errors>`),
    "Invalid username specified",
  );
  assert.match(
    xmlError(
      `<message>Your request for this collection has been accepted and will be processed.  Please try again later for access.</message>`,
    ),
    /try again later/,
  );
  assert.equal(xmlError(COLLECTION_GAMES), "");
});

test("CSV handles quotes, commas and the type column", () => {
  assert.deepEqual(parseCsv('a,"b ""x"", y"\r\n1,2\n'), [
    ["a", 'b "x", y'],
    ["1", "2"],
  ]);
  const items = parseCollectionCsv(CSV);
  assert.equal(items.length, 4);
  assert.deepEqual(
    items.map((i) => i.type),
    ["game", "expansion", "game", "game"],
  );
  assert.equal(items[3].status.wishlist, true);
  assert.throws(() => parseCollectionCsv("name,id\nx,1\n"), /BGG collection export/);
});

test("importing or fetching again updates in place instead of duplicating", () => {
  const db = emptyDb();
  let r = mergeCollection(db, parseCollectionCsv(CSV), "csv");
  assert.deepEqual(r, { added: 4, updated: 0, removed: 0 });
  r = mergeCollection(db, parseCollectionCsv(CSV), "csv");
  assert.deepEqual(r, { added: 0, updated: 4, removed: 0 });
  // the API sees the same games: still 4 entries, both sources remembered, images added
  r = mergeCollection(
    db,
    [...parseCollectionXml(COLLECTION_GAMES, "game"), ...parseCollectionXml(COLLECTION_EXPANSIONS, "expansion")],
    "api",
  );
  assert.equal(Object.keys(db.items).length, 4);
  assert.deepEqual(db.items["3076"].sources, ["csv", "api"]);
  assert.equal(db.items["3076"].image, "https://cf.geekdo-images.com/pr.jpg");
  // Brass wasn't in the API listing: kept, but no longer in the collection
  assert.equal(r.removed, 1);
  assert.equal(db.items["224517"].inCollection, false);
  assert.equal(mainStatus(db.items["224517"]).label, "Not in collection");
});

test("details link expansions; CSV-only entries are linked by name", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionCsv(CSV), "csv");
  linkByName(db);
  assert.deepEqual(db.items["4000"].baseIds, ["3076"]);
  assert.deepEqual(needsDetails(db).sort(), ["12", "224517", "3076", "4000"]);
  mergeDetails(db, parseThingXml(THING));
  assert.deepEqual(needsDetails(db).sort(), ["12", "224517"]);
  const ex = expansionsOf(db, "3076");
  assert.deepEqual(
    ex.map((e) => [e.id, e.inCollection]),
    [
      ["4000", true],
      ["4001", false],
    ],
  );
});

test("a CSV export's own facts about a game are kept until its details are read", () => {
  const facts = (over = {}) => {
    const row = {
      objectid: "3076",
      objectname: "Puerto Rico",
      collid: "1",
      own: "1",
      minplayers: "3",
      maxplayers: "5",
      playingtime: "150",
      minplaytime: "90",
      maxplaytime: "150",
      bggrecplayers: '"3,4,5"',
      bggbestplayers: "4",
      bggrecagerange: "12+",
      bgglanguagedependence: "Some necessary text - easily memorized or small crib sheet",
      version_publishers: "Test Publisher; Other",
      ...over,
    };
    return parseCollectionCsv(`${Object.keys(row).join(",")}\n${Object.values(row).join(",")}\n`);
  };
  const db = emptyDb();
  mergeCollection(db, facts(), "csv");
  const it = db.items["3076"];
  assert.deepEqual([it.minPlayers, it.maxPlayers, it.minPlayTime, it.maxPlayTime], [3, 5, 90, 150]);
  assert.deepEqual(it.polls, { best: ["4"], recommended: ["3", "4", "5"], age: 12, language: 2 });
  assert.deepEqual(it.publishers, ["Test Publisher", "Other"]);
  // BGG's 0 and empty mean it doesn't know: what's there stays, and nothing made up is added
  mergeCollection(
    db,
    facts({ minplayers: "0", bggrecplayers: "", bggbestplayers: "", bggrecagerange: "", bgglanguagedependence: "" }),
    "csv",
  );
  assert.equal(it.minPlayers, 3);
  assert.deepEqual(it.polls.best, ["4"]);
  // the API's details know more: a later import doesn't change them
  mergeDetails(db, parseThingXml(THING));
  const read = structuredClone(it);
  mergeCollection(db, facts({ maxplayers: "9" }), "csv");
  assert.equal(it.maxPlayers, read.maxPlayers);
  assert.deepEqual(it.publishers, read.publishers);
});

test("years: the collection's (your edition's) stays, details add the first release's – also after a re-sync", () => {
  const db = emptyDb();
  const games = parseCollectionXml(COLLECTION_GAMES.replace("<yearpublished>2002", "<yearpublished>2020"));
  mergeCollection(db, games, "api");
  mergeDetails(db, parseThingXml(THING));
  assert.equal(db.items["3076"].year, 2020);
  assert.equal(db.items["3076"].yearFirst, 2002);
  assert.equal(yearText(db.items["3076"]), "2020, original 2002");
  mergeCollection(db, games, "api"); // the next Sync, details not read again
  assert.equal(yearText(db.items["3076"]), "2020, original 2002");
  // only known from details (not in the collection): its year is the first release's
  assert.equal(db.items["4000"].year, 2009);
  assert.equal(yearText(db.items["4000"]), "2009");
  // details read before a field was kept (an older detailsVersion) are read again once
  assert.ok(!needsDetails(db).includes("3076"));
  delete db.items["3076"].detailsVersion;
  assert.ok(needsDetails(db).includes("3076"));
  assert.equal(yearText({ year: 2016, yearFirst: 2016 }), "2016");
  assert.equal(yearText({}), "");
});

test("a variant typed in the app survives a CSV price import", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionCsv(CSV), "csv");
  const id = Object.keys(db.items)[0];
  db.items[id].paid = { variant: "Gamefound Edition" };
  const rows = parseCollectionCsv(CSV).map((x) =>
    x.id === id ? { ...x, paid: { price: 100, currency: "PLN", date: "" } } : x,
  );
  mergeCollection(db, rows, "csv");
  assert.equal(db.items[id].paid.price, 100);
  assert.equal(db.items[id].paid.variant, "Gamefound Edition");
});

test("unknown types: an entry whose name starts with another game's name is an expansion", () => {
  const db = emptyDb();
  const csv = "objectname,objectid,own\nCatan,13,1\nCatan: Seafarers,325,1\nBlack Rose Wars: Rebirth,1,1\n";
  mergeCollection(db, parseCollectionCsv(csv), "csv");
  linkByName(db);
  assert.equal(db.items["325"].type, "expansion");
  assert.deepEqual(db.items["325"].baseIds, ["13"]);
  assert.equal(db.items["1"].type, "game");
});

test("search matches any word, ranks prefixes and owned games first, and can show owned only", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionCsv(CSV), "csv");
  const games = Object.values(db.items).filter((i) => i.type === "game");
  assert.deepEqual(
    search(games, "rico").map((i) => i.name),
    ["Puerto Rico"],
  );
  assert.deepEqual(
    search(games, "puer").map((i) => i.name),
    ["Puerto Rico"],
  );
  assert.deepEqual(
    search(games, "ra").map((i) => i.name),
    ["Ra & Friends", "Brass: Birmingham"],
  );
  assert.deepEqual(
    search(games, "", { ownedOnly: true }).map((i) => i.name),
    ["Puerto Rico"],
  );
  assert.equal(findGame(db, { name: "puerto  RICO" }).id, "3076");
});

test("expansion names lose the game prefix", () => {
  assert.equal(
    shortExpansionName("Puerto Rico: Expansion I – New Buildings", "Puerto Rico"),
    "Expansion I – New Buildings",
  );
  assert.equal(shortExpansionName("Dice Settlers – Western Sea", "Dice Settlers"), "Western Sea");
  assert.equal(shortExpansionName("Seafarers", "Catan"), "Seafarers");
});

test("generated titles follow the pattern", () => {
  assert.equal(autoTitle("Puerto Rico"), "Puerto Rico Insert / Organizer");
  assert.equal(autoTitle("Dice Settlers", { count: 1 }), "Dice Settlers + 1 exp. Insert / Organizer");
  assert.equal(autoTitle("Hegemony", { count: 2 }), "Hegemony + 2 exp. Insert / Organizer");
  // ALL IN wins, with or without expansions
  assert.equal(autoTitle("Barrage", { count: 3, allIn: true }), "Barrage ALL IN Insert / Organizer");
  assert.equal(
    autoTitle("Nucleum", { allIn: true }, "{{game}}{{expansions}} Board Game Insert"),
    "Nucleum ALL IN Board Game Insert",
  );
});

test("API client retries queued collection requests and sends the token", async (t) => {
  const waits = fakeClock(t);
  const calls = [];
  let n = 0;
  const fake = async (url, opts) => {
    calls.push([url, opts.headers.Authorization]);
    n++;
    if (n === 1) return { status: 202, ok: true, text: async () => "" };
    const body = url.includes("excludesubtype") ? COLLECTION_GAMES : COLLECTION_EXPANSIONS;
    return { status: 200, ok: true, text: async () => body };
  };
  const items = await fetchCollection("someone", "tok", () => {}, fake);
  assert.equal(items.length, 3);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(([, auth]) => auth === "Bearer tok"));
  assert.ok(waits.includes(3000)); // waited before retrying
  await assert.rejects(
    fetchCollection(
      "x",
      "bad",
      () => {},
      async () => ({ status: 401, ok: false }),
    ),
    /rejected the API token/,
  );
});

test("too busy (429, 500, 503) is tried again; requests are at least 5 seconds apart", async (t) => {
  fakeClock(t);
  const at = [];
  const answers = [500, 429, 503, 200, 200];
  const fake = async () => {
    at.push(Date.now());
    return { status: answers[at.length - 1], ok: answers[at.length - 1] === 200, text: async () => "<items></items>" };
  };
  await fetchCollection("someone", "tok", () => {}, fake);
  assert.equal(at.length, 5);
  assert.ok(at.slice(1).every((x, i) => x - at[i] >= 5000));
  // an error that isn't about being busy still stops it
  const gone = async () => ({ status: 404, ok: false });
  await assert.rejects(
    fetchCollection("x", "tok", () => {}, gone),
    /404/,
  );
  // never better: it gives up
  const down = async () => ({ status: 500, ok: false });
  await assert.rejects(
    fetchCollection("x", "tok", () => {}, down),
    /didn't answer in time/,
  );
});

test("a game finds its model folder, but never guesses between equally close ones", () => {
  const folders = [
    "Lost Ruins Of Arnak",
    "Lost Ruins Of Arnak Adventure Chest",
    "Puerto Rico",
    "Puerto Rico Special Edition",
    "Abyss",
    "_MyGrail_",
  ];
  assert.equal(matchFolder(["Lost Ruins of Arnak"], folders), "Lost Ruins Of Arnak");
  assert.equal(matchFolder(["Lost Ruins of Arnak: Adventure Chest"], folders), "Lost Ruins Of Arnak Adventure Chest");
  assert.equal(matchFolder(["Puerto Rico"], folders), "Puerto Rico");
  assert.equal(matchFolder(["Puerto Rico Special Edition"], folders), "Puerto Rico Special Edition");
  assert.equal(matchFolder(["Abyss Board Game"], folders), "Abyss");
  assert.equal(matchFolder(["arnak"], folders), null); // 1 word of 3: too loose
  assert.equal(matchFolder(["Nemesis"], folders), null);
  assert.equal(matchFolder(["Puerto Rico"], ["Puerto Rico Big Box", "Puerto Rico Deluxe"]), null); // tie
});

test("a game's blurb: the description's first paragraph, cut at a sentence that fits", async () => {
  const { blurbOf, parseThingXml } = await import("../extension/features/games/bgg.js");
  // BGG encodes the description twice: childText decodes once, blurbOf again
  assert.equal(blurbOf("Build a colony.&#10;&#10;Second paragraph."), "Build a colony.");
  const long = `${"Short one. ".repeat(10)}And a sentence that goes on ${"and on ".repeat(40)}`;
  assert.ok(blurbOf(long, 120).endsWith("Short one."), blurbOf(long, 120));
  assert.ok(blurbOf("word ".repeat(100), 50).endsWith("…"));
  const xml = `<items><item type="boardgame" id="7"><name type="primary" value="G"/><description>A game about trains.&amp;#10;&amp;#10;More.</description></item></items>`;
  assert.equal(parseThingXml(xml)[0].blurb, "A game about trains.");
});
