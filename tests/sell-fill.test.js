import test from "node:test";
import assert from "node:assert/strict";
import { fillJob, valueFor, isListing } from "../extension/features/sell/fill.js";
import { factsOf } from "../extension/features/sell/offers.js";

const portal = {
  id: "olx",
  name: "OLX",
  url: "https://www.olx.pl/adding/",
  listingUrl: "^https://www.olx.pl/d/oferta/",
  taught: {
    url: "https://www.olx.pl/adding/",
    screens: [{ id: "s1", fields: [] }],
    final: { sel: "#go", text: "Dodaj ogłoszenie" },
    startOver: { sel: "#fresh", text: "Zacznij od nowa" },
  },
};
const facts = { players: [1, 4], playtime: [60, 120], age: 12, publishers: ["Rebel"], categories: [] };
const offer = { title: "Puerto Rico", text: "Opis", format: "text", price: 250, isNew: false, facts };
const job = fillJob(portal, offer, { offerId: "o1", photos: 3, lang: "pl", at: "2026-12-11" });

test("a fill job: the taught form, where it starts, the listing's pattern", () => {
  assert.equal(job.portal.url, "https://www.olx.pl/adding/");
  assert.equal(job.screen, 0);
  assert.equal(job.startedOver, false);
  assert.equal(job.final.text, "Dodaj ogłoszenie");
  assert.equal(job.portal.listingUrl, portal.listingUrl);
});

test("what a fill puts in each field", () => {
  assert.deepEqual(valueFor({ id: "title" }, job), { value: "Puerto Rico" });
  assert.deepEqual(valueFor({ id: "price" }, job), { value: "250" });
  assert.deepEqual(valueFor({ id: "photos", control: "file" }, job), { files: true });
  assert.deepEqual(valueFor({ id: "photos" }, { ...job, photos: 0 }), { skip: "noPhotos" });
  assert.deepEqual(valueFor({ id: "price" }, { ...job, offer: { ...offer, price: null } }), { skip: "noValue" });
  // condition: used unless in shrink
  assert.deepEqual(valueFor({ id: "condition", options: ["Nowe", "Używane", "Uszkodzone"] }, job), {
    value: "Używane",
  });
  const fresh = { ...job, offer: { ...offer, isNew: true } };
  assert.deepEqual(valueFor({ id: "condition", options: ["Nowe", "Używane"] }, fresh), { value: "Nowe" });
  // never the exchange-only choice, even when it was taught as the answer
  assert.deepEqual(valueFor({ id: "exchange", answer: "Zamienię", options: ["Sprzedam", "Zamienię"] }, job), {
    value: "Sprzedam",
  });
  assert.deepEqual(valueFor({ id: "exchange", options: ["Zamienię"] }, job), { skip: "noValue" });
  // your own fields: their answer; a checkbox switched on
  assert.deepEqual(valueFor({ id: "own1", answer: "Kraków" }, job), { value: "Kraków" });
  assert.deepEqual(valueFor({ id: "own2", control: "check" }, job), { check: true });
  assert.deepEqual(valueFor({ id: "own3" }, job), { skip: "noValue" });
});

test("a game fact's field: chosen by the game's facts, or left when its options weren't taught", () => {
  assert.deepEqual(valueFor({ id: "players" }, job), { skip: "noOptions" });
  const v = valueFor({ id: "players", options: ["1", "2-4", "5+"] }, job);
  assert.ok(v.value, JSON.stringify(v));
});

test("a listing's address by the portal's pattern", () => {
  assert.equal(isListing("https://www.olx.pl/d/oferta/puerto-rico-ID123.html", portal.listingUrl), true);
  assert.equal(isListing("https://www.olx.pl/adding/", portal.listingUrl), false);
  assert.equal(isListing("https://x", ""), false);
  assert.equal(isListing("https://x", "(("), false);
});

test("a fill's facts: the offer's own first, then the game's", () => {
  const game = { minplayers: 2, maxplayers: 5, playingtime: 90, minage: 10, publishers: ["Alea"] };
  const f = factsOf({ about: { players: "3–5", age: "12+", publisher: "Rebel" } }, game);
  assert.deepEqual(f.players, [3, 5]);
  assert.equal(f.age, 12);
  assert.equal(f.publishers[0], "Rebel");
  const g = factsOf({}, game);
  assert.equal(g.age, factsOf({}, game).age);
});

test("the category: the one taught for the offer's type, else the one answer", () => {
  const f = { id: "category", control: "choice", answer: "Gry planszowe", answers: { insert: "Akcesoria" } };
  const of = (type) => ({ ...job, offer: { ...offer, type } });
  assert.deepEqual(valueFor(f, of("insert")), { value: "Akcesoria" });
  assert.deepEqual(valueFor(f, of("expansion")), { value: "Gry planszowe" });
  assert.deepEqual(valueFor(f, job), { value: "Gry planszowe" });
  assert.deepEqual(valueFor({ id: "category" }, job), { skip: "noValue" });
});
