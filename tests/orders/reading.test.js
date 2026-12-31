// The order reader on pages that say things their own way: dates, receipts in columns, products read from lines,
// pledges paid before, other orders on the page, and which game a line is for.
import test from "node:test";
import assert from "node:assert/strict";
import { readOrder, matchLine, variantName, languageInName } from "../../extension/features/orders/reader/index.js";
import { readDateWhy } from "../../extension/features/orders/reader/dates.js";
import { rulesFor } from "../../extension/features/orders/reader/rules.js";
import { readLineItems, pairColumns } from "../../extension/features/orders/reader/line-items.js";
import { Catalog } from "../../extension/features/orders/capture/catalog.js";
import { Session } from "../../extension/features/orders/capture/session.js";
import {
  addToRules,
  applyRuleChange,
  ruleChange,
  skippedHeadings,
} from "../../extension/features/orders/capture/teach.js";

const today = "2026-12-31";
const date = (lines, opts = {}, url = "") => readDateWhy(lines, rulesFor(url), null, { today, ...opts });

test("04/11/25: the page's other dates say which number is the month, then the shop, then your setting", () => {
  assert.deepEqual(date(["Order date: 04/11/25"]), { date: "2025-11-04", or: "2025-04-11" });
  assert.deepEqual(date(["Order date: 04/11/25"], { dateOrder: "mdy" }), { date: "2025-04-11", or: "2025-11-04" });
  assert.deepEqual(date(["Order date: 04/11/25", "Last updated 06/30/2025"]), { date: "2025-04-11", or: null });
  assert.deepEqual(date(["Charged on 04/11/25."], {}, "https://x.backerkit.com/a"), { date: "2025-04-11", or: null });
  // dots are always day first; a date that hasn't been isn't the order's
  assert.deepEqual(date(["Data zamówienia: 04.11.2025"]), { date: "2025-11-04", or: null });
  assert.deepEqual(date(["Order date: 03/02/27", "x"], { today: "2027-02-10" }), { date: "2027-02-03", or: null });
});

test("a labelled date without a year is the latest one that has been", () => {
  assert.equal(date(["£25.00 GBP·Paid·Dec 30"]).date, "2026-12-30");
  assert.equal(date(["£25.00 GBP·Paid·Dec 30"], { today: "2026-12-29" }).date, "2025-12-30");
});

test("when it was sent counts only without an order date, and not as a row of the order's history", () => {
  assert.equal(date(["2024-01-01", "Wysłano: 25.04.2026"]).date, "2026-04-25");
  assert.equal(date(["Data zamówienia: 20.04.2026", "Wysłano: 25.04.2026"]).date, "2026-04-20");
  assert.equal(date(["2024-11-07\tWysłane", "2024-10-25\tPłatność przyjęta"]).date, "2024-10-25");
});

test("a receipt in two columns: each label with its amount", () => {
  assert.deepEqual(pairColumns(["Receipt", "Reward:", "Shipping:", "Paid:", "£60.00", "£10.00", "+£70.00", "Bye"]), [
    "Receipt",
    "Reward: £60.00",
    "Shipping: £10.00",
    "Paid: £70.00",
    "Bye",
  ]);
  assert.deepEqual(pairColumns(["Reward:", "Shipping:", "£60.00"]), ["Reward:", "Shipping:", "£60.00"]);
});

test("a pledge manager's receipt: the project's pledge, what was paid on Kickstarter part of the total", () => {
  const o = readOrder(
    {
      url: "https://studio.pledgemanager.com/projects/dream/summary/",
      title: "ORDER COMPLETE :: Night Market by Example Games",
      rows: [],
      lines: ["Night Market (Collector's Edition)\t1", "Reward:", "Add-Ons:", "Shipping:", "Pledge:", "Paid:"].concat(
        ["£60.00", "£0.00", "£10.00", "+£60.00", "+£10.00"],
        "Balance: \t£0.00",
      ),
    },
    { today },
  );
  assert.deepEqual(
    o.items.map((i) => [i.name, i.price]),
    [["Night Market (Collector's Edition)", 60]],
  );
  assert.deepEqual([o.summary.shipping.amount, o.summary.total.amount], [10, 70]);
});

test("Shopify: full prices, their discounts together, a gift costs nothing", () => {
  const R = rulesFor("https://shopify.com/1/account/orders/2");
  const item = (qty, name, off, full, now) => [
    "Quantity",
    String(qty),
    name,
    `(-£${off})`,
    "Original price",
    `£${full}`,
    "Discounted price",
    `£${now}`,
  ];
  const r = readLineItems(
    [
      "Order #1",
      ...item(1, "Metal Mechs", "9.00", "45.00", "36.00"),
      ...item(1, "Sticker", "2.00", "2.00", "0.00"),
      "Order totals",
      "Total",
    ],
    R,
  );
  assert.deepEqual(
    r.items.map((i) => [i.name, i.price]),
    [
      ["Metal Mechs", 45],
      ["Sticker", 0],
    ],
  );
  assert.equal(r.discount, 9);
  assert.deepEqual(r.rest, ["Order #1", "Order totals", "Total"]);
});

test("your other orders on the page are left out once the order's products were found", () => {
  const row = (name, price, section) => ({ lines: [name, `${price},00 zł`], img: true, section });
  const o = readOrder({
    rows: [row("Barrage", 100, "Zamówienie"), row("Azul", 90, "Historia zamówień")],
    lines: ["Barrage", "100,00 zł"],
  });
  assert.deepEqual(
    o.items.map((i) => i.name),
    ["Barrage"],
  );
  // a shop that has the order itself under such a heading
  const only = readOrder({ rows: [row("Azul", 90, "Historia zamówień")], lines: ["Azul", "90,00 zł"] });
  assert.equal(only.items.length, 1);
});

test("delivery in another currency than the products: the products' is the order's, mixed currencies are on", () => {
  const order = readOrder({
    rows: [
      { lines: ["Pledge", "Wybrano: Boss Pledge (369 USD)"] },
      { lines: ["Wybrano: - (5) Wysyłka kurierem (30 zł)"] },
    ],
    lines: ["Wybrano: Boss Pledge (369 USD)", "Wysyłka: 30 zł"],
    url: "https://planszove.pl/form/1",
  });
  assert.equal(order.currency, "USD");
  const s = new Session({ cat: new Catalog({ items: [] }), order, href: "" });
  assert.deepEqual([s.mixed, s.o.shipCur, s.o.shipping], [true, "PLN", 30]);
});

const G = (id, name, names = {}, type = "game", baseIds = []) => ({
  id,
  name,
  names,
  type,
  inCollection: true,
  baseIds,
});
const ITEMS = [
  G("1", "A Feast for Odin", { pl: "Uczta dla Odyna" }),
  G("2", "Lord of Bones", { pl: "Władca kości" }),
  G("3", "The Taverns of Tiefenthal"),
  G("4", "Gothic: A Shadow's Quest"),
  G("5", "Too Many Bones"),
  G("6", "Too Many Bones: Undertow", {}, "expansion", ["5"]),
  G("7", "Too Many Bones: Unbreakable", {}, "expansion", ["5"]),
  G("8", "Too Many Bones: 40 Waves in Daelore", {}, "expansion", ["5"]),
];

test("a game's whole name in a line links it; a word they happen to share doesn't", () => {
  const guess = (n) => matchLine(n, ITEMS).baseGuess?.id;
  const coins = matchLine("125 Metalowych Monet do Gry Uczta Dla Odyna (1 cm)", ITEMS);
  assert.deepEqual([coins.baseGuess.id, coins.upgrade, coins.rest], ["1", true, "125 Metalowych Monet (1 cm)"]);
  assert.equal(guess("Kości Example - kostka k6 16mm"), undefined);
  assert.deepEqual(matchLine("Tree of the Damned", ITEMS).matches, []);
  const best = matchLine('Gothic - A Shadow´s Quest -- Deluxe "Old Camp Edition"', ITEMS).matches[0];
  assert.deepEqual([best.kind, best.id], ["bgg", "4"]);
});

test("a name with nothing left matches nothing", () => {
  assert.deepEqual(matchLine("(przedsprzedaż)", ITEMS).matches, []);
  assert.equal(matchLine("Gothic: Gra planszowa (przedsprzedaż)", ITEMS).matches[0].id, "4");
});

test("two things sold as one: offered as a split, its price in equal parts; short names only suggested", () => {
  const cat = new Catalog({ items: ITEMS, currency: "PLN" });
  const line = (name) => ({ name, qty: 1, price: 800, tax: 0, currency: "PLN" });
  const s = new Session({
    cat,
    order: { items: [line("Too Many Bones - Undertow + Unbreakable"), line("Azul + Extra")], summary: {} },
    href: "",
  });
  assert.equal(cat.partsOf(s.lines[1]), null);
  assert.equal(s.lines.length, 2); // nothing split by itself
  s.splitLine(0);
  assert.deepEqual(
    s.lines.slice(0, 2).map((l) => [l.choice, l.price]),
    [
      ["bgg:6", 400],
      ["bgg:7", 400],
    ],
  );
  const l = cat.lineFrom(line("TMB: 40 waves, nowe"));
  assert.equal(l.choice, "skip");
  assert.equal(cat.hintsOf(l)[0].value, "bgg:8");
});

test("an order saved before: names first, then a price only one line and one item have", () => {
  const url = "https://shop.pl/o/1";
  const bought = [
    { kind: "extra", id: "a", name: "metal credits", names: {}, url, price: 50 },
    { kind: "extra", id: "b", name: "Metal Coin Set", names: {}, url, price: 50 },
  ];
  const cat = new Catalog({ items: [], bought });
  const lines = ["Zupełnie inna nazwa", "Kingdom - Metal Coin Set"].map((name) =>
    cat.lineFrom({ name, qty: 1, price: 50, tax: 0, currency: "PLN" }),
  );
  cat.knownOrder(lines, url);
  assert.deepEqual(
    lines.map((l) => l.choice),
    ["extra:a", "extra:b"],
  );
});

test("a language by one name, however it's written", () => {
  assert.equal(variantName("🇬🇧 English"), "English");
  assert.equal(variantName("polski, Sundrop"), "Polish, Sundrop");
  assert.equal(variantName("Miniatures with Ink Wash"), "Miniatures with Ink Wash");
  assert.equal(languageInName("SETI: ulepszone komponenty ENG"), "English");
  assert.equal(languageInName("Nucleum (edycja polska)"), "Polish");
  assert.equal(languageInName("Nucleum (przedsprzedaż)"), "");
});

test("a heading left out can be taken back", () => {
  const here = ruleChange({ kind: "section", phrase: "polecane" }, "shop.pl");
  let rules = addToRules(addToRules({}, here), ruleChange({ kind: "section", phrase: "gratis" }));
  assert.deepEqual(skippedHeadings(rules, "shop.pl"), [
    { phrase: "polecane", everywhere: false },
    { phrase: "gratis", everywhere: true },
  ]);
  rules = applyRuleChange(rules, { forget: here });
  assert.deepEqual(skippedHeadings(rules, "shop.pl"), [{ phrase: "gratis", everywhere: true }]);
  assert.deepEqual(rules.sites["shop.pl"].hosts, here.sites["shop.pl"].hosts);
});
