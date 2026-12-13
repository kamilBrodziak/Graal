// Other people's inserts (extension/features/inserts): links, the sites' and shops' readings, descriptions, the game
// guessed from the title, what an insert costs.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sourceOf,
  siteIdOf,
  newInsert,
  applyFetched,
  pickProfile,
  insertsList,
  insertCost,
  counts,
  htmlToMd,
  mdToHtml,
  guessGame,
  guessExpansions,
  folderFor,
  fileNameOf,
} from "../extension/features/inserts/insert.js";
import { fromPrintables, fromMakerworld } from "../extension/features/inserts/sources.js";
import {
  fromReading,
  fromShopify,
  parseAmount,
  currencyOf,
  productOf,
  shopifyJsonUrl,
} from "../extension/features/inserts/shop.js";

test("a link's site and model number", () => {
  assert.equal(sourceOf("https://www.printables.com/model/123456-some-insert"), "printables");
  assert.equal(siteIdOf("https://www.printables.com/model/123456-some-insert/files"), "123456");
  assert.equal(sourceOf("https://makerworld.com/en/models/98765-box#profileId-1"), "makerworld");
  assert.equal(siteIdOf("https://makerworld.com/en/models/98765-box#profileId-1"), "98765");
  assert.equal(sourceOf("https://shop.example.pl/p/insert/5"), "shop");
  assert.equal(sourceOf("not a link"), "");
  assert.equal(sourceOf("ftp://x.example/a"), "");
});

const PRINT = {
  id: "123456",
  slug: "sample-insert",
  name: "Sample Game Insert",
  summary: "Holds everything",
  description: "<h3>Parts</h3><ul><li>Card box <strong>x2</strong></li><li>Token tray</li></ul><p>Print in PLA.</p>",
  tags: [{ name: "boardgame" }, { name: "insert" }],
  images: [{ filePath: "media/prints/123456/images/1/a.jpg" }],
  user: { id: "1", publicUsername: "maker123", handle: "maker123_1" },
  license: { name: "Creative Commons", abbreviation: "CC-BY-NC" },
  stls: [{ id: "10", name: "box.stl", fileSize: 1000 }],
  gcodes: [{ id: "20", name: "all_0.4n_PLA.gcode", fileSize: 5000, weight: 168.4, printDuration: "9.5" }],
  slas: [],
  otherFiles: [{ id: "30", name: "all.3mf", fileSize: 3000 }],
  downloadCount: 11,
  likesCount: 2,
  makesCount: 0,
  firstPublish: "2026-01-02T00:00:00Z",
  datePublished: "2026-02-03T00:00:00Z",
};

test("Printables: text, photos, files and a G-code's grams and time", () => {
  const d = fromPrintables(PRINT);
  assert.equal(d.title, "Sample Game Insert");
  assert.equal(d.url, "https://www.printables.com/model/123456-sample-insert");
  assert.equal(d.author, "maker123");
  assert.equal(d.license, "CC-BY-NC");
  assert.deepEqual(d.images, ["https://media.printables.com/media/prints/123456/images/1/a.jpg"]);
  assert.deepEqual(
    d.files.map((f) => `${f.kind}:${f.name}`),
    ["stl:box.stl", "gcode:all_0.4n_PLA.gcode", "other:all.3mf"],
  );
  assert.deepEqual(d.profiles, [{ id: "20", title: "all_0.4n_PLA.gcode", grams: 168, minutes: 570, material: "" }]);
  assert.equal(d.description, "**Parts**\n\n- Card box **x2**\n- Token tray\n\nPrint in PLA.");
  assert.deepEqual(d.stats, { downloads: 11, likes: 2, makes: 0 });
});

test("MakerWorld: the default print profile first, its filament and time", () => {
  const d = fromMakerworld({
    id: 98765,
    slug: "box",
    title: "Sample Box",
    summary: "<p>A box.</p>",
    tags: ["box"],
    license: "BY-NC",
    designCreator: { name: "Maker", handle: "maker123" },
    designExtension: {
      design_pictures: [{ url: "https://img.example/1.jpg" }, { url: "https://img.example/2.jpg" }],
      model_files: [{ modelName: "box.3mf", modelSize: 100, modelType: "3mf" }],
    },
    defaultInstanceId: 2,
    instances: [
      { id: 1, title: "Other", weight: 50, prediction: 600, instanceFilaments: [{ type: "PETG" }] },
      { id: 2, title: "0.2mm", weight: 120.6, prediction: 7200, instanceFilaments: [{ type: "PLA" }, { type: "PLA" }] },
    ],
    createTime: "2026-01-01T00:00:00Z",
    likeCount: 3,
  });
  assert.equal(d.url, "https://makerworld.com/en/models/98765-box");
  assert.deepEqual(
    d.profiles.map((p) => [p.id, p.grams, p.minutes, p.material]),
    [
      ["2", 121, 120, "PLA"],
      ["1", 50, 10, "PETG"],
    ],
  );
  assert.equal(d.images.length, 2);
  assert.equal(d.description, "A box.");
  assert.deepEqual(d.files, [{ id: "0", name: "box.3mf", size: 100, kind: "3mf" }]);
});

test("a new insert takes the first profile's grams; a fetch again keeps yours", () => {
  const ins = newInsert(fromPrintables(PRINT), {
    id: "i1",
    now: "2026-12-01T00:00:00Z",
    game: { id: 7, name: "Sample" },
  });
  assert.equal(ins.game, "7");
  assert.equal(ins.grams, 168);
  assert.equal(ins.status, "idea");
  ins.status = "have";
  ins.notes = "mine";
  ins.grams = 200;
  ins.gramsOwn = true;
  applyFetched(ins, { ...fromPrintables(PRINT), title: "Renamed" }, "2026-12-02T00:00:00Z");
  assert.equal(ins.title, "Renamed");
  assert.equal(ins.status, "have");
  assert.equal(ins.notes, "mine");
  assert.equal(ins.grams, 200);
  ins.gramsOwn = false;
  pickProfile(ins, "20");
  assert.equal(ins.grams, 168);
});

test("the list: newest first, searched, trashed ones left out", () => {
  const all = {
    a: { id: "a", title: "Alpha box", addedAt: "2026-01-01", status: "idea" },
    b: { id: "b", title: "Beta tray", gameName: "Sample Game", addedAt: "2026-02-01", status: "have" },
    c: { id: "c", title: "Gone", addedAt: "2026-03-01", trashed: true },
  };
  assert.deepEqual(
    insertsList(all).map((i) => i.id),
    ["b", "a"],
  );
  assert.deepEqual(
    insertsList(all, "sample").map((i) => i.id),
    ["b"],
  );
  assert.deepEqual(
    insertsList(all, "", "idea").map((i) => i.id),
    ["a"],
  );
});

test("what an insert costs: filament for a model, paid or the shop's price for a product", () => {
  const mat = { filamentPerKg: 80, currency: "PLN" };
  assert.deepEqual(insertCost({ source: "printables", grams: 250 }, mat), {
    amount: 20,
    currency: "PLN",
    date: "",
    kind: "filament",
  });
  assert.equal(insertCost({ source: "printables", grams: 0 }, mat), null);
  assert.equal(insertCost({ source: "shop", price: { amount: 75, currency: "PLN" } }, mat).kind, "price");
  assert.deepEqual(
    insertCost(
      { source: "shop", price: { amount: 75 }, paid: { amount: 60, currency: "EUR", date: "2026-05-01" } },
      mat,
    ),
    { amount: 60, currency: "EUR", date: "2026-05-01", kind: "paid" },
  );
  assert.equal(counts({ status: "have" }), true);
  assert.equal(counts({ status: "ordered" }), true);
  assert.equal(counts({ status: "planned" }), false);
});

test("descriptions: HTML to markdown and back, nested lists", () => {
  const md = htmlToMd(
    "<p>Hello <b>world</b>&nbsp;<a href='x'>rel</a> <a href=\"https://a.example\">link</a></p><ul><li>One<ul><li>Sub</li></ul></li><li>Two</li></ul>",
  );
  assert.equal(md, "Hello **world** rel [link](https://a.example)\n\n- One\n  - Sub\n- Two");
  assert.equal(
    mdToHtml(md),
    '<p>Hello <strong>world</strong> rel <a href="https://a.example" target="_blank" rel="noopener noreferrer nofollow">link</a></p><ul><li>One<ul><li>Sub</li></ul></li><li>Two</li></ul>',
  );
  assert.equal(mdToHtml("<script>"), "<p>&lt;script&gt;</p>");
});

test("the game and expansions a title names", () => {
  const games = [
    { id: "1", name: "Nova" },
    { id: "2", name: "Ark Nova" },
    { id: "3", name: "Woodland", own: true },
  ];
  const names = (g) => [g.name, g.local];
  assert.equal(guessGame(games, "Sample Insert do gry Ark Nova (edycja polska)", names).id, "2");
  assert.equal(guessGame(games, "Organizer for something else", names), null);
  const exps = [
    { id: "11", name: "Woodland: Steel and Spirits", local: "Stal i Duchy" },
    { id: "12", name: "Woodland: Other Pack" },
  ];
  assert.deepEqual(guessExpansions(exps, "Insert pasujący do gry Woodland z dodatkiem Stal i Duchy", names), ["11"]);
});

test("a shop page: JSON-LD Product, then the platform's own JSON and places", () => {
  const d = fromReading({
    url: "https://shop.example.pl/p/insert",
    host: "shop.example.pl",
    platform: "",
    metas: { "og:image": ["https://shop.example.pl/og.jpg"] },
    jsonld: [
      '{"@type":"BreadcrumbList"}',
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: "Sample Insert",
        description: "Line one\nLine two",
        image: ["https://shop.example.pl/1.jpg", "https://shop.example.pl/2.jpg"],
        brand: { "@type": "Brand", name: "Example Brand" },
        offers: { "@type": "Offer", price: "68.95", priceCurrency: "PLN" },
      }),
    ],
    gallery: [],
    bigImages: [],
  });
  assert.equal(d.title, "Sample Insert");
  assert.equal(d.author, "Example Brand");
  assert.deepEqual(d.price, { amount: 68.95, currency: "PLN" });
  assert.deepEqual(d.images, ["https://shop.example.pl/1.jpg", "https://shop.example.pl/2.jpg"]);
  assert.equal(d.description, "Line one\nLine two");

  const own = fromReading({
    url: "https://redrewno.pl/pl,produkty,pokaz,sample",
    host: "redrewno.pl",
    platform: "redrewno",
    title: "Sample - Shop",
    h1: "Sample insert",
    metas: { "og:title": ["Sample insert"] },
    jsonld: [],
    json: {
      photos: '[{"duze":"/images/a.jpg"},{"duze":"/images/b.jpg"}]',
      variants: '{"w1":{"nazwa":"HDF","cena":75},"w2":{"nazwa":"Plywood","cena":99}}',
    },
    descriptionHtml: "<p>Made of <strong>HDF</strong>.</p>",
    priceText: "",
    gallery: [],
    bigImages: [],
  });
  assert.deepEqual(own.images, ["https://redrewno.pl/images/a.jpg", "https://redrewno.pl/images/b.jpg"]);
  assert.deepEqual(own.price, { amount: 75, currency: "PLN" });
  assert.deepEqual(
    own.variants.map((v) => v.name),
    ["HDF", "Plywood"],
  );
  assert.equal(own.description, "Made of **HDF**.");

  // a page with nothing but a price on it and its OpenGraph tags
  const bare = fromReading({
    url: "https://shop.example.pl/x",
    host: "shop.example.pl",
    title: "Bare insert | Shop",
    metas: { "og:description": ["Short"] },
    jsonld: [],
    priceText: "41,42 zł",
    gallery: ["https://shop.example.pl/g1.jpg"],
    bigImages: [],
  });
  assert.equal(bare.title, "Bare insert");
  assert.deepEqual(bare.price, { amount: 41.42, currency: "PLN" });
  assert.deepEqual(bare.images, ["https://shop.example.pl/g1.jpg"]);
});

test("a Shopify product's JSON", () => {
  const d = fromShopify(
    {
      title: "Tray",
      vendor: "Example",
      body_html: "<p>Nice</p>",
      tags: "a, b",
      images: [{ src: "https://cdn.example/1.jpg" }],
      variants: [
        { title: "Small", price: "20.00" },
        { title: "Big", price: "30.00" },
      ],
    },
    "https://store.example.co.uk/products/tray",
  );
  assert.deepEqual(d.price, { amount: 20, currency: "GBP" });
  assert.equal(d.variants.length, 2);
  assert.deepEqual(d.tags, ["a", "b"]);
  assert.equal(
    shopifyJsonUrl("https://store.example.co.uk/products/tray?variant=1"),
    "https://store.example.co.uk/products/tray.json",
  );
});

test("prices and currencies in a page's text", () => {
  assert.equal(parseAmount("1 299,00 zł"), 1299);
  assert.equal(parseAmount("$45.50"), 45.5);
  assert.equal(parseAmount("1,299.99"), 1299.99);
  assert.equal(parseAmount("—"), null);
  assert.equal(currencyOf("12,00 €"), "EUR");
  assert.equal(currencyOf("", "shop.example.pl"), "PLN");
  assert.equal(productOf(["not json"]), null);
});

test("an insert's folder and file names", () => {
  assert.equal(folderFor({ gameName: "Ark Nova", title: "Sample Insert / v2" }), "ark-nova/sample-insert-v2");
  assert.equal(fileNameOf("https://img.example/a/b%20c.jpg?x=1", 3), "03-b c.jpg");
  assert.equal(fileNameOf("bad", 0, "photo"), "photo");
});
