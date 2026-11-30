// Teaching the reader from corrections in the capture panel (features/orders/capture/teach.js), and your own rules
// for one shop by its host.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  labelSuggestion,
  sectionSuggestions,
  excludeSuggestion,
  ruleChange,
  addToRules,
  practicePage,
} from "../../extension/features/orders/capture/teach.js";
import { readOrder, rulesFor } from "../../extension/features/orders/reader/index.js";
import { redactLines } from "../../extension/core/privacy.js";

const lines = ["Gra", "100,00 zł", "Frakt:", "12,00 zł", "Razem:", "112,00 zł"];

test("a picked value's unknown label is suggested; a known one isn't", () => {
  const s = labelSuggestion("shipping", "12,00 zł", lines);
  assert.deepEqual([s.kind, s.field, s.phrase], ["label", "shipping", "frakt"]);
  assert.equal(labelSuggestion("total", "112,00 zł", lines), null, "'Razem' is already a total");
  assert.equal(labelSuggestion("shipping", "nothing like it", lines), null);
});

test("a section is suggested only when everything under it was skipped and the order is elsewhere", () => {
  const kept = [
    { section: "Twoje zamówienie", keep: true },
    { section: "Polecane dla Ciebie", keep: false },
  ];
  assert.deepEqual(
    sectionSuggestions(kept).map((x) => x.phrase),
    ["polecane dla ciebie"],
  );
  assert.deepEqual(sectionSuggestions([{ section: "Twoje zamówienie", keep: false }]), [], "never the order itself");
  assert.deepEqual(sectionSuggestions([...kept, { section: "Polecane dla Ciebie", keep: true }]), [], "one was kept");
  assert.equal(excludeSuggestion("Inni kupili też\nmore").phrase, "inni kupili też");
});

test("an accepted suggestion: for all shops, or one shop by its host – and the reader uses it", () => {
  const sug = labelSuggestion("shipping", "12,00 zł", lines);
  const all = addToRules({}, ruleChange(sug));
  assert.deepEqual(all, { summary: { labels: { shipping: ["frakt"] } } });
  const shop = addToRules(null, ruleChange(sug, "sklep.pl"));
  assert.deepEqual(shop.sites["sklep.pl"].hosts, ["sklep.pl", "*.sklep.pl"]);
  const snap = { rows: [{ lines: ["Gra", "100,00 zł"] }], lines };
  assert.equal(readOrder({ ...snap, url: "https://sklep.pl/o/1" }, { userRules: shop }).summary.shipping.amount, 12);
  assert.equal(readOrder({ ...snap, url: "https://other.pl/o/1" }, { userRules: shop }).summary.shipping, undefined);
  assert.equal(rulesFor("https://www.sklep.pl/x", shop).site, "www.sklep.pl");
  // adding the same twice keeps one
  assert.deepEqual(addToRules(all, ruleChange(sug)).summary.labels.shipping, ["frakt"]);
});

test("practice pages carry no personal details", () => {
  const red = redactLines([
    "Adres dostawy",
    "Jan Kowalski",
    "ul. Długa 5",
    "31-572 Kraków",
    "Polska",
    "Produkty:",
    "100,00 zł",
    "jan@x.pl",
  ]);
  assert.deepEqual(red, ["Adres dostawy", "Produkty:", "100,00 zł"]);
  const page = practicePage({ rows: [], lines: ["Tel. 600 123 456", "Razem", "5 zł"] }, "https://shop.pl/o/1?x=1", {
    lines: [{ name: "Gra", qty: 1, price: 5, keep: true }],
    o: { total: 5, shipping: 0, discount: 0, date: "", currency: "PLN" },
  });
  assert.deepEqual([page.host, page.url, page.lines], ["shop.pl", "https://shop.pl/", ["Razem", "5 zł"]]);
});
