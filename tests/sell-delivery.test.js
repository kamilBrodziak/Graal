// How offers are sent: the carriers and their sizes (features/sell/delivery.js), and the templates' delivery methods
// moved to them (features/sell/sections/deliveries.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carrierList,
  carriersSaid,
  deliveriesOf,
  deliveriesSaid,
  packingOf,
  parcelOf,
  resetCarrier,
  sizeText,
} from "../extension/features/sell/delivery.js";
import { addDeliveries, needsDeliveries } from "../extension/features/sell/sections/deliveries.js";
import { convertSellTemplate } from "../extension/features/sell/sections/convert.js";
import { renderSell } from "../extension/features/sell/sections/render.js";
import { defaultSellTemplate } from "../extension/features/sell/template.js";
import { defaultListTemplate } from "../extension/features/sell/template/list.js";
import { offerFor } from "../extension/features/sell/offers.js";

const box = (w, l, d, kg = null) => ({ copies: [{ status: { own: true }, edition: { box: { w, l, d, kg } } }] });
const db = (main) => ({ items: { 1: main, 2: box(200, 200, 50, 0.5) } });
const offer = (more = {}) => ({
  type: "game",
  items: [
    { id: "i1", kind: "game", ref: "1", name: "Example Game" },
    { id: "i2", kind: "expansion", ref: "2", name: "Example Expansion" },
  ],
  ...more,
});
const all = (own = {}) =>
  carrierList({ carriers: { ...Object.fromEntries(carrierList({}).map((c) => [c.id, { on: true }])), ...own } });
const sizes = (o, d) =>
  Object.fromEntries(
    deliveriesOf(o, all(), parcelOf(o, d, 2)).map((x) => [x.id, [x.size?.name ?? null, x.price, x.on]]),
  );

test("the smallest size the box fits, with room for packing and the weight of what's in it", () => {
  const o = offer();
  assert.deepEqual(parcelOf(o, db(box(296, 296, 72, 2.2)), 2), { box: [31.6, 31.6, 9.2], kg: 2.7 });
  const x = sizes(o, db(box(296, 296, 72, 2.2)));
  assert.deepEqual(x.inpostLocker, ["B", 18.49, true]);
  assert.deepEqual(x.orlen, ["M", 14.49, true]);
  assert.deepEqual(x.dpdLocker, ["≤ 3 kg", 15.99, true]);
  // its volume counts as weight: 31.6 × 31.6 × 9.2 / 5000 = 1.8 kg, less than it weighs
  assert.deepEqual(x.ups, ["≤ 5 kg", 29.06, true]);
  assert.equal(x.fedex[1], null, "no price found: yours to type");
  assert.deepEqual(sizes(o, db(box(296, 296, 50, 2.2))).inpostLocker[0], "A");
});

test("a weight BGG doesn't have isn't guessed; a box too big leaves the carrier out; no box, no size", () => {
  const light = sizes(offer(), db(box(296, 296, 72)));
  assert.deepEqual(light.inpostLocker, ["B", 18.49, true]);
  assert.deepEqual(light.dpdLocker, [null, null, true]);
  const big = sizes(offer(), db(box(600, 450, 300, 9)));
  assert.deepEqual(big.inpostLocker, [null, null, false]);
  assert.deepEqual(big.inpostCourier, ["D", 36.49, true]);
  assert.deepEqual(big.glsPoint, [null, null, false]);
  assert.deepEqual(big.dhlCourier, ["XL", 41, true]);
  assert.deepEqual(sizes(offer({ type: "accessories", items: [] }), db(null)).inpostLocker, [null, null, true]);
});

test("what the offer picked goes first: another size, a price of its own, a carrier left out or added", () => {
  const d = db(box(296, 296, 72, 2.2));
  const o = offer({ delivery: { inpostLocker: { size: "C" }, orlen: { on: true, price: 10 }, ups: { on: false } } });
  const list = carrierList({ carriers: { ups: { on: true } } });
  const x = Object.fromEntries(deliveriesOf(o, list, parcelOf(o, d, 2)).map((r) => [r.id, r]));
  assert.deepEqual(Object.keys(x), ["inpostLocker", "orlen", "ups"]);
  assert.deepEqual([x.inpostLocker.price, x.inpostLocker.auto, x.inpostLocker.suggested.name], [20.49, false, "B"]);
  assert.deepEqual([x.orlen.price, x.orlen.ownPrice, x.ups.on], [10, true, false]);
  assert.equal(sizeText(x.inpostLocker.size), "41 × 38 × 64 cm");
  const said = deliveriesSaid(o, list, parcelOf(o, d, 2));
  const to = { currency: "EUR", lang: "pl", convert: (a) => a / 4 };
  assert.deepEqual(
    offerFor({ ...o, price: { currency: "EUR" }, deliveries: said }, to).deliveries.map((r) => [r.name, r.size]),
    [
      ["Paczkomat InPost", "C"],
      ["Orlen Paczka", "M"],
    ],
  );
  assert.match(offerFor({ ...o, deliveries: said }, to).deliveries[0].price, /^5\s€$/);
});

test("your changes stay over the built-in list: prices, removed, your own; back to Graal's", () => {
  const own = {
    packing: 0,
    carriers: {
      orlen: { on: true, sizes: [{ id: "S", name: "S", box: [8, 38, 60], price: 1 }] },
      ups: { removed: true },
    },
  };
  own.carriers.mine = { name: "A friend's van", kind: "other", currency: "PLN", on: true, sizes: [] };
  const get = (id) => carrierList(own).find((c) => c.id === id);
  assert.deepEqual([get("orlen").sizes.length, get("orlen").changed, get("ups").removed], [1, true, true]);
  assert.deepEqual([get("mine").builtIn, packingOf(own), packingOf({})], [false, 0, 2]);
  assert.deepEqual(
    carriersSaid(carrierList(own)).map((c) => c.name),
    ["InPost parcel locker", "Orlen Paczka", "A friend's van"],
  );
  resetCarrier(own, "orlen");
  assert.deepEqual([get("orlen").sizes.length, get("orlen").changed, get("orlen").on], [3, false, true]);
});

test("the templates' methods become the carriers you use, with what the offers ticked and priced", () => {
  const sell = convertSellTemplate(defaultSellTemplate());
  const list = convertSellTemplate(defaultListTemplate());
  const sec = sell.sections.find((s) => s.id === "delivery");
  sec.langs.pl = sec.langs.pl.replaceAll("Paczkomat InPost", "Paczkomat, dowolny");
  const offers = [
    offer({ inputs: { delivery_inpost_price: "15 zł", delivery_courier: true, delivery_pickup: false } }),
    offer({
      inputs: { delivery_inpost: false, city: "Gdynia" },
      sections: { delivery: { text: sec.text, base: { text: sec.text } } },
    }),
  ];
  const own = { carriers: {} };
  assert.equal(needsDeliveries(sell) && needsDeliveries(list), true);
  addDeliveries([sell, list], offers, own);
  assert.equal(needsDeliveries(sell) || needsDeliveries(list), false);
  assert.doesNotMatch(JSON.stringify([sell, list, offers]), /delivery_(inpost|courier)/);
  assert.deepEqual(own.carriers, {
    inpostLocker: { on: true, names: { pl: "Paczkomat, dowolny" } },
    inpostCourier: { on: false },
  });
  assert.deepEqual(offers[0].delivery, { inpostLocker: { price: 15 }, inpostCourier: { on: true } });
  assert.deepEqual([offers[0].inputs, offers[1].inputs], [{ delivery_pickup: false }, { city: "Gdynia" }]);
  assert.deepEqual(offers[1].delivery, { inpostLocker: { on: false } });
  assert.equal(offers[1].sections.delivery.text, offers[1].sections.delivery.base.text);

  const text = (o, portal, lang = "en") => {
    const said = deliveriesSaid(o, carrierList(own), parcelOf(o, db(box(296, 296, 72, 2.2)), 2));
    const r = renderSell(offerFor({ ...o, deliveries: said }, { currency: "PLN", lang }), sell, portal, { lang });
    return r.parts[0].sections.find((s) => s.id === "delivery")?.text || "";
  };
  const olx = { id: "olx", format: "text", langs: ["en"], fields: {} };
  assert.match(text(offers[0], olx), /InPost parcel locker – PLN\s15[^]*InPost courier – PLN\s20\.49/);
  assert.match(text(offer(), { ...olx, langs: ["pl"] }, "pl"), /Paczkomat, dowolny – 18,49\szł/);
  assert.doesNotMatch(text(offers[0], { ...olx, delivery: "controlled" }), /InPost/);
  assert.match(text(offer({ inputs: { city: "Gdynia" } }), { ...olx, delivery: "controlled" }), /Personal pickup/);
  // a portal handling delivery says so, or it'd read as pickup only; the others don't
  const byPortal = { ...olx, delivery: "controlled", langs: ["pl"] };
  assert.match(text(offer(), byPortal, "pl"), /Odbiór osobisty[^]*Wysyłka – opcje i ceny podane w ofercie/);
  assert.match(text(offer(), { ...byPortal, langs: ["en"] }), /Shipping – options and prices are in the listing/);
  assert.doesNotMatch(text(offer(), olx), /Shipping – options/);
  for (const t of [sell, list])
    assert.match(t.sections.find((s) => s.id === "delivery").langs.pl, /\[if=controlled\]Wysyłka/);
});
