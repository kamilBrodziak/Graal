// The rule files (extension/features/orders/rules): their phrase notation, your own additions, per-shop rules, the trace.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Rule,
  mergeRules,
  siteOf,
  rulesFor,
  readOrder,
  BUILT_IN,
  compileRules,
} from "../../extension/features/orders/reader/index.js";

test("phrase notation: whole words (Polish letters too), * = rest of a word, # = a number, ^ $ anchors, re", () => {
  const r = (e) => new Rule("t", [e]);
  assert.ok(r("grand total").test("Grand   Total:"));
  assert.ok(!r("total").test("Subtotal"), "whole words");
  assert.ok(r("dostaw*").test("Koszt dostawy"));
  assert.ok(!r("dostawa").test("dostawą"), "ą is a letter: no match inside a word");
  assert.ok(r("^razem").test("  Razem: 10 zł") && !r("^razem").test("Suma razem"));
  assert.ok(r("^suma$").test("Suma") && !r("^suma$").test("Suma bez VAT"));
  assert.ok(r("# items").test("3 items") && !r("# items").test("items"));
  assert.ok(r("(tax)").test("+$23.00 (tax)"));
  assert.ok(r({ re: "^\\d+\\s*x\\b" }).test("2x Coins"));
  assert.equal(new Rule("t", ["zapłacono", "grand total"]).which("Grand total: 5 zł"), "grand total");
});

test("every rule file compiles; a bad pattern names its rule", () => {
  assert.doesNotThrow(() => compileRules(BUILT_IN));
  assert.throws(() => new Rule("summary.labels.total", [{ re: "(" }]), /summary\.labels\.total/);
});

test("your rules: lists add up, '!phrase' removes a built-in one, a plain list goes into { phrases }", () => {
  const m = mergeRules(BUILT_IN, {
    summary: { labels: { shipping: ["frakt", "!kurier*"] } },
    sections: { offers: ["kup w zestawie"] },
  });
  assert.ok(m.summary.labels.shipping.includes("frakt"));
  assert.ok(!m.summary.labels.shipping.includes("kurier*"));
  assert.ok(m.sections.offers.phrases.includes("kup w zestawie"));
  assert.ok(BUILT_IN.summary.labels.shipping.includes("kurier*"), "the built-in rules stay as they are");
  // and the reader uses them
  const snap = {
    rows: [{ lines: ["Coins", "10,00 zł"] }],
    lines: ["Coins", "10,00 zł", "Frakt:", "12,00 zł", "Razem:", "22,00 zł"],
  };
  assert.equal(readOrder(snap).summary.shipping, undefined);
  assert.equal(
    readOrder(snap, { userRules: { summary: { labels: { shipping: ["frakt"] } } } }).summary.shipping.amount,
    12,
  );
});

test("shop rules by host: amazon.* is any Amazon, gamefound.com and its subdomains", () => {
  assert.equal(siteOf("https://www.amazon.co.uk/your-orders/x")?.id, "amazon");
  assert.equal(siteOf("https://amazon.pl/x")?.id, "amazon");
  assert.equal(siteOf("https://gamefound.com/en/projects/x")?.id, "gamefound");
  assert.equal(siteOf("https://example.com/"), null);
  assert.equal(rulesFor("https://amazon.pl/").site, "amazon");
  // a shop can turn a fixup off (here: through your rules)
  const off = rulesFor("https://amazon.pl/", { sites: { amazon: { fixups: { off: ["crossed-shipping"] } } } });
  assert.ok(off.fixupsOff.has("crossed-shipping"));
});

test("the trace says why: which rule and phrase made the total, skipped a section, ran a fixup", () => {
  const snap = {
    url: "https://www.amazon.pl/x",
    rows: [
      { lines: ["Gra", "100,00 zł"], section: "Podsumowanie zamówienia" },
      { lines: ["T-shirt", "50,00 zł"], section: "Zainspirowane Twoją historią przeglądania" },
    ],
    lines: [
      "Gra",
      "100,00 zł",
      "Dostawa:",
      "15,00 zł",
      "Łączna kwota:",
      "100,00 zł",
      "Zainspirowane Twoją historią przeglądania",
      "T-shirt",
      "BEZPŁATNA dostawa jutro",
      "50,00 zł",
    ],
  };
  const o = readOrder(snap);
  assert.deepEqual(
    o.items.map((i) => i.name),
    ["Gra"],
  );
  const t = String(o.trace);
  assert.match(t, /shop rules: amazon/);
  assert.match(t, /total = 100 PLN \(the paid total\).*summary\.paidTotal "łączna kwota"/);
  assert.match(t, /recommendations: rows skipped <- sections\.recommendations "zainspirowane"/);
  assert.match(t, /fixups\.crossed-shipping/);
});
