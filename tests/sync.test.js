import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCollectionCsv,
  parseCollectionXml,
  mergeCollection,
  emptyDb,
  search,
  findGame,
  nameIn,
  kept,
  langCodes,
} from "../extension/features/games/bgg.js";
import { convert, gameCost, costStats } from "../extension/features/games/costs.js";
import {
  publishedAt,
  siteUpdatedAt,
  changedSincePublished,
  editUrl,
  profileEditUrl,
  pageInfo,
  modelForPage,
  diffFiles,
  matchListings,
  fileEntry,
  siteIdFromUrl,
} from "../extension/features/models/published.js";

const CSV = `objectname,objectid,own,prevowned,preordered,wishlist,originalname,yearpublished,itemtype,pricepaid,pp_currency,acquisitiondate,version_languages
Zaginiona wyspa Arnak,312484,1,0,0,0,Lost Ruins of Arnak,2020,standalone,199,PLN,2021-05-02,Polish
Zaginiona wyspa Arnak: Przywódcy ekspedycji,341254,1,0,0,0,Lost Ruins of Arnak: Expedition Leaders,2022,expansion,,,,Polish
Auf den Spuren von Marco Polo: Die neuen Charaktere,1,0,1,0,0,The Voyages of Marco Polo: The New Characters,2016,expansion,,,,German
Barrage,2,0,0,1,0,Barrage,2019,standalone,60,EUR,,English
Wishlisted,3,0,0,0,1,Wishlisted,2020,standalone,,,,English
`;

test("CSV: English name from originalname, your edition's name per language, price paid", () => {
  const items = parseCollectionCsv(CSV);
  const arnak = items.find((x) => x.id === "312484");
  assert.equal(arnak.name, "Lost Ruins of Arnak");
  assert.deepEqual(arnak.names, { pl: "Zaginiona wyspa Arnak" });
  assert.deepEqual(arnak.paid, { price: 199, currency: "PLN", date: "2021-05-02" });
  assert.deepEqual(items.find((x) => x.id === "1").names, {
    de: "Auf den Spuren von Marco Polo: Die neuen Charaktere",
  });
  assert.equal(items.find((x) => x.id === "2").names, undefined);
  assert.deepEqual(
    items.filter(kept).map((x) => x.id),
    ["312484", "341254", "1", "2"],
  );
  assert.deepEqual(langCodes("Polish; English"), ["pl", "en"]);
});

test("XML with version=1: nested edition item doesn't break parsing, languages give the local name", () => {
  const xml = `<items><item objecttype="thing" objectid="312484" subtype="boardgame"><name sortindex="1">Zaginiona wyspa Arnak</name><originalname>Lost Ruins of Arnak</originalname><yearpublished>2020</yearpublished>
<version><item type="boardgameversion" id="9"><name type="primary" value="Polish edition"/><link type="language" id="2" value="Polish"/></item></version>
<status own="1" prevowned="0" preordered="0"/><numplays>3</numplays><privateinfo pricepaid="199" pp_currency="PLN" acquisitiondate="2021-05-02"/></item>
<item objecttype="thing" objectid="2" subtype="boardgame"><name>Barrage</name><status own="1"/></item></items>`;
  const [a, b] = parseCollectionXml(xml, "game");
  assert.equal(a.name, "Lost Ruins of Arnak");
  assert.deepEqual(a.names, { pl: "Zaginiona wyspa Arnak" });
  assert.equal(a.numplays, 3);
  assert.equal(a.paid.price, 199);
  assert.equal(b.id, "2");
  assert.equal(b.names, undefined);
});

test("merge keeps a price typed in the app; search and findGame work in both languages", () => {
  const db = emptyDb();
  mergeCollection(db, parseCollectionCsv(CSV).filter(kept), "csv");
  db.items["312484"].paid = { price: 250, currency: "PLN", date: "" };
  mergeCollection(db, parseCollectionCsv(CSV).filter(kept), "csv");
  assert.equal(db.items["312484"].paid.price, 250);
  assert.equal(search(Object.values(db.items), "zaginiona")[0].id, "312484");
  assert.equal(search(Object.values(db.items), "lost ruins")[0].id, "312484");
  assert.equal(findGame(db, { name: "Zaginiona wyspa Arnak" }).name, "Lost Ruins of Arnak");
  assert.equal(nameIn(db.items["312484"], "pl"), "Zaginiona wyspa Arnak");
  assert.equal(nameIn(db.items["2"], "pl"), "Barrage");
});

test("costs: conversion, a game with expansions and upgrades, tiles", () => {
  assert.equal(convert(10, "EUR", "PLN", { EUR: 4 }), 40);
  assert.equal(convert(40, "PLN", "EUR", { EUR: 4 }), 10);
  const db = emptyDb();
  db.items = {
    g: {
      id: "g",
      name: "G",
      type: "game",
      inCollection: true,
      paid: { price: 100, currency: "PLN" },
      status: { own: true },
    },
    e: {
      id: "e",
      name: "G: E",
      type: "expansion",
      inCollection: true,
      baseIds: ["g"],
      paid: { price: 10, currency: "EUR" },
      status: { own: true },
    },
    h: {
      id: "h",
      name: "H",
      type: "game",
      inCollection: true,
      paid: { price: 20, currency: "PLN" },
      status: { own: true },
    },
    n: { id: "n", name: "N", type: "game", inCollection: true, status: { own: true } },
  };
  db.extras = {
    x: { id: "x", baseId: "g", name: "Metal coins", kind: "upgrade", paid: { price: 5, currency: "USD" } },
  };
  const rates = { EUR: 4, USD: 3 };
  const c = gameCost(db, db.items.g, "PLN", rates);
  assert.equal(c.total, 100 + 40 + 15);
  assert.deepEqual(
    c.parts.map((p) => p.kind),
    ["game", "expansion", "upgrade"],
  );
  const s = costStats(db, [db.items.g, db.items.h, db.items.n], "PLN", rates);
  assert.equal(s.total, 175);
  assert.equal(s.average, 87.5); // N has no price: not in the average
  assert.equal(s.top.game.id, "g");
});

test("published dates, edit pages and page detection", () => {
  const m = {
    id: "pr",
    title: "Puerto Rico Special Edition Insert / Organizer",
    updatedLocal: "2026-11-27T10:00:00Z",
    published: {
      printables: {
        url: "https://www.printables.com/model/1898654-puerto-rico-special-edition-insert-organizer",
        date: "2026-11-20T10:00:00Z",
        updated: "2026-11-22T10:00:00Z",
      },
      makerworld: {
        url: "https://makerworld.com/en/models/3530508-puerto-rico-special-edition-insert-organizer#profileId-4036645",
        date: "2026-11-19T10:00:00Z",
      },
    },
  };
  assert.equal(publishedAt(m), "2026-11-19T10:00:00Z");
  assert.equal(siteUpdatedAt(m), "2026-11-22T10:00:00Z");
  assert.equal(changedSincePublished(m), true);
  assert.equal(
    editUrl("printables", m),
    "https://www.printables.com/model/1898654-puerto-rico-special-edition-insert-organizer/edit",
  );
  assert.equal(editUrl("makerworld", m), "https://makerworld.com/en/my/models/3530508/edit");
  assert.equal(profileEditUrl(m), "https://makerworld.com/en/my/profiles/4036645/edit");
  assert.equal(siteIdFromUrl("makerworld", m.published.makerworld.url), "3530508");
  assert.deepEqual(pageInfo("printables", "https://www.printables.com/model/create"), { kind: "new" });
  assert.deepEqual(pageInfo("printables", "https://www.printables.com/model/1898654-puerto/edit"), {
    kind: "edit",
    id: "1898654",
  });
  assert.deepEqual(pageInfo("makerworld", "https://makerworld.com/en/my/profiles/4036645/edit"), {
    kind: "edit",
    profileId: "4036645",
  });
  assert.deepEqual(pageInfo("makerworld", "https://makerworld.com/en/my/models/publish"), { kind: "new" });
  assert.equal(pageInfo("makerworld", "https://makerworld.com/en/my/models?tab=pending").kind, "other");
  assert.equal(modelForPage([m], "makerworld", { kind: "edit", profileId: "4036645" }), m);
  assert.equal(modelForPage([m], "printables", { kind: "edit", id: "1898654" }), m);
  assert.equal(modelForPage([m], "printables", { kind: "edit", id: "1" }), null);
});

test("diffFiles: content decides, not names", async () => {
  const f = async (name, text) => fileEntry(new File([text], name));
  const site = [
    await f("Holder.stl", "v1"),
    await f("Cover.stl", "same"),
    await f("Old.stl", "gone"),
    await f("Box.stl", "box"),
  ];
  const local = [
    await f("Holder.stl", "v2"),
    await f("Cover.stl", "same"),
    await f("New.stl", "new"),
    await f("Box_renamed.stl", "box"),
  ];
  const d = diffFiles(local, site);
  assert.deepEqual(d.unchanged.sort(), ["Box_renamed.stl", "Cover.stl"]);
  assert.deepEqual(d.changed, ["Holder.stl"]);
  assert.deepEqual(d.added, ["New.stl"]);
  assert.deepEqual(d.removed, ["Old.stl"]);
  assert.equal(diffFiles(local, undefined).known, false);
});

test("matchListings: by site id first, then by title; never overwrites newer recorded updates", () => {
  const a = {
    id: "a",
    title: "Puerto Rico Special Edition Insert / Organizer",
    published: { printables: null, makerworld: null },
  };
  const b = {
    id: "b",
    title: "Quacks ALL IN Edition Insert / Organizer",
    published: { makerworld: { id: "2954972", url: "u", updated: "2026-12-01T00:00:00Z" } },
  };
  const { changes, unmatched } = matchListings(
    [a, b],
    [
      {
        site: "makerworld",
        id: "3530508",
        url: "https://makerworld.com/en/models/3530508-puerto-rico",
        title: "Puerto Rico Special Edition Insert Organizer",
        firstPublish: "2026-11-19T00:00:00Z",
        datePublished: "2026-11-19T00:00:00Z",
        profileId: "4036645",
      },
      {
        site: "makerworld",
        id: "2954972",
        url: "https://makerworld.com/en/models/2954972-quacks",
        title: "Quacks",
        firstPublish: "2026-01-01T00:00:00Z",
        datePublished: "2026-02-01T00:00:00Z",
      },
      { site: "printables", id: "9", url: "x", title: "Something Else Entirely", firstPublish: "2025-01-01T00:00:00Z" },
    ],
  );
  const pa = changes.find((c) => c.model === a);
  assert.equal(pa.linked, true);
  assert.equal(pa.set.id, "3530508");
  assert.equal(pa.set.profileId, "4036645");
  const pb = changes.find((c) => c.model === b);
  assert.equal(pb.linked, false);
  assert.equal(pb.set.updated, undefined, "the panel's newer update stays");
  assert.equal(pb.set.date, "2026-01-01T00:00:00Z");
  assert.deepEqual(
    unmatched.map((u) => u.id),
    ["9"],
  );
});

test("matchPosts: the earliest post is the model's post, a later one only an update; other users' posts are ignored", async () => {
  const { matchPosts } = await import("../extension/features/models/published.js");
  const idx = {
    forumUser: "InsertMaker",
    models: [
      {
        id: "pr",
        title: "Puerto Rico",
        published: { printables: { url: "https://www.printables.com/model/1898654-puerto" } },
      },
      {
        id: "seti",
        title: "SETI",
        published: {
          makerworld: { url: "https://makerworld.com/en/models/2429640-seti#profileId-2665143" },
          forum: { id: "100", url: "x" },
        },
      },
      { id: "none", title: "Draft", published: {} },
    ],
  };
  const posts = [
    {
      id: "120",
      author: "InsertMaker",
      time: "2026-11-20T10:00:00Z",
      links: ["https://www.printables.com/model/1898654-puerto-rico-special-edition-insert-organizer"],
    },
    {
      id: "150",
      author: "InsertMaker",
      time: "2026-11-25T10:00:00Z",
      links: [
        "https://makerworld.com/en/models/2429640-seti-all-in-insert-organizer#profileId-2665143",
        "https://www.printables.com/model/1898654-x",
      ],
    },
    {
      id: "151",
      author: "Someone",
      time: "2026-11-26T10:00:00Z",
      links: ["https://www.printables.com/model/1898654-x"],
    },
  ];
  const r = matchPosts(idx, posts).map((x) => `${x.model.id}:${x.kind}:${x.post.id}`);
  assert.deepEqual(r.sort(), ["pr:post:120", "pr:update:150", "seti:update:150"]);
});

test("upgrades render like expansions, grouped under the slot line, and ask for translations", async () => {
  const { defaultTemplate, emptyModel, renderDescription, renderBBCode, untranslated } = await import(
    "../extension/features/models/template.js"
  );
  const t = defaultTemplate();
  const m = emptyModel("m", t);
  m.game = "X";
  m.upgrades = { "Metal coins": true, Playmat: false };
  m.upgradeNotes = { "Metal coins": "in the coin tray" };
  const html = renderDescription(m, t, { files: [], upgrades: ["Metal coins", "Playmat"] }, { site: "printables" });
  assert.match(html, /<strong>Upgrades<\/strong><\/p><ul><li><p><strong>Metal coins<\/strong> – in the coin tray/);
  assert.doesNotMatch(html, /Playmat<\/strong> –/);
  assert.match(
    renderBBCode(m, t, { files: [] }, { lang: "pl" }),
    /\[\*\]\[b\]Ulepszenia\[\/b\]\n\[list\]\n\[\*\]\[b\]Metal coins\[\/b\] – in the coin tray/,
  );
  const keys = untranslated(m, t, { files: [] }, { lang: "pl", site: "forum" }).map((x) => x.key);
  assert.ok(keys.includes("upg:Metal coins"));
  assert.ok(!keys.includes("slot:supports:up"), "the default template has the Polish line");
});

test("siteDiff: dates decide, size only proves a change; names and folders give added / removed / moved", async () => {
  const { siteDiff } = await import("../extension/features/models/published.js");
  const up = "2026-11-01T17:02:47Z";
  const site = [
    { name: "Holder.stl", size: 1000, time: up, folder: "" },
    { name: "Cover.stl", size: 2000, time: up, folder: "" },
    { name: "Hole.stl", size: 3000, time: up, folder: "" },
    { name: "Old.stl", size: 10, time: up, folder: "" },
  ];
  const local = [
    { name: "Holder.stl", size: 1100, time: "2026-11-20T10:00:00Z", folder: "" }, // edited
    { name: "Cover.stl", size: 2000, time: "2026-10-25T10:00:00Z", folder: "" }, // untouched
    { name: "Hole.stl", size: 3000, time: "2026-11-21T10:00:00Z", folder: "" }, // hole moved: same size, newer
    { name: "New.stl", size: 5, time: "2026-11-21T10:00:00Z", folder: "" },
  ];
  const d = siteDiff(local, site);
  assert.deepEqual(d.unchanged, ["Cover.stl"]);
  assert.deepEqual(d.changed.sort(), ["Holder.stl", "Hole.stl"]);
  assert.deepEqual(d.sameSize, ["Hole.stl"]);
  assert.deepEqual(d.added, ["New.stl"]);
  assert.deepEqual(d.removed, ["Old.stl"]);
  // an older file with a different size changed too (e.g. its date was kept when copying)
  assert.deepEqual(
    siteDiff([{ name: "Cover.stl", size: 1, time: "2026-10-01T00:00:00Z", folder: "" }], site.slice(1, 2)).changed,
    ["Cover.stl"],
  );
});

test("siteDiff: major update – the old files move into the version folder, the new ones are added", async () => {
  const { siteDiff } = await import("../extension/features/models/published.js");
  const site = [{ name: "Setup.stl", size: 100, time: "2026-11-01T00:00:00Z", folder: "" }];
  const local = [
    { name: "Setup.stl", size: 120, time: "2026-12-10T00:00:00Z", folder: "" }, // version 2
    { name: "Setup.stl", size: 100, time: "2026-10-20T00:00:00Z", folder: "Version 1" }, // the published one, kept in a folder
  ];
  const d = siteDiff(local, site);
  assert.deepEqual(d.moved, [{ name: "Setup.stl", from: "", to: "Version 1" }]);
  assert.deepEqual(d.added, ["Setup.stl"]);
  assert.deepEqual(d.changed, []);
  assert.deepEqual(d.removed, []);
});

test("siteDiff: photos by name (Printables lower-cases them), MakerWorld's 3MF by date", async () => {
  const { siteDiff } = await import("../extension/features/models/published.js");
  const p = siteDiff(
    [{ name: "IMG20261101164413.jpg" }, { name: "IMG_new.jpg" }],
    [{ name: "img20261101164413.jpg" }, { name: "gone.jpg" }],
    { photos: true },
  );
  assert.deepEqual([p.unchanged, p.added, p.removed], [["IMG20261101164413.jpg"], ["IMG_new.jpg"], ["gone.jpg"]]);
  const prof = [{ name: "0.24mm layer", time: "2026-11-06T08:51:00Z" }];
  assert.deepEqual(
    siteDiff([{ name: "Puerto Rico.3mf", time: "2026-11-01T00:00:00Z" }], prof, { dateOnly: true }).unchanged,
    ["Puerto Rico.3mf"],
  );
  assert.deepEqual(
    siteDiff([{ name: "Puerto Rico.3mf", time: "2026-11-20T00:00:00Z" }], prof, { dateOnly: true }).changed,
    ["Puerto Rico.3mf"],
  );
  assert.equal(siteDiff([{ name: "a.stl" }], undefined).known, false);
});

test("site file lists parse like the real API answers (checked 2026-11-26)", async () => {
  const { parsePrintablesFiles, parseMakerworldFiles } = await import("../extension/features/sync/sources.js");
  const pr = parsePrintablesFiles({
    stls: [
      { name: "Resources_Holder.stl", fileSize: 32684, created: "2026-11-01T17:02:47.619818+00:00", folder: "" },
      { name: "Puerto Rico.3mf", fileSize: 929801, created: "2026-11-01T17:02:48+00:00", folder: "" },
    ],
    images: [{ filePath: "media/prints/x/images/1_a/img20261101164413.jpg" }],
  });
  assert.deepEqual(pr.stl, [
    { name: "Resources_Holder.stl", size: 32684, time: "2026-11-01T17:02:47.619818+00:00", folder: "" },
  ]);
  assert.equal(pr.threeMf[0].name, "Puerto Rico.3mf");
  assert.deepEqual(pr.photos, [{ name: "img20261101164413.jpg" }]);
  const mw = parseMakerworldFiles({
    defaultInstanceId: 4036645,
    instances: [{ id: 4036645, title: "0.24mm layer, 2 walls, 12% infill", updateTime: "2026-11-06T08:51:00Z" }],
    designExtension: {
      model_files: [
        {
          modelName: "Resources_Holder.stl",
          modelSize: 32684,
          modelUpdateTime: "2026-11-01T17:07:01.609Z",
          isDir: false,
          dirName: "",
        },
        {
          isDir: true,
          dirName: "Version 1",
          children: [{ modelName: "Setup.stl", modelSize: 9, modelUpdateTime: "2026-01-01T00:00:00Z" }],
        },
      ],
      real_pictures: [{ name: "IMG20261101164413.jpg" }],
    },
  });
  assert.equal(mw.profileId, "4036645");
  assert.deepEqual(
    mw.stl.map((f) => `${f.folder}|${f.name}|${f.size}`),
    ["|Resources_Holder.stl|32684", "Version 1|Setup.stl|9"],
  );
  assert.equal(mw.threeMf[0].time, "2026-11-06T08:51:00Z");
  assert.deepEqual(mw.photos, [{ name: "IMG20261101164413.jpg" }]);
});

test("CSV linking: an expansion goes under the one base game of its series (Endless Winter)", async () => {
  const { emptyDb, mergeCollection, linkByName, expansionsOf, shortExpansionName } = await import(
    "../extension/features/games/bgg.js"
  );
  const db = emptyDb();
  mergeCollection(
    db,
    [
      { id: "1", name: "Endless Winter: Paleoamericans", type: "game", status: { prevowned: true } },
      { id: "2", name: "Endless Winter: Rivers & Rafts", type: "expansion", status: { prevowned: true } },
      { id: "3", name: "Gloomhaven", type: "game", status: { own: true } },
      { id: "4", name: "Gloomhaven: Jaws of the Lion", type: "game", status: { own: true } },
      { id: "5", name: "Gloomhaven: Forgotten Circles", type: "expansion", status: { own: true } },
    ],
    "csv",
  );
  linkByName(db);
  assert.deepEqual(db.items["2"].baseIds, ["1"]);
  assert.deepEqual(
    expansionsOf(db, "1").map((e) => e.id),
    ["2"],
  );
  assert.equal(
    shortExpansionName("Endless Winter: Rivers & Rafts", "Endless Winter: Paleoamericans"),
    "Rivers & Rafts",
  );
  // an exact prefix wins over the series: Forgotten Circles goes under Gloomhaven, not Jaws of the Lion
  assert.deepEqual(db.items["5"].baseIds, ["3"]);
});

test("linking: punctuation doesn't matter, two possible games means no guess, your own link wins", async () => {
  const { emptyDb, mergeCollection, linkByName, expansionsOf } = await import("../extension/features/games/bgg.js");
  const db = emptyDb();
  mergeCollection(
    db,
    [
      { id: "h", name: "The Hunters: A.D. 1492", type: "game", status: { own: true } },
      { id: "h1", name: "The Hunters A. D. 1492: Wasserburg Dockers", type: "expansion", status: { own: true } },
      { id: "t", name: "Tabletop, Inc.", type: "game", status: { own: true } },
      { id: "t1", name: "Tabletop Inc: Golden Pear Expansion", type: "expansion", status: { own: true } },
      { id: "w1", name: "This War of Mine: The Board Game", type: "game", status: { own: true } },
      { id: "w2", name: "This War of Mine: The Board Game (Remake)", type: "game", status: { own: true } },
      { id: "w3", name: "This War of Mine: Days of the Siege", type: "expansion", status: { own: true } },
      { id: "tmb", name: "Too Many Bones", type: "game", status: { own: true } },
      { id: "c1", name: "Chip Theory Games: Promo Pack 2021", type: "expansion", status: { own: true } },
    ],
    "csv",
  );
  linkByName(db);
  assert.deepEqual(db.items.h1.baseIds, ["h"]);
  assert.deepEqual(db.items.t1.baseIds, ["t"]);
  assert.equal((db.items.w3.baseIds || []).length, 0, "two This War of Mine games: no guess");
  assert.equal((db.items.c1.baseIds || []).length, 0);
  db.items.c1.myBaseId = "tmb"; // linked by hand on the Games page
  assert.deepEqual(
    expansionsOf(db, "tmb").map((e) => e.id),
    ["c1"],
  );
  db.items.h1.myBaseId = "tmb";
  assert.deepEqual(
    expansionsOf(db, "h").map((e) => e.id),
    [],
    "a manual link moves it",
  );
});
