// An offer's section edited as its finished text (features/sell/sections/filled.js): what you type goes where it belongs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offerAt, editOffer } from "../extension/features/sell/sections/filled.js";
import { mendLabels } from "../extension/features/sell/sections/labels.js";
import { sectionFilled } from "../extension/features/models/sections/filled.js";
import { offerScope } from "../extension/features/sell/sections/scope.js";
import { convertSellTemplate } from "../extension/features/sell/sections/convert.js";
import { addPlayed } from "../extension/features/sell/sections/played.js";
import { addDeliveries } from "../extension/features/sell/sections/deliveries.js";
import { carrierList, deliveriesSaid } from "../extension/features/sell/delivery.js";
import { defaultSellTemplate } from "../extension/features/sell/template.js";
import { offerFor } from "../extension/features/sell/offers.js";

const template = convertSellTemplate(defaultSellTemplate());
addPlayed(template, []);
addDeliveries([template], [], { carriers: {} });
const sec = (id) => template.sections.find((s) => s.id === id);
const at = (lang = "en") =>
  offerAt(template, "x", lang, (o) => {
    const said = deliveriesSaid(o, carrierList({}), { box: [31, 31, 9], kg: 2 });
    return offerScope(
      offerFor({ ...o, deliveries: said }, { currency: "PLN", lang }),
      template,
      {},
      { portal: { id: "x" }, lang },
    );
  });
const offer = () => ({
  type: "game",
  game: "Example Game",
  items: [{ kind: "game", name: "Example Game", ref: "1" }],
  sleeves: [{ count: "60" }],
  played: "exact",
  plays: 4,
  price: { amount: 250, currency: "PLN", negotiable: true },
  about: { blurb: "Build a city.", players: "1–4", playtime: "60", age: "12" },
  inputs: { city: "Gdynia" },
  typed: {},
  sections: {},
});
const shown = (o, id, lang) => sectionFilled(o, sec(id), at(lang)).text;
const edit = (o, id, change, lang) => editOffer(o, sec(id), change(shown(o, id, lang)), at(lang));

test("the price and the facts stay variables; opening a section changes nothing", () => {
  assert.match(shown(offer(), "price"), /\{\{total\}\}/);
  assert.match(shown(offer(), "about"), /\{\{players\}\} players/);
  const o = offer();
  assert.equal(
    edit(o, "condition", (t) => t),
    o,
  );
});

test("a line taken away: its tick, how much it was played, the carrier", () => {
  let o = edit(offer(), "condition", (t) => t.replace(/\[\*\]Cards sleeved[^[]*/, ""));
  assert.deepEqual([o.inputs.condition_sleeved, o.sections], [false, {}]);
  o = edit(offer(), "condition", (t) => t.replace(/\[\*\]Played [^[]*/, ""));
  assert.deepEqual([o.played, o.typed.played, o.sections], ["none", true, {}]);
  o = edit(offer(), "delivery", (t) => t.replace(/\[\*\]InPost[^[]*/, ""));
  assert.deepEqual([o.delivery, o.sections], [{ inpostLocker: { on: false } }, {}]);
});

test("your own words: about the game and the city in their fields, else this offer's own text in that language", () => {
  let o = edit(offer(), "about", (t) => t.replace("Build a city.", "My favourite city game."));
  assert.deepEqual([o.about.blurb, o.typed.blurb, o.sections], ["My favourite city game.", true, {}]);
  o = edit(offer(), "delivery", (t) => t.replace("Gdynia", "Sopot"));
  assert.deepEqual([o.inputs.city, o.sections], ["Sopot", {}]);
  o = edit(offer(), "payment", (t) => t.replace("Przelew", "Przelew od razu"), "pl");
  assert.match(o.sections.payment.langs.pl, /Przelew od razu/);
  assert.equal(o.sections.payment.text, sec("payment").text);
  // typed back: the template's again
  o = edit(o, "payment", (t) => t.replace("Przelew od razu", "Przelew"), "pl");
  assert.equal(o.sections.payment?.text, undefined);
});

test("ticks whose names lost the game's facts get them back; a name of yours stays", () => {
  const tick = (id, label) => ({ id, label, kind: "yesno", default: true });
  const line = (id, text) => `[if=${id}][if=players]${text}[/if][/if]`;
  const template = {
    inputs: [tick("a", "…"), tick("b", "👥 … players"), tick("c", "Wait…")],
    sections: [
      {
        id: "about",
        text: [line("a", "{{blurb}}"), line("b", "👥 {{players}} players"), line("c", "{{age}}+")].join("\n"),
        langs: { pl: [line("a", "{{blurb}}"), line("b", "👥 {{players}} graczy")].join("\n") },
      },
    ],
  };
  assert.equal(mendLabels(template), true);
  assert.deepEqual(
    template.inputs.map((i) => [i.label, i.i18n?.pl.label]),
    [
      ["About the game (BGG's description)", "O grze (opis z BGG)"],
      ["👥 {{players}} players", "👥 {{players}} graczy"],
      ["Wait…", undefined],
    ],
  );
  assert.equal(mendLabels(template), false);
});
