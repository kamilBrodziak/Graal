// What an offer has by itself from the collection (features/sell/auto.js) and the sell template's plays
// (features/sell/sections/played.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newOffer } from "../extension/features/sell/offers.js";
import { refreshOffer, type, untype, timesPlayed } from "../extension/features/sell/auto.js";
import { addPlayed, needsPlayed } from "../extension/features/sell/sections/played.js";
import { convertSellTemplate } from "../extension/features/sell/sections/convert.js";
import { renderSell } from "../extension/features/sell/sections/render.js";
import { defaultSellTemplate } from "../extension/features/sell/template.js";

const PRODUCTS = [{ id: "s1", brand: "Sloyca", size: "63.5x88", microns: 70 }];
const db = () => ({
  items: {
    1: {
      id: "1",
      name: "Example Game",
      type: "game",
      minPlayers: 1,
      maxPlayers: 5,
      minPlayTime: 60,
      maxPlayTime: 90,
      minAge: 14,
      numplays: 1,
      publishers: ["First Pub", "Polish Pub"],
      inCollection: true,
      status: { own: true },
      sleeves: [{ productId: "s1", count: 59 }],
      copies: [{ status: { own: true }, edition: { langs: ["Polish"], publishers: ["Polish Pub"] } }],
    },
  },
  extras: {},
});
const offerOf = (data) => {
  const o = newOffer(data, { bggId: "1", name: "Example Game" }, { id: "o", sleeves: PRODUCTS });
  refreshOffer(o, data, PRODUCTS);
  return o;
};
const template = () => {
  const t = convertSellTemplate(defaultSellTemplate());
  addPlayed(t, []);
  return t;
};
const textOf = (o, lang = "en") =>
  renderSell(o, template(), { id: "x", format: "text", langs: [lang], fields: {} }, { lang }).text;

test("a new offer: your edition's language and publisher, the plays logged; only what's known is claimed", () => {
  const o = offerOf(db());
  assert.deepEqual([o.items[0].lang, o.about.publisher, o.played, o.plays], ["PL", "Polish Pub", "exact", 1]);
  assert.match(textOf(o), /Played once, in very good condition/);
  assert.match(textOf(o), /Cards sleeved/);
  assert.doesNotMatch(textOf(o), /components counted/);
  assert.match(textOf(o, "pl"), /1 partia, stan bardzo dobry/);
  // new in shrink isn't sleeved; BGG's English description stays out of a Polish listing, your own doesn't
  assert.doesNotMatch(textOf({ ...o, played: "new" }), /Cards sleeved/);
  const told = { ...o, about: { ...o.about, blurb: "Build a city." } };
  assert.match(textOf(told), /Build a city/);
  assert.doesNotMatch(textOf(told, "pl"), /Build a city/);
  assert.match(textOf({ ...told, typed: { blurb: true } }, "pl"), /Build a city/);
  const bare = db();
  bare.items[1].numplays = 0;
  bare.items[1].sleeves = [];
  assert.doesNotMatch(textOf(offerOf(bare)), /Played|played|shrink|sleeved/);
});

test("it follows the collection, but not over what you typed, until it sells", () => {
  const data = db();
  const o = offerOf(data);
  o.about.players = "2–4";
  type(o, "players");
  Object.assign(data.items[1], { numplays: 5, maxPlayers: 6, minAge: 12, sleeves: [] });
  assert.equal(refreshOffer(o, data, PRODUCTS), true);
  assert.deepEqual([o.plays, o.about.players, o.about.age, o.sleeves], [5, "2–4", "12", []]);
  assert.equal(refreshOffer(o, data, PRODUCTS), false, "nothing new");
  untype(o, ["players"], data, PRODUCTS);
  assert.equal(o.about.players, "1–6");
  o.sales = [{ id: "s", at: "2026-01-01" }];
  data.items[1].numplays = 9;
  assert.equal(refreshOffer(o, data, PRODUCTS), false);
  assert.equal(o.plays, 5, "sold: as it was");
});

test("an offer from before: what was copied follows, what you typed stays, its ticks become plays", () => {
  const old = (inputs) => {
    const { typed: _t, played: _p, plays: _n, ...o } = offerOf(db());
    return { ...o, sleeves: [], inputs, about: { players: "", age: "16", publisher: "First Pub" } };
  };
  const o = old({ city: "Gdynia" });
  refreshOffer(o, db(), PRODUCTS);
  assert.deepEqual([o.about.players, o.about.age, o.about.publisher], ["1–5", "16", "Polish Pub"]);
  assert.deepEqual([o.sleeves[0].count, o.played, o.inputs], ["59", "exact", { city: "Gdynia" }]);
  for (const [inputs, played] of [
    [{ condition_shrink: true }, "new"],
    [{ condition_played: false }, "none"],
    [{ condition_played: true }, "rough"],
  ]) {
    const x = old(inputs);
    refreshOffer(x, db(), PRODUCTS);
    assert.deepEqual([x.played, x.inputs], [played, {}]);
  }
});

test("the template: a line per way of saying it, your own words kept, an offer's own text too", () => {
  const t = convertSellTemplate(defaultSellTemplate());
  const sec = t.sections.find((s) => s.id === "condition");
  sec.text = sec.text.replace("Played a few times, in very good condition", "Played a few times, like new");
  const own = { sections: { condition: { text: sec.text, base: { text: sec.text } } } };
  assert.equal(needsPlayed(t), true);
  addPlayed(t, [own]);
  assert.equal(needsPlayed(t), false);
  assert.doesNotMatch(JSON.stringify([t, own]), /condition_(shrink|played)/);
  assert.equal(own.sections.condition.text, sec.text);
  assert.equal(own.sections.condition.base.text, sec.text);
  const say = (played, plays = 0) =>
    renderSell({ ...offerOf(db()), played, plays }, t, { id: "x", format: "text", langs: ["en"], fields: {} }).text;
  assert.match(say("exact", 4), /Played 4 times, like new/);
  assert.match(say("exact", 0), /Opened, never played/);
  assert.match(say("rough"), /Played a few times, like new/);
  assert.match(say("new"), /New, still in shrink/);
  assert.doesNotMatch(say("none"), /Played|played|shrink/);
});

test("plays in words", () => {
  assert.deepEqual(
    [1, 2, 5, 22].map((n) => timesPlayed(n, "pl")),
    ["1 partia", "2 partie", "5 partii", "22 partie"],
  );
  assert.deepEqual(
    [1, 2, 5].map((n) => timesPlayed(n, "en")),
    ["once", "twice", "5 times"],
  );
});
