// The sell offer and list post templates moved to section templates: every sample offer (and the list post) reads as
// before on every portal, in its language and in two; an offer's ticks, prices and own text move with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderOffer, defaultSellTemplate } from "../extension/features/sell/template.js";
import { defaultListTemplate } from "../extension/features/sell/template/list.js";
import { sampleOffer, sampleList, SAMPLE_IDS, SAMPLE_VARS } from "../extension/features/sell/template/samples.js";
import { portalList } from "../extension/features/sell/portals.js";
import { convertSellTemplate } from "../extension/features/sell/sections/convert.js";
import { sellToSections, offerNeedsSections } from "../extension/features/sell/sections/migrate.js";
import { renderSell } from "../extension/features/sell/sections/render.js";
import { ownSection, templateChanged } from "../extension/features/templates/sections.js";

const portals = portalList({});
const ids = portals.map((p) => p.id);
const ctx = {
  gameNames: {},
  sampleVars: SAMPLE_VARS,
  portalNames: Object.fromEntries(portals.map((p) => [p.id, p.name])),
};
/** The template without what the old one didn't say: the insert and sleeves named under What's included. */
const INSERT_LINE = "[each=inserts as=insert][list][*]Insert: [b]{{insert.name}}[/b][/list][/each]";
const likeOld = (t) =>
  JSON.parse(
    JSON.stringify(t)
      .replaceAll(INSERT_LINE, "")
      .replace(/\[if=sleeves\]\[list\]\[\*\]\[b\][^[]*\[\/b\]\[\/list\]\[\/if\]/g, ""),
  );
/** …and without the line naming BGG, which the old one didn't have. */
const norm = (s) =>
  s
    .replace(/(<p>)?(Game data|Dane o grze): BoardGameGeek(<\/p>)?/g, "")
    .replace(/\n{2,}/g, "\n\n")
    .trim();

test("moving to section templates: every sample offer and the list post read as before, on every portal", () => {
  const oldT = defaultSellTemplate();
  const oldL = defaultListTemplate();
  const template = convertSellTemplate(oldT, { portals: ids });
  const list = convertSellTemplate(oldL, { portals: ids });
  const cases = SAMPLE_IDS.map((id) => {
    const o = sampleOffer(id);
    // one item with sleeves or an insert lists them now (the test below); before it was the item alone
    if (o.items.length === 1) Object.assign(o, { sleeves: [], inserts: [] });
    return [id, o, oldT, sellToSections(oldT, [o], { portals: ids, current: template }).offers[0] || o, template];
  });
  cases.push(["list", sampleList(), oldL, sampleList(), list]);
  for (const [name, before, ot, after, nt] of cases)
    for (const p of portals)
      for (const langs of [p.langs, ["pl", "en"]]) {
        const portal = { ...p, langs };
        const a = renderOffer(before, ot, portal, { ctx: { ...ctx, offerTemplate: oldT } });
        const b = renderSell(after, likeOld(nt), portal, { ctx: { ...ctx, offerTemplate: template } });
        assert.equal(b.title, a.title, `${name} on ${p.id} (${langs}): title`);
        assert.equal(norm(b.text), norm(a.text), `${name} on ${p.id} (${langs})`);
      }
  // a Polish version where the translation differs; no translations left on the sections
  assert.ok(template.sections.find((s) => s.id === "price").langs.pl.includes("Cena"));
  assert.ok(template.sections.every((s) => !s.i18n));
});

test("What's included names the insert and the sleeves that come with the game", () => {
  const template = convertSellTemplate(defaultSellTemplate(), { portals: ids });
  const forum = portals.find((p) => p.id === "gryPlanszowe");
  const contents = (offer) =>
    renderSell(offer, template, forum, { ctx }).parts[0].sections.find((s) => s.id === "contents")?.text || "";
  const insert = { name: "Example Game Insert", fits: [], allIn: false };
  const game = { ...sampleOffer("game"), allIn: false, items: [{ kind: "game", name: "Example Game" }], sleeves: [] };
  // a game with an insert is two things: the list shows, the insert in it
  const both = contents({ ...game, setOnly: true, inserts: [insert] });
  assert.match(both, /W zestawie/);
  assert.match(both, /\[\*\]\[b\]Example Game\[\/b\]\s*\[\*\]Insert: \[b\]Example Game Insert\[\/b\]/);
  assert.match(both, /tylko w całości/);
  // sleeves make it more than the game alone too
  const sleeved = contents({ ...game, setOnly: true, inserts: [], sleeves: sampleOffer("game").sleeves });
  assert.match(sleeved, /W zestawie:\[\/b\] \[b\]Example Game\[\/b\], \[b\]Koszulki\[\/b\]/);
  assert.doesNotMatch(sleeved, /tylko w całości/);
  // the game alone: the title says it
  assert.equal(contents({ ...game, inserts: [] }), "");
});

test("an offer's ticks, prices, variables and own text move to its inputs and its own text", () => {
  const oldT = defaultSellTemplate();
  const offer = {
    ...sampleOffer("game"),
    vars: { city: "Gdańsk" },
    sections: {
      condition: { items: { played: false } },
      delivery: { prices: { inpost: "12 zł" } },
      closing: { text: "Write to me on the forum." },
      exchange: { off: true },
    },
  };
  assert.ok(offerNeedsSections(offer));
  const { template, offers } = sellToSections(oldT, [offer], { portals: ids });
  const [moved] = offers;
  assert.equal(moved.vars, undefined);
  assert.deepEqual(moved.inputs, { city: "Gdańsk", condition_played: false, delivery_inpost_price: "12 zł" });
  assert.deepEqual(moved.sections.exchange, { off: true });
  assert.ok(ownSection(moved, "closing").text.includes("Write to me on the forum."));
  assert.equal(
    templateChanged(
      moved,
      template.sections.find((s) => s.id === "closing"),
    ),
    false,
  );
  assert.equal(offerNeedsSections(moved), false);
  const olx = portals.find((p) => p.id === "olx");
  const a = renderOffer(offer, oldT, olx, { ctx });
  const b = renderSell(moved, likeOld(template), olx, { ctx: { ...ctx, offerTemplate: template } });
  assert.equal(norm(b.text), norm(a.text));
});

test("an offer with facts from BGG names it at the end, in each language; without them, or typed by you, it doesn't", () => {
  const template = convertSellTemplate(defaultSellTemplate(), { portals: ids });
  const forum = { ...portals.find((p) => p.id === "gryPlanszowe"), langs: ["pl", "en"] };
  const at = (offer) => renderSell(offer, template, forum, { ctx }).parts.map((p) => p.sections.at(-1).text);
  const offer = { ...sampleOffer("game"), about: { players: "2–4", playtime: "60", age: "12" } };
  assert.deepEqual(at(offer), ["Dane o grze: BoardGameGeek", "Game data: BoardGameGeek"]);
  const without = [
    { ...offer, about: {} },
    { ...offer, typed: { players: true, playtime: true, age: true } },
    { ...offer, sections: { about: { off: true } } },
  ];
  for (const o of without) assert.ok(at(o).every((t) => !t.includes("BoardGameGeek")));
  const html = renderSell(offer, template, { ...forum, langs: ["en"], format: "html" }, { ctx }).text;
  assert.ok(html.endsWith("<p>Game data: BoardGameGeek</p>"));
});
