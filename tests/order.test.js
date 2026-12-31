import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseMoney,
  parseDate,
  readOrder,
  allocate,
  cleanName,
  matchLine,
} from "../extension/features/orders/reader/index.js";

test("money and dates in shop formats", () => {
  assert.deepEqual(parseMoney("382,95 zł"), { amount: 382.95, currency: "PLN" });
  assert.deepEqual(parseMoney("Zapłacono: 234.94 zł"), { amount: 234.94, currency: "PLN" });
  assert.deepEqual(parseMoney("$1,234.50"), { amount: 1234.5, currency: "USD" });
  assert.deepEqual(parseMoney("1 234,56 zł"), { amount: 1234.56, currency: "PLN" });
  assert.deepEqual(parseMoney("+$23.00 (tax)"), { amount: 23, currency: "USD" });
  assert.equal(parseMoney("Quantity: 3"), null);
  assert.equal(parseDate("2023-02-04"), "2023-02-04");
  assert.equal(parseDate("Data złożenia: 21 sierpień 2025"), "2025-08-21");
  assert.equal(parseDate("03 luty 2026"), "2026-02-03");
  assert.equal(parseDate("3 lutego 2026"), "2026-02-03");
  assert.equal(parseDate("06 listopad 2026"), "2026-11-06");
  assert.equal(parseDate("March 4, 2024"), "2024-03-04");
  assert.equal(parseDate("04.02.2023"), "2023-02-04");
});

test("a table shop (status history, products with unit and final price, summary rows)", () => {
  const o = readOrder({
    rows: [
      { lines: ["Frostpunk: Gra planszowa (przedsprzedaż)", "1", "382,95 zł", "382,95 zł"] },
      { lines: ["Frostpunk: Pionierzy (przedsprzedaż)", "1", "76,95 zł", "76,95 zł"] },
      { lines: ["Frostpunk: Playing Mat Expansion (przedsprzedaż)", "1", "157,95 zł", "157,95 zł"] },
      { lines: ["Produkty", "617,85 zł"] },
      { lines: ["Rabat", "18,54 zł"] },
      { lines: ["Razem", "599,31 zł"] },
    ],
    lines: [
      "Data",
      "Wyświetlany",
      "2023-02-25",
      "Dostarczono",
      "2023-02-21",
      "Wysłane",
      "2023-02-04",
      "Płatność zaakceptowana (Tpay)",
      "Produkt",
      "Ilość",
      "Produkty",
      "617,85 zł",
      "Rabat",
      "18,54 zł",
      "Wysyłka i doręczenie",
      "Za darmo!",
      "Razem",
      "599,31 zł",
    ],
  });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.qty, i.price]),
    [
      ["Frostpunk: Gra planszowa (przedsprzedaż)", 1, 382.95],
      ["Frostpunk: Pionierzy (przedsprzedaż)", 1, 76.95],
      ["Frostpunk: Playing Mat Expansion (przedsprzedaż)", 1, 157.95],
    ],
  );
  assert.equal(o.summary.discount.amount, 18.54);
  assert.equal(o.summary.shipping.amount, 0);
  assert.equal(o.summary.total.amount, 599.31);
  assert.equal(o.date, "2023-02-04");
  assert.equal(o.currency, "PLN");
  // discount split over the three by what they cost
  const a = allocate(o.items, { discount: 18.54, shipping: 0, total: 599.31 });
  assert.deepEqual(
    a.map((x) => [x.price, x.discount, x.shipping]),
    [
      [382.95, 11.49, 0],
      [76.95, 2.31, 0],
      [157.95, 4.74, 0],
    ],
  );
});

test("a card shop (VAT included, labelled date, shipping split over the kept lines)", () => {
  const o = readOrder({
    rows: [
      {
        lines: [
          "Spirit Island: Pióra i Płomienie (dodatek)",
          "Czas wysyłki: 30 dni",
          "1 x szt.",
          "124,95 zł w tym 23% VAT",
        ],
        img: true,
      },
      {
        lines: ["Korona Starego Króla (gra planszowa)", "Czas wysyłki: 30 dni", "1 x szt.", "239,95 zł w tym 23% VAT"],
        img: true,
      },
      {
        lines: ["Seti - ulepszone komponenty ENG", "Czas wysyłki: 30 dni", "1 x szt.", "139,95 zł w tym 23% VAT"],
        img: true,
      },
      { lines: ["Produkty:", "504,85 zł"] },
      { lines: ["Dostawa:", "16,99 zł"] },
    ],
    lines: [
      "Numer zamówienia: XXXXX",
      "Status: Zamówienie wysłane",
      "Zapłacono: 521.84 zł",
      "Data złożenia: 03 luty 2026",
      "Zamówione produkty",
      "Podsumowanie",
      "Produkty:",
      "504,85 zł",
      "Dostawa:",
      "16,99 zł",
      "Suma: 521,84 zł z VAT",
    ],
  });
  assert.equal(o.items.length, 3);
  assert.equal(o.items[0].name, "Spirit Island: Pióra i Płomienie (dodatek)");
  assert.equal(o.items[0].tax, 0, '"w tym VAT" is included');
  assert.equal(o.date, "2026-02-03");
  assert.equal(o.summary.shipping.amount, 16.99);
  assert.equal(o.summary.total.amount, 521.84);
  // one line skipped: 16,99 zł shipping over the two kept
  const a = allocate(
    o.items.map((i, n) => ({ ...i, keep: n !== 2 })),
    { shipping: 16.99, total: 521.84 },
  );
  assert.deepEqual(
    a.map((x) => x && x.shipping),
    [8.5, 8.49, null],
    "16,99 zł split exactly",
  );
});

test("Gamefound: tax added on top goes into the price; shipping is total − items (its tax isn't in the summary)", () => {
  const o = readOrder({
    rows: [
      { lines: ["Cloud Storage Box", "$100.00", "+$23.00 (tax)", "Quantity: 1"] },
      { lines: ["Double-thick Health and Source Chips", "$15.00", "+$3.45 (tax)", "Quantity: 3"] },
      { lines: ["Harbinger Gameplay Bundle", "$110.00", "+$25.30 (tax)", "Quantity: 1", "show products (5)"] },
      { lines: ["Subtotal (net):", "$275.00"] },
      { lines: ["Shipping cost (net):", "$15.00"] },
      { lines: ["Tax (VAT):", "Poland", "$61.30"] },
      { lines: ["Total paid:", "$351.30"] },
    ],
    lines: [
      "Order summary",
      "Subtotal (net):",
      "$275.00",
      "Shipping cost (net):",
      "$15.00",
      "Tax (VAT):",
      "Poland",
      "$61.30",
      "Total paid:",
      "$351.30",
    ],
  });
  assert.deepEqual(
    o.items.map((i) => [i.qty, i.price, i.tax]),
    [
      [1, 100, 23],
      [3, 15, 3.45],
      [1, 110, 25.3],
    ],
  );
  assert.equal(o.currency, "USD");
  const a = allocate(o.items, { shipping: 15, total: 351.3 });
  // items with tax: 123 + 55.35 + 135.30 = 313.65; shipping with its tax = 351.30 − 313.65 = 37.65 -> 12.55 each
  assert.deepEqual(
    a.map((x) => [x.price, x.unit, x.qty, x.shipping]),
    [
      [123, 123, 1, 12.55],
      [55.35, 18.45, 3, 12.55],
      [135.3, 135.3, 1, 12.55],
    ],
  );
});

test("names: shop words go, matches in any language, upgrades and their game recognised", () => {
  assert.equal(cleanName("Frostpunk: Pionierzy (przedsprzedaż)"), "Frostpunk: Pionierzy");
  assert.equal(cleanName("Korona Starego Króla (gra planszowa)"), "Korona Starego Króla");
  assert.equal(cleanName("Seti - ulepszone komponenty ENG"), "Seti - ulepszone komponenty");
  const items = [
    { id: "1", name: "The Old King's Crown", type: "game", names: { pl: "Korona Starego Króla" } },
    {
      id: "2",
      name: "SETI: Search for Extraterrestrial Intelligence",
      type: "game",
      names: { pl: "SETI: Poszukiwania pozaziemskich cywilizacji" },
    },
    {
      id: "3",
      name: "SETI: Space Agencies",
      type: "expansion",
      names: { pl: "SETI: Poszukiwania pozaziemskich cywilizacji – Agencje kosmiczne" },
    },
  ];
  assert.equal(matchLine("Korona Starego Króla (gra planszowa)", items).matches[0].id, "1");
  assert.equal(
    matchLine("SETI: Poszukiwania pozaziemskich cywilizacji - Agencje kosmiczne (dodatek)", items).matches[0].id,
    "3",
  );
  const up = matchLine("Seti - ulepszone komponenty ENG", items);
  assert.equal(up.upgrade, true);
  assert.equal(up.baseGuess.id, "2");
  assert.equal(matchLine("Kingdom Come Deliverance - The Board Game - Metal Coin Set", items).upgrade, true);
});

test("the order's info box isn't a product; a name with \"szt.\" in it stays a name", () => {
  const o = readOrder({
    rows: [
      {
        lines: [
          "Numer zamówienia: 12345",
          "Status: Zamówienie wysłane",
          "Zapłacono: 175.88 zł",
          "Data złożenia: 21 sierpień 2025",
        ],
      },
      { lines: ["Koszulki 63.5x88 (100 szt.)", "Czas wysyłki: 1 dzień", "1 x szt.", "18,99 zł w tym 23% VAT"] },
      { lines: ["Produkty:158,89 zł"] },
      { lines: ["Dostawa:16,99 zł"] },
    ],
    lines: [
      "Zapłacono: 175.88 zł",
      "Data złożenia: 21 sierpień 2025",
      "Produkty:158,89 zł",
      "Dostawa:16,99 zł",
      "Suma: 175,88 zł z VAT",
    ],
  });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.qty, i.price]),
    [["Koszulki 63.5x88 (100 szt.)", 1, 18.99]],
  );
  assert.equal(o.summary.shipping.amount, 16.99);
  assert.equal(o.summary.total.amount, 175.88);
  assert.equal(o.date, "2025-08-21");
});

test("Gamefound pledge: no recommendations, no subtotal row, names from the title line, shipping from the total", () => {
  const o = readOrder({
    rows: [
      { lines: ["Brass: Pittsburgh", "$276.75"], section: "" }, // the pledge's subtotal under the project's name
      {
        lines: [
          "Iron Coins 100",
          "$100.00",
          "+$23.00 (tax)",
          "Quantity: 1",
          "(1) I'll use the cash carriage in my Collector's Edition (I don't need a storage box)",
        ],
        section: "Your pledge",
      },
      {
        lines: [
          "POLISH Localized Edition of Brass: Pittsburgh Collector's Edition",
          "$125.00",
          "+$28.75 (tax)",
          "Quantity: 1",
        ],
        section: "Your pledge",
      },
      { lines: ["Artfolio", "$0.00", "+$0.00 (tax)", "Quantity: 1"], section: "Items added on 06/07/2026 20:13" },
      { lines: ["Iron Clays 100", "$60.00"], section: "Other users added" },
      {
        lines: ["Brass: Birmingham Collector's Edition", "$125.00", "$150.00", "lowest price in last 30 days: $125.00"],
        section: "Other users added",
      },
      { lines: ["Subtotal (net):", "$225.00"] },
      { lines: ["Shipping cost (net):", "$29.00"] },
      { lines: ["Total paid:", "$312.42"] },
    ],
    lines: [
      "Order summary",
      "Subtotal (net):",
      "$225.00",
      "Shipping cost (net):",
      "$29.00",
      "Tax (VAT):",
      "Poland",
      "$58.42",
      "Total paid:",
      "$312.42",
    ],
  });
  assert.deepEqual(
    o.items.map((i) => i.name),
    ["Iron Coins 100", "POLISH Localized Edition of Brass: Pittsburgh Collector's Edition", "Artfolio"],
  );
  // Artfolio skipped; shipping with its tax = 312.42 − 123 − 153.75 = 35.67, split over the two kept
  const a = allocate(
    o.items.map((i) => ({ ...i, keep: i.name !== "Artfolio" })),
    { shipping: 29, total: 312.42 },
  );
  assert.deepEqual(
    a.map((x) => x && [x.price, x.shipping]),
    [[123, 17.84], [153.75, 17.83], null],
  );
});

test("a Gamefound bundle line is marked as a bundle", () => {
  const o = readOrder({
    rows: [{ lines: ["Gilgamesh Pledge", "€259.00", "+€59.57 (tax)", "Quantity: 1", "^hide products (8)"] }],
    lines: [],
  });
  assert.equal(o.items[0].bundle, true);
  assert.equal(o.items[0].price, 259);
  assert.equal(o.items[0].tax, 59.57);
});

test("a one-letter word must match as a word: Zestaw C finds Zestaw C, not Zestaw A", () => {
  const items = ["A", "B", "C", "D"].map((x) => ({
    id: x,
    name: `Barrage: Executive Officer Promo ${x}`,
    type: "expansion",
    names: { pl: `Barrage: Dyrektorzy Wykonawczy Zestaw ${x}` },
  }));
  assert.equal(matchLine("Barrage: Dyrektor Wykonawczy Zestaw C (PL)", items).matches[0].id, "C");
  assert.equal(matchLine("Barrage: Dyrektorzy Wykonawczy Zestaw B (PL)", items).matches[0].id, "B");
  assert.equal(matchLine("Barrage: Dyrektor Wykonawczy Zestaw D (PL)", items).matches[0].id, "D");
});

test("a bundle's products: inside its block or as cards without a price after it", () => {
  const names = [
    "The Elder Scrolls: Betrayal of the Second Era - Base Game",
    "The Elder Scrolls: BoTSE Valenwood Content Add-on",
    "The Elder Scrolls: BoTSE Premium Health",
  ];
  // inside the block (the reader used to drop such a long block)
  const inside = readOrder({
    rows: [
      {
        lines: [
          "All-In Bundle",
          "$400.00",
          "+$92.00 (tax)",
          "Quantity: 1",
          "^hide products (9)",
          names[0],
          "Quantity: 1",
          "English",
          names[1],
          "Quantity: 1",
          "English",
          names[2],
          "Quantity: 1",
        ],
      },
    ],
    lines: [],
  });
  assert.equal(inside.items.length, 1);
  assert.equal(inside.items[0].name, "All-In Bundle");
  assert.equal(inside.items[0].price, 400);
  assert.deepEqual(inside.items[0].members, names);
  // as separate cards
  const cards = readOrder({
    rows: [
      { lines: ["All-In Bundle", "$400.00", "+$92.00 (tax)", "Quantity: 1", "^hide products (9)"] },
      ...names.map((n) => ({ lines: [n, "Quantity: 1", "English"], member: true })),
    ],
    lines: [],
  });
  assert.deepEqual(cards.items[0].members, names);
});

test("the bundle toggle outside the price's block marks the line before it", () => {
  const o = readOrder({
    rows: [
      { lines: ["All-In Bundle", "$400.00", "+$92.00 (tax)", "Quantity: 1"] },
      { lines: ["^hide products (2)"], mark: true },
      { lines: ["Puerto Rico - Base Game", "Quantity: 1"], member: true },
      { lines: ["Puerto Rico: Premium Coins", "Quantity: 1"], member: true },
    ],
    lines: [],
  });
  assert.equal(o.items[0].bundle, true);
  assert.deepEqual(o.items[0].members, ["Puerto Rico - Base Game", "Puerto Rico: Premium Coins"]);
});

test("amounts of 1000+ without a thousands space, and a Vinted order", () => {
  assert.equal(parseMoney("1837,00 zł").amount, 1837);
  assert.equal(parseMoney("1800,00 zł").amount, 1800);
  assert.equal(parseMoney("1 837,00 zł").amount, 1837);
  assert.equal(parseMoney("$1,837.00").amount, 1837);
  assert.equal(parseMoney("12,00 zł").amount, 12);
  const lines = [
    "Dostępne punkty: 0 pkt.",
    "ID zamówienia: A1B2C3D4E5",
    "Euthia Kickstarter All in PLedge",
    "1800,00 zł",
    "Paczka odebrana",
    "Mamy nadzieję, że podoba Ci się Twój nowy przedmiot!",
    "Zamówione 11 Mar, 2024",
    "Poczta",
    "Dostawa",
    "Poczta Polska",
    "Płatność",
    "Metoda płatności",
    "BLIK lub przelew bankowy",
    "Przedmiot",
    "1800,00 zł",
    "Dostawa",
    "12,00 zł",
    "Pakiet Ochronny",
    "25,00 zł",
    "Razem",
    "1837,00 zł",
  ];
  const o = readOrder({
    rows: [
      { lines: ["Dostępne punkty: 0 pkt.", "Saldo: 0,00 zł"] },
      { lines: lines.slice(1, 8) },
      { lines: ["Przedmiot", "1800,00 zł"] },
      { lines: ["Pakiet Ochronny", "25,00 zł"] },
    ],
    lines,
  });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.price]),
    [["Euthia Kickstarter All in PLedge", 1800]],
  );
  assert.equal(o.date, "2024-03-11");
  assert.equal(o.summary.total.amount, 1837);
  assert.equal(o.summary.fee.amount, 25);
  const a = allocate([{ price: 1800, qty: 1 }], {
    shipping: o.summary.shipping.amount,
    fee: o.summary.fee.amount,
    total: o.summary.total.amount,
  });
  assert.equal(a[0].price + a[0].shipping, 1837);
});

test("Allegro: one block with the date, seller, buttons, delivery and total; crossed-out shipping", () => {
  const block = [
    "6 mar 2026, 19:19",
    "Od Planszomaniak",
    "Informacje pozakupowe",
    "Zaginiona wyspa Arnak Przywódcy ekspedycji dodatek",
    "1 × 84,50 zł",
    "84,50 zł",
    "DO KOSZYKA",
    "KUP TERAZ",
    "Dostawa z",
    "SMART",
    "14,99 zł 0,00 zł",
    "Allegro One Kurier - dostawa jutro",
    "Razem",
    "84,50 zł",
    "Zakup bez faktury",
    "ROZWIŃ SZCZEGÓŁY ZAKUPU",
  ];
  const lines = ["Szczegóły zakupu", "PRZEJDŹ DO LISTY ZAKUPÓW", "Przesyłka odebrana", "OCEŃ PRODUKT", ...block];
  for (const rows of [
    [{ lines: block }],
    [
      { lines: block.slice(0, 8) },
      { lines: ["Dostawa z", "SMART", "14,99 zł 0,00 zł"] },
      { lines: ["Razem", "84,50 zł"] },
    ],
  ]) {
    const o = readOrder({ rows, lines });
    assert.deepEqual(
      o.items.map((i) => [i.name, i.qty, i.price]),
      [["Zaginiona wyspa Arnak Przywódcy ekspedycji dodatek", 1, 84.5]],
    );
    assert.equal(o.date, "2026-03-06");
    assert.equal(o.summary.total.amount, 84.5);
    assert.equal(o.summary.shipping?.amount ?? 0, 0);
    assert.equal(
      allocate(o.items, { shipping: o.summary.shipping?.amount ?? null, total: o.summary.total.amount })[0].shipping,
      0,
    );
  }
});

test("Allegro: the seller's link on its own line after 'Od' isn't the name; 'dodatek' is dropped", () => {
  const block = [
    "6 mar 2026, 19:19",
    "Od",
    "Planszomaniak",
    "Informacje pozakupowe",
    "Zaginiona wyspa Arnak Przywódcy ekspedycji",
    "dodatek",
    "1 × 84,50 zł",
    "84,50 zł",
    "DO KOSZYKA",
    "KUP TERAZ",
    "Dostawa z",
    "14,99 zł",
    "0,00 zł",
    "Razem",
    "84,50 zł",
  ];
  const o = readOrder({ rows: [{ lines: block }], lines: block });
  assert.equal(o.items.length, 1);
  assert.equal(o.items[0].name, "Zaginiona wyspa Arnak Przywódcy ekspedycji");
  assert.equal(
    cleanName("Zaginiona wyspa Arnak Przywódcy ekspedycji dodatek"),
    "Zaginiona wyspa Arnak Przywódcy ekspedycji",
  );
});

test("a crossed-out shipping on the label's line: the last amount counts", () => {
  const lines = ["Gra", "84,50 zł", "Dostawa z SMART 14,99 zł 0,00 zł", "Razem 84,50 zł"];
  const o = readOrder({ rows: [{ lines: ["Gra", "84,50 zł"] }], lines });
  assert.equal(o.summary.shipping.amount, 0);
  // and a free delivery shown only crossed out: the products make the total, so no shipping
  const o2 = readOrder({
    rows: [{ lines: ["Gra", "84,50 zł"] }],
    lines: ["Gra", "84,50 zł", "Dostawa", "14,99 zł", "Razem", "84,50 zł"],
  });
  assert.equal(o2.summary.shipping.amount, 0);
});

test("Gamefound: a lone item under its 'ITEMS ADDED ON' heading is read (the heading isn't an 'Items:' summary line)", () => {
  const rows = [
    { lines: ["Alloy Tracker and Chip Set", "$8.00", "+$1.84 (tax)", "Quantity: 1"] },
    {
      lines: [
        "ITEMS ADDED ON 09/10/2024 00:17",
        "20 Stronghold: 20-Deck Storage Box (incl. one 20 Strong: Go Single-Deck Storage)",
        "$55.00",
        "+$12.65 (tax)",
        "Quantity: 1",
      ],
    },
  ];
  const o = readOrder({ rows, lines: rows.flatMap((r) => r.lines) });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.price, i.tax]),
    [
      ["Alloy Tracker and Chip Set", 8, 1.84],
      ["20 Stronghold: 20-Deck Storage Box (incl. one 20 Strong: Go Single-Deck Storage)", 55, 12.65],
    ],
  );
});

test("Polish short months: 'Zamówione 3 Sty, 2024' (OLX)", () => {
  assert.equal(parseDate("Zamówione 3 Sty, 2024"), "2024-01-03");
  assert.equal(parseDate("14 Paź 2023"), "2023-10-14");
  assert.equal(parseDate("2 Wrz, 2025"), "2025-09-02");
  assert.equal(parseDate("5 Lis 2024"), "2024-11-05");
  assert.equal(parseDate("21 sierpień 2025"), "2025-08-21");
  const lines = [
    "ID zamówienia: XXXXXXXXXX",
    "Dominant Species Władcy Ziemi Phalanx Stan Idealny",
    "210,00 zł",
    "Paczka odebrana",
    "Zamówione 3 Sty, 2024",
    "Przedmiot",
    "210,00 zł",
    "Razem",
    "224,30 zł",
  ];
  assert.equal(readOrder({ rows: [{ lines: lines.slice(1, 3) }], lines }).date, "2024-01-03");
});

test("Kickstarter: 'Add-ons', 'Pledged amount' and 'Paid with … on 02/18/2025' are the summary, not products", () => {
  const pairs = [
    ["Barrage: The China Challenge", "€26.00"],
    ["China Board Extensions Dual Layer", "€1.00"],
    ["Add-ons", "€27.00"],
    ["Shipping", "€10.00"],
    ["Pledged amount", "€37.00"],
    ["Paid with Credit Card on 02/18/2025", "€37.00"],
  ];
  const o = readOrder({ rows: pairs.map((l) => ({ lines: l })), lines: pairs.flat() });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.price]),
    [
      ["Barrage: The China Challenge", 26],
      ["China Board Extensions Dual Layer", 1],
    ],
  );
  assert.equal(o.summary.total.amount, 37);
  assert.equal(o.summary.shipping.amount, 10);
  assert.equal(parseDate("Paid with Credit Card on 02/18/2025"), "2025-02-18");
  assert.equal(parseDate("04.02.2023"), "2023-02-04");
});

test("BackerKit: 'Paid with Credit Card on 02/18/26' is the order date (two-digit year, month first)", () => {
  assert.equal(parseDate("Paid with Credit Card on 02/18/26"), "2026-02-18");
  assert.equal(parseDate("04.02.23"), "2023-02-04");
  assert.equal(parseDate("€26.00"), null);
  const lines = [
    "CART",
    "Barrage: The China Challenge",
    "QTY: 1",
    "€26.00",
    "BALANCE",
    "Add-ons",
    "€27.00",
    "Shipping Total",
    "€10.00",
    "Pledged amount",
    "(€0.00)",
    "Paid with Credit Card on 02/18/26",
    "(€37.00)",
    "Credit Remaining",
    "€0.00",
  ];
  const o = readOrder({ rows: [{ lines: lines.slice(1, 4) }], lines });
  assert.equal(o.date, "2026-02-18");
  assert.equal(o.summary.total.amount, 37);
});

test("text pasted from an invoice (a PDF) reads like a page: one-line rows, quantity, shipping, total, date", async () => {
  const { textSnapshot, rulesFor } = await import("../extension/features/orders/reader/index.js");
  const text = [
    "Faktura VAT nr FV/123/2026",
    "Data sprzedaży: 11.03.2026",
    "Lp. Nazwa Ilość Cena brutto Wartość brutto",
    "1 Quacks: All-in Edition gra planszowa 1 szt. 122,99 zł 122,99 zł",
    "2 Wsiąść do Pociągu: Europa 2 szt. 74,95 zł 149,90 zł",
    "Dostawa 14,99 zł",
    "Razem do zapłaty: 287,88 zł",
  ].join("\n");
  const R = rulesFor("");
  const o = readOrder(textSnapshot(text, R), { rules: R });
  assert.deepEqual(
    o.items.map((i) => [i.name, i.qty, i.price]),
    [
      ["Quacks: All-in Edition gra planszowa", 1, 122.99],
      ["Wsiąść do Pociągu: Europa", 2, 74.95],
    ],
  );
  assert.deepEqual([o.summary.shipping.amount, o.summary.total.amount, o.date], [14.99, 287.88, "2026-03-11"]);
});
