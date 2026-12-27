// Real order pages (tests/orders/pages, read in the user's Chrome on 2026-11-29 / 30, personal details removed):
// what each shop taught the reader. golden.test.js checks every page as a whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readOrder, cleanName } from "../../extension/features/orders/reader/index.js";
import { page } from "./golden.mjs";
import { compareOrder } from "../../extension/features/orders/recheck.js";

const read = (name) => readOrder(page(name));

test("Shoper shops (Portal, mepel): 'Zapłacono' is the total, not 'Do zapłaty: 0,00'; 'Koszt dostawy' is shipping; '2 szt.' a quantity; the mini cart isn't a product", () => {
  const p = read("portalgames");
  assert.equal(p.summary.total.amount, 352.5);
  assert.ok(!p.items.some((i) => /koszt dostawy|koszyk/i.test(i.name)));
  const m = read("mepel");
  assert.equal(m.summary.shipping.amount, 16);
  assert.ok(!m.items.some((i) => /koszyk/i.test(i.name)));
  assert.equal(m.items.find((i) => /Kapsle/.test(i.name)).qty, 2);
});

test("Gamefound: a line's price with Quantity: 2 is its total; recommendations past the first are skipped; installments aren't products; a free gift doesn't drop the bundle with the pledge's total; the project is the page title's", () => {
  const q = read("gamefound-2023-qty");
  assert.deepEqual(
    q.items.filter((i) => /Upgraded Tokens/.test(i.name)).map((i) => [i.qty, i.price]),
    [[2, 20]],
  );
  const b = read("gamefound-brass");
  assert.ok(!b.items.some((i) => /Iron Coins 200|Iron Clays/.test(i.name)), b.items.map((i) => i.name).join(" | "));
  const g = read("gamefound-installments");
  assert.equal(g.summary.total.amount, 154.98);
  assert.ok(!g.items.some((i) => /amount to pay|remaining/i.test(i.name)));
  assert.ok(!read("gamefound-closed").items.some((i) => /does not accept/i.test(i.name)));
  const f = read("gamefound-free-gift");
  assert.deepEqual(
    f.items.map((i) => [i.name, i.members?.length ?? 0]),
    [
      ["All-in Bundle", 12],
      ["Free Gift: Loot of Future Past Promo Pack", 0],
    ],
  );
  assert.equal(f.project, "Too Little Time");
  const a = read("gamefound-addons");
  assert.equal(a.project, "The Elder Scrolls: Betrayal of the Second Era");
  assert.deepEqual(
    a.items.map((i) => [i.qty, i.price]),
    [
      [1, 400],
      [1, 35],
      [1, 40],
      [3, 15],
    ],
  );
  assert.equal(b.project, null); // a page without its title: no project
});

test("eBay's '1 item' is a subtotal; Shopify's product isn't 'Order summary' and its total sits past a 'PLN' line; taniaksiazka's only product gets the subtotal", () => {
  assert.equal(read("ebay").items.length, 1);
  const s = read("shopify");
  assert.equal(s.items[0].name, "Too Many Bones: Trover");
  assert.equal(s.summary.total.amount, 177.79);
  const t = read("taniaksiazka");
  assert.deepEqual(
    t.items.map((i) => [i.price, i.qty]),
    [[540.71, 1]],
  );
  assert.equal(t.summary.total.amount, 513.67);
});

test("recheck: saved items paired by name (any language) or price; missing dates and price differences found", () => {
  const o = read("olx");
  const r = compareOrder(o, [
    {
      kind: "bgg",
      id: "1",
      name: "Dominant Species",
      names: { pl: "Dominant Species: Władcy Ziemi" },
      price: 210,
      date: "",
    },
  ]);
  assert.equal(r.pairs.length, 1);
  assert.equal(r.missingDates.length, 1);
  assert.equal(r.date, "2024-01-03");
  const q = compareOrder(read("gamefound-2023-qty"), [
    { kind: "extra", id: "x", name: "Upgraded Tokens (acrylic)", price: 80, date: "2023-01-03" },
  ]);
  assert.equal(q.pairs[0].priceDiff, 40);
});

test("Amazon (.pl, .co.uk): the card's price is read with its title; 'Darmowa dostawa: -35,00' is a discount; 'Łączna kwota' / 'Suma bez VAT' / 'Postage & Packing'; titles cleaned", async () => {
  // the carousels under the order ("Kontynuuj ostatnie zakupy", "Zainspirowane Twoją historią przeglądania"…) aren't products
  for (const k of ["amazon-pl", "amazon-pl-free-delivery", "amazon-pl-rebel", "amazon-uk"])
    assert.equal(read(k).items.filter((i) => !i.skip).length, 1, k);
  const a = read("amazon-pl");
  assert.deepEqual(
    [a.items.filter((i) => !i.skip).length, a.items[0].price, a.summary.total.amount, a.summary.subtotal.label, a.date],
    [1, 237.09, 237.09, "Suma bez VAT:", "2023-07-25"],
  );
  assert.ok(
    !a.summary.shipping.crossed && a.summary.shipping.label === "Pakowanie i wysyłka:",
    "a carousel's delivery line isn't the shipping",
  );
  const f = read("amazon-pl-free-delivery");
  assert.deepEqual(
    [
      f.items.filter((i) => !i.skip).length,
      f.summary.discount.amount,
      f.summary.total.amount,
      f.summary.shipping.amount,
    ],
    [1, 35, 108.01, 0],
  );
  const u = read("amazon-uk");
  assert.deepEqual([u.summary.shipping.amount, u.summary.total.amount, u.currency], [4.88, 21.08, "GBP"]);
  assert.equal(cleanName(a.items[0].name), "Era: Medieval Age");
  assert.equal(cleanName(u.items[0].name), "Era: Medieval Age");
  assert.equal(
    cleanName("Rebel Gra planszowa 7 Cudów Świata: Pojedynek - Agora dodatek"),
    "7 Cudów Świata: Pojedynek - Agora",
  );
  assert.equal(cleanName("Gra planszowa Zamki Burgundii: Big Box"), "Zamki Burgundii: Big Box");
  // a title that only looks like a list stays whole
  assert.equal(cleanName("Mice and Mystics, Heart of Glorm"), "Mice and Mystics, Heart of Glorm");
});

test("recheck: why an order page couldn't be read – a sign-in page, a moved link, a gone page", async () => {
  const { unreadableReason } = await import("../../extension/features/orders/recheck.js");
  const u = "https://www.rebel.pl/account/orders/archive-show?no=1";
  assert.equal(unreadableReason({ lines: ["Zaloguj się", "E-mail", "Hasło"] }, u, u).kind, "signin");
  assert.equal(unreadableReason({ lines: [] }, u, "https://www.rebel.pl/login?back=x").kind, "signin");
  const bk = "https://barrage.backerkit.com/surveys/abc";
  assert.equal(
    unreadableReason({ lines: ["Barrage", "Pledge Manager"] }, bk, "https://www.backerkit.com/c/projects/barrage").kind,
    "moved",
  );
  assert.equal(unreadableReason({ lines: ["404", "Nie znaleziono strony"] }, u, u).kind, "gone");
});
