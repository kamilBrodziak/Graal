// Saved order pages (tests/orders/pages) are real pages: no personal details may stay in them. Names, addresses,
// phone numbers, emails and order codes are removed by hand when a page is added; this catches what slips through.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pages, page } from "./golden.mjs";
import { PERSONAL as PATTERNS, personalIn, redactLines } from "../../extension/core/privacy.js";

test("saved order pages have no personal details", () => {
  const found = [];
  for (const name of pages()) {
    const p = page(name);
    const texts = [...(p.lines || []), ...(p.rows || []).flatMap((r) => r.lines || []), p.url || "", p.title || ""];
    for (const t of texts)
      for (const [what, re] of PATTERNS)
        if (re.test(String(t))) found.push(`${name}: ${what} in "${String(t).slice(0, 80)}"`);
  }
  assert.deepEqual(found, []);
});

test("order numbers, account ids, card digits, tracking and invoice numbers count as personal; placeholders don't", () => {
  const caught = [
    "Numer zamówienia: 12345",
    "Szczegóły zamówienia (id: 123456)",
    "Zamówienie nr 654321",
    "ID zamówienia: A1B2C3D4E5",
    "Pledge ID: 1234567X",
    "Order #12345",
    "id: 1234567890",
    "**** **** **** 1234",
    "Przesyłka: 123456789012345678901234",
    "Number\tCC123456789DE",
    "ABC-EU/2020/01/01",
    "FS 1234567/ABC/2020",
    "Pocztowy PL12 3456 7890 1234 5678 9012 3456",
    "12345678901234567890123456",
  ];
  assert.deepEqual(
    caught.filter((t) => !personalIn(t).length),
    [],
  );
  const fine = [
    "Numer zamówienia: XXXXX",
    "Pledge ID: XXXXXXXX",
    "**** **** **** XXXX",
    "Order #XXXXX",
    "Faktura VAT nr FV/1/2026",
    "SLOYCA Koszulki Standard CCG (63,5x88mm) 100 szt.",
    "Razem 331,22 zł",
    "2024-10-28\tWysłane",
    "Pocztowy PL00 0000 0000 0000 0000 0000 0000",
  ];
  assert.deepEqual(
    fine.filter((t) => personalIn(t).length),
    [],
  );
});

test("in a practice page an order or tracking number is masked, the rest of its line kept", () => {
  assert.deepEqual(
    redactLines([
      "Numer zamówienia 123456 - złożonego dnia 2024-11-16",
      "Przesyłka: 987654321098765432109876 (wysłana: 3 listopada 2026)",
      "**** **** **** 1234",
      "Tel. 600 123 456",
    ]),
    [
      "Numer zamówienia XXXXXX - złożonego dnia 2024-11-16",
      "Przesyłka: XXXXXXXXXXXXXXXXXXXXXXXX (wysłana: 3 listopada 2026)",
      "**** **** **** XXXX",
    ],
  );
});
