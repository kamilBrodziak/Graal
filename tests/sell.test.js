// The sell offer template (features/sell): portals merged with your changes, an offer rendered for a portal (its
// format, languages, what its form asks for, delivery it handles), titles shortened to a portal's limit, the texts
// to translate.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setLanguages } from "../extension/core/lang.js";
import { portalList, activePortals, newPortalId, portalAsks } from "../extension/features/sell/portals.js";
import {
  defaultSellTemplate,
  sampleOffer,
  sellBlocks,
  sellTitle,
  renderOffer,
  blocksToText,
  plainInline,
  sellTemplateTexts,
  newSellSection,
  SELL_KINDS,
  ITEM_KINDS,
  upgradeSellTemplate,
  forType,
  formatBlocks,
} from "../extension/features/sell/template.js";

setLanguages([{ id: "pl", label: "Polski" }]);
const have = ["en", "pl"];
const portal = (id, own = {}) => portalList({ portals: own }, have).find((p) => p.id === id);
const textPortal = (extra = {}) => ({ ...portal("facebook"), langs: ["en"], ...extra });

test("portals: built-in ones with your changes, your own after them; languages you don't have fall back to English", () => {
  const list = portalList(
    { portals: { olx: { titleMax: 70, fields: { price: false } }, myShop: { name: "My shop" } } },
    have,
  );
  const olx = list.find((p) => p.id === "olx");
  assert.equal(olx.titleMax, 70);
  assert.equal(olx.fields.price, false);
  assert.equal(olx.fields.condition, true, "a field you didn't change keeps the built-in value");
  const mine = list.at(-1);
  assert.deepEqual([mine.id, mine.name, mine.builtIn, mine.format], ["myShop", "My shop", false, "text"]);
  assert.deepEqual(portalList({}, ["en"]).find((p) => p.id === "olx").langs, ["en"]);
  assert.equal(
    activePortals({ portals: { olx: { on: false } } }, have).some((p) => p.id === "olx"),
    false,
  );
  assert.equal(newPortalId({ portals: { myShop: {} } }, "My shop"), "myShop2");
  assert.equal(portalAsks("price", olx), false);
  assert.equal(portalAsks("condition", olx), true);
  assert.equal(portalAsks("delivery", olx), false);
});

test("every section kind can be added and renders without throwing", () => {
  const t = defaultSellTemplate();
  t.sections = SELL_KINDS.map((k, i) => newSellSection(k, `s${i}`));
  for (const s of t.sections) if (ITEM_KINDS.includes(s.kind)) s.items[0].text = "Line";
  const blocks = sellBlocks(sampleOffer("game"), t);
  assert.ok(blocks.length >= 5);
});

test("a game offer: the game, its expansions and upgrades grouped under it; sleeves, the insert with its link", () => {
  const blocks = sellBlocks(sampleOffer("game"), defaultSellTemplate(), { portal: textPortal() });
  const contents = blocks.find((b) => b.sid === "contents");
  assert.deepEqual(contents.parts[0].list, [
    "**Example Game** (PL)",
    "Expansions:\n- **Example Expansion**\n- **Second Expansion** – unpunched",
    "Upgrades:\n- **Metal coins**",
  ]);
  assert.equal(contents.parts[1].p, "Sold only as a set.");
  assert.deepEqual(blocks.find((b) => b.sid === "sleeves").parts[0].list, ["220× Sloyca 63.5 × 88 mm, 70 µm"]);
  // one insert: the heading names it, its lines one list under it
  const insert = blocks.find((b) => b.sid === "insert");
  assert.equal(insert.heading, "Insert for Example Game");
  assert.deepEqual(insert.parts[0].list, [
    "Printed in black PLA",
    "Holds: Example Game, Example Expansion, Second Expansion",
    "Model: https://www.printables.com/model/1-example",
  ]);
  // two: a line each, its lines under it
  const two = {
    ...sampleOffer("game"),
    inserts: [...sampleOffer("game").inserts, { name: "Card box", url: "https://e/2" }],
  };
  const both = sellBlocks(two, defaultSellTemplate(), { portal: textPortal() }).find((b) => b.sid === "insert");
  assert.equal(both.heading, "Insert");
  assert.match(both.parts[0].list[0], /\n- Model: https:\/\/www\.printables\.com/);
  // sleeves without a thickness: the comma before it goes too
  const offer = { ...sampleOffer("game"), sleeves: [{ count: "100", brand: "Sloyca", size: "41 × 63 mm" }] };
  const sleeves = sellBlocks(offer, defaultSellTemplate(), { portal: textPortal() }).find((b) => b.sid === "sleeves");
  assert.deepEqual(sleeves.parts[0].list, ["100× Sloyca 41 × 63 mm"]);
});

test("accessories only: one line each with its price; an insert only: no contents, no sleeves", () => {
  const acc = sellBlocks(sampleOffer("accessories"), defaultSellTemplate(), { portal: textPortal() });
  assert.deepEqual(acc.find((b) => b.sid === "contents").parts[0].list, [
    "**Metal coins** – 60 zł",
    "**Neoprene playmat** – 90 zł",
  ]);
  assert.equal(acc.find((b) => b.sid === "contents").parts[1].p, "Items can be bought separately.");
  const ins = sellBlocks(sampleOffer("insert"), defaultSellTemplate(), { portal: textPortal() }).map((b) => b.sid);
  assert.ok(!ins.includes("contents") && !ins.includes("sleeves") && ins.includes("insert"));
});

test("a portal's form decides: no price section where it has a price field, delivery by each method's rule", () => {
  const t = defaultSellTemplate();
  const offer = sampleOffer("game");
  offer.vars = { city: "Kraków" };
  const own = sellBlocks(offer, t, { portal: textPortal() });
  assert.ok(own.some((b) => b.sid === "price"));
  assert.deepEqual(own.find((b) => b.sid === "delivery").parts[0].list, [
    "InPost parcel locker – 15 zł",
    "Personal pickup\n- Kraków",
  ]);
  const vinted = sellBlocks(offer, t, { portal: { ...portal("vinted"), langs: ["en"] } });
  assert.ok(!vinted.some((b) => b.sid === "price" || b.sid === "condition"));
  assert.deepEqual(vinted.find((b) => b.sid === "delivery").parts[0].list, ["Personal pickup\n- Kraków"]);
  t.sections.find((s) => s.id === "delivery").items[0].controlled = "noPrice";
  const noPrice = sellBlocks(offer, t, { portal: { ...portal("vinted"), langs: ["en"] } });
  assert.equal(noPrice.find((b) => b.sid === "delivery").parts[0].list[0], "InPost parcel locker");
});

test("a section left out on a portal, or switched off in the offer, isn't there", () => {
  const t = defaultSellTemplate();
  t.sections.find((s) => s.id === "payment").off = ["facebook"];
  const offer = sampleOffer("game");
  offer.sections.about = { off: true };
  const sids = sellBlocks(offer, t, { portal: textPortal() }).map((b) => b.sid);
  assert.ok(!sids.includes("payment") && !sids.includes("about"));
  assert.ok(sellBlocks(offer, t, { portal: { ...portal("olx"), langs: ["en"] } }).some((b) => b.sid === "payment"));
});

test("plain text: headings in capitals with their icon, bullets, the lines under an item indented, links kept", () => {
  const blocks = [
    {
      sid: "a",
      heading: "What's **included**",
      icon: "📦",
      parts: [{ list: ["**Game**", "Expansions:\n- One\n- Two"] }],
    },
    { sid: "b", heading: "", icon: "", parts: [{ p: "See [the model](https://example.com/m)" }] },
  ];
  assert.equal(
    blocksToText(blocks, { headings: "upper", icons: true, bullet: "•" }),
    "📦 WHAT'S INCLUDED\n• Game\n• Expansions:\n    – One\n    – Two\n\nSee the model: https://example.com/m",
  );
  assert.equal(
    blocksToText(blocks.slice(0, 1), { headings: "line", icons: false, bullet: "–" }).split("\n")[1].startsWith("━"),
    true,
  );
  assert.equal(plainInline("[https://x.y](https://x.y)"), "https://x.y");
});

test("a portal in two languages: the description once per language, the separator before each; the title in the first", () => {
  const t = defaultSellTemplate();
  const r = renderOffer(sampleOffer("game"), t, { ...portal("olx"), langs: ["pl", "en"] });
  assert.match(r.text, /^— Polski —\n\n📦 W ZESTAWIE/);
  assert.match(r.text, /\n\n— English —\n\n📦 WHAT'S INCLUDED/);
  assert.match(r.title, /koszulki$/);
  const forum = renderOffer(sampleOffer("game"), t, portal("gryPlanszowe"));
  assert.match(forum.text, /^\[b\]📦 W zestawie\[\/b\]\n\[list\]/);
});

test("titles: per offer type, a portal's own pattern, shortened to its limit", () => {
  const t = defaultSellTemplate();
  assert.equal(
    sellTitle(sampleOffer("game"), t),
    "Example Game + Example Expansion + Second Expansion + insert + sleeves",
  );
  assert.equal(sellTitle(sampleOffer("insert"), t), "Insert / organizer for Example Game");
  assert.equal(sellTitle(sampleOffer("accessories"), t), "Metal coins, Neoprene playmat – Example Game");
  const short = sellTitle(sampleOffer("game"), t, { portal: { ...portal("olx"), titleMax: 35 } });
  assert.equal(short, "Example Game + 2 exp. + insert");
  const cut = sellTitle(sampleOffer("game"), t, { portal: { ...portal("olx"), titleMax: 10 } });
  assert.equal([...cut].length, 10);
  assert.ok(cut.endsWith("…"));
  t.portals = { olx: { titleGame: "Sprzedam {{game}}" } };
  assert.equal(sellTitle(sampleOffer("game"), t, { portal: portal("olx") }), "Sprzedam Example Game");
});

test("texts to translate: titles, headings, each kind's fields, items, variables, a portal's own titles", () => {
  const t = defaultSellTemplate();
  t.portals = { olx: { titleGame: "Sell {{game}}" } };
  const groups = sellTemplateTexts(t);
  const keys = groups.flatMap((g) => g.rows.map((r) => r.key));
  for (const k of [
    "title:titleInsert",
    "heading:contents",
    "field:contents:setOnly",
    "item:condition:played",
    "field:exchange:textNo",
    "ptitle:olx:titleGame",
  ])
    assert.ok(keys.includes(k), k);
  assert.ok(!keys.includes("title:titleGame"), "a pattern without words isn't asked for");
});

test("a list post: an item per offer – the game, its groups and their names (links); sold ones left out", async () => {
  const { defaultListTemplate, sampleList, listTitle, sellTemplateTexts } = await import(
    "../extension/features/sell/template.js"
  );
  const list = defaultListTemplate();
  const post = sampleList();
  const ctx = { offerTemplate: defaultSellTemplate(), portalNames: { olx: "OLX", vinted: "Vinted" } };
  const forum = { id: "gryPlanszowe", name: "Forum", format: "bbcode", langs: ["en"], fields: {} };
  const r = renderOffer(post, list, forum, { ctx });
  // the game and its price; under it the groups, under each its names / the links to its listings
  assert.match(
    r.text,
    /\[\*\]\[b\]Example Game\[\/b\] – 250 zł\n\[list\]\n\[\*\]Expansions:\n\[list\]\n\[\*\]Example Expansion\n\[\*\]Second Expansion\n\[\/list\]\n\[\*\]Upgrades:\n\[list\]\n\[\*\]Metal coins\n\[\/list\]/,
  );
  assert.match(
    r.text,
    /\[\*\]Listed on:\n\[list\]\n\[\*\]\[url=https:\/\/example\.com\/olx\/offer-1\]OLX\[\/url\]\n\[\*\]\[url=[^\]]+\]Vinted\[\/url\]/,
  );
  // the sold upgrades offer is left out; an offer listed nowhere has no "Listed on"
  assert.doesNotMatch(r.text, /Neoprene playmat/);
  assert.match(
    r.text,
    /\[\*\]\[b\]Example Game\[\/b\] – 60 zł\n\[list\]\n\[\*\]Insert:\n\[list\]\n\[\*\]Example Game Insert \/ Organizer\n\[\/list\]\n\[\/list\]/,
  );
  // the post's own portal isn't linked from it
  const onOlx = renderOffer(post, list, { ...forum, id: "olx" }, { ctx });
  assert.doesNotMatch(onOlx.text.slice(onOlx.text.indexOf("Second Game")), /^.*OLX/m);
  // plain text: a level deeper, a step further in
  const text = renderOffer(post, list, { ...forum, format: "text" }, { ctx }).text;
  assert.match(text, /• Example Game – 250 zł\n {4}– Expansions:\n {8}◦ Example Expansion/);
  // the title: the games still for sale; the short pattern near the portal's limit
  assert.equal(r.title, "Selling: Example Game, Second Game");
  assert.equal(listTitle(post, list, { portal: { ...forum, titleMax: 30 } }), "Games for sale (3)");
  assert.match(renderOffer(post, list, { ...forum, langs: ["pl"] }, { lang: "pl", ctx }).text, /Wystawione na:/);
  const keys = sellTemplateTexts(list).flatMap((g) => g.rows.map((x) => x.key));
  assert.ok(keys.includes("title:titleListShort") && keys.includes("field:offers:groupPortals"), keys.join(" "));
});

test("a list template saved before the offers' groups gets them; the default isn't changed", async () => {
  const { defaultListTemplate, upgradeListTemplate } = await import("../extension/features/sell/template.js");
  const old = defaultListTemplate();
  const sec = old.sections.find((s) => s.kind === "offers");
  for (const f of ["groupExpansions", "groupUpgrades", "groupAccessories", "groupInsert", "groupPortals"])
    delete sec[f];
  Object.assign(sec, {
    itemFormat: "**{{title}}** – {{total}}{{links?}}",
    linksFormat: " · {{links}}",
    soldFormat: "x",
  });
  sec.i18n = { pl: { heading: "Moje oferty", soldFormat: "y" } };
  assert.equal(upgradeListTemplate(old), true);
  assert.equal(sec.groupPortals, "Listed on:");
  assert.equal(sec.itemFormat, "**{{game}}** – {{total}}");
  assert.ok(!("linksFormat" in sec) && !("soldFormat" in sec));
  // your own heading stays
  assert.deepEqual(
    [sec.i18n.pl.heading, sec.i18n.pl.groupPortals, sec.i18n.pl.soldFormat],
    ["Moje oferty", "Wystawione na:", undefined],
  );
  assert.equal(upgradeListTemplate(defaultListTemplate()), false);
});

test("sections and phrases for some offer types: an insert gets no sleeves or played-game condition, a game no requires-line", () => {
  const t = defaultSellTemplate();
  const ids = (offer) => sellBlocks(offer, t, { portal: textPortal() }).map((b) => b.sid);
  const insert = ids({ ...sampleOffer("insert"), sleeves: [{ count: "10", brand: "B", size: "1", microns: "" }] });
  assert.ok(insert.includes("insert") && !insert.includes("sleeves") && !insert.includes("about"), insert.join());
  const game = ids(sampleOffer("game"));
  assert.ok(game.includes("about") && !game.includes("requires") && !game.includes("fits"), game.join());
  assert.ok(ids(sampleOffer("expansion")).includes("requires"));
  const condition = (offer) =>
    blocksToText(sellBlocks(offer, t, { portal: textPortal() }).filter((b) => b.sid === "condition"));
  assert.doesNotMatch(condition(sampleOffer("insert")), /Played a few times/);
  assert.match(condition(sampleOffer("insert")), /Freshly printed/);
  assert.match(condition(sampleOffer("game")), /Played a few times/);
  // no types: every type; an offer without a type is a game
  assert.deepEqual(
    [forType({}, "insert"), forType({ types: ["game"] }, "insert"), forType({ types: [] }, "insert")],
    [true, false, true],
  );
});

test("a template saved before offer types gets their sections and phrases once; your own wording stays", () => {
  const old = defaultSellTemplate();
  delete old.titleExpansion;
  old.sections = old.sections.filter((s) => !["requires", "fits", "stock"].includes(s.id));
  for (const s of old.sections) {
    delete s.types;
    for (const it of s.items || []) delete it.types;
  }
  const insert = old.sections.find((s) => s.kind === "insert");
  delete insert.fitsFormat;
  insert.sleevesFormat = "My sleeves line: {{sleeves}}";
  old.sections.find((s) => s.id === "condition").items = old.sections
    .find((s) => s.id === "condition")
    .items.filter((it) => it.id !== "printed");
  assert.equal(upgradeSellTemplate(old), true);
  const byId = Object.fromEntries(old.sections.map((s) => [s.id, s]));
  assert.deepEqual(byId.about.types, ["game", "expansion"]);
  assert.deepEqual(byId.requires.types, ["expansion"]);
  assert.equal(old.sections.indexOf(byId.stock), old.sections.indexOf(byId.price) + 1);
  assert.deepEqual([insert.fitsFormat, insert.sleevesFormat], ["Holds: {{fits}}", "My sleeves line: {{sleeves}}"]);
  assert.ok(byId.condition.items.some((it) => it.id === "printed"));
  assert.equal(old.titleExpansion, defaultSellTemplate().titleExpansion);
  assert.equal(upgradeSellTemplate(old), false);
  assert.equal(upgradeSellTemplate({ kind: "list", sections: [] }), false);
});

test("one item alone: no What's included heading – a line with its language or note, else nothing", () => {
  const t = defaultSellTemplate();
  const contents = (items) =>
    sellBlocks({ ...sampleOffer("expansion"), items }, t, { portal: textPortal() }).find((b) => b.sid === "contents");
  const one = contents([{ kind: "expansion", name: "Big Box", lang: "PL", price: 90 }]);
  assert.deepEqual([one.heading, one.icon, one.parts], ["", "", [{ p: "**Big Box** (PL)", alone: true }]]);
  assert.equal(contents([{ kind: "expansion", name: "Big Box" }]), undefined);
  const two = contents([
    { kind: "expansion", name: "Big Box" },
    { kind: "expansion", name: "Small Box" },
  ]);
  assert.equal(two.heading, "What's included");
});

test("a section of one line goes after its heading: the price, one condition, a few short payment methods", () => {
  const style = { headings: "upper", icons: true, bullet: "•" };
  const block = (parts) => ({ sid: "s", heading: "Price", icon: "💰", parts });
  assert.equal(formatBlocks([block([{ p: "250 zł" }])], "text", style), "💰 PRICE: 250 zł");
  assert.equal(formatBlocks([block([{ p: "250 zł" }])], "bbcode", style), "💰 [b]Price:[/b] 250 zł");
  assert.equal(
    formatBlocks([block([{ list: ["Transfer", "BLIK", "Cash"] }])], "text", style),
    "💰 PRICE: Transfer, BLIK, Cash",
  );
  // two lines, a list with lines under an item, a long list: the heading stays above
  assert.match(formatBlocks([block([{ p: "a\nb" }])], "text", style), /^💰 PRICE\n/);
  assert.match(formatBlocks([block([{ list: ["Pickup\n- Kraków"] }])], "text", style), /^💰 PRICE\n/);
  const long = ["Played a few times, very good", "Cards sleeved since the first game", "Complete"];
  assert.match(formatBlocks([block([{ list: long }])], "text", style), /^💰 PRICE\n/);
  // the price on one line
  const t = defaultSellTemplate();
  const offer = { ...sampleOffer("game"), price: { total: "250 zł", sum: "290 zł", negotiable: true } };
  const price = sellBlocks(offer, t, { portal: textPortal() }).find((b) => b.sid === "price");
  assert.deepEqual(price.parts, [{ p: "**250 zł** together, 290 zł separately, negotiable" }]);
});

test("a price section with the old sentences gets the one-line texts; texts you changed stay", () => {
  const t = defaultSellTemplate();
  const price = t.sections.find((s) => s.kind === "price");
  Object.assign(price, { bundle: "Together {{total}} – separately {{sum}}.", negotiable: "Mine." });
  price.i18n.pl.negotiable = "Cena do negocjacji.";
  assert.equal(upgradeSellTemplate(t), true);
  assert.deepEqual(
    [price.bundle, price.negotiable, price.i18n.pl.negotiable],
    ["together, {{sum}} separately", "Mine.", "do negocjacji"],
  );
  assert.equal(upgradeSellTemplate(t), false);
});
