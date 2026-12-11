// @ts-check
// Personal details in page text: what never leaves a page in a saved reading (features/orders/capture/teach.js
// practice pages) and what tests/orders/privacy.test.js checks the saved test pages for.

/** @type {[string, RegExp][]} */
export const PERSONAL = [
  ["an email", /[\w.+-]+@[\w-]+\.[\w.-]+/],
  ["a phone number", /(?:\+48[\s-]?)?(?<![\d.,])\d{3}[\s-]\d{3}[\s-]\d{3}(?![\d.,])/],
  ["a Polish postcode", /(?<![\d-])\d{2}-\d{3}(?![\d-])/],
  ["a street", /(?<!\p{L})(ul\.|ulica|al\.|aleja|os\.|street|road|ave\.|avenue)\s+\p{Lu}/u],
  [
    "an address heading with a name",
    /^(adres (dostawy|do faktury|rozliczeniowy)|shipping address|billing address|dispatch to|ship to)\s*\S/i,
  ],
  ["an order code", /(?:orderCode=|order(?: no\.?| number| #)\s*:?\s*)[A-Z0-9-]{6,}/i],
  ["a greeting with a name", /^(cześć|witaj|hello|hi|odbiorca|recipient|deliver to)\b[,:]?\s+\p{Lu}/iu],
  // a shop's order number, a pledge's id ("Numer zamówienia: 12345", "Pledge ID: 1234567X"; placeholders have no digit)
  [
    "an order number",
    /(numer zamówienia|nr zamówienia|zamówienie nr|id zamówienia|order\s*(?:id|#)|pledge id|\(id:)\s*:?\s*#?(?=[A-Z-]*\d)[A-Z0-9-]{4,}/iu,
  ],
  ["an account id", /^id:\s*\d{5,}\s*$/i],
  ["a card's last digits", /(?:\*{4}[\s-]?){3}\d{4}|(?:ending in|kończąca się na|końcówka)\s*\d{4}\b/iu],
  // InPost / OLX parcel numbers (18+ digits), UPU ones ("CC123456789DE")
  ["a tracking number", /(?<![\d.,])\d{18,}(?![\d.,])|\b[A-Z]{2}\d{9}[A-Z]{2}\b/],
  ["an invoice number", /\b[A-Z]{2,4}(?:-[A-Z]{2,4})*\/\d{4}\/\d{2}\/\d{2,}|\bF[A-Z]{1,2}\s\d{5,}\//],
  // an IBAN ("PL12 3456 7890 1234 5678 9012 3456") or a bare Polish account number (26 digits, in groups or not);
  // all zeros is the placeholder
  ["a bank account", /\b(?:[A-Z]{2})?\d{2}(?:\s?\d{4}){6}\b(?<!\b(?:[A-Z]{2})?00(?:\s?0000){6})/],
];

/** What in `text` looks personal: the kinds found. */
export const personalIn = (text) => PERSONAL.filter(([, re]) => re.test(String(text))).map(([what]) => what);

// numbers that say nothing but themselves: masked in the line ("Numer zamówienia XXXXXX – złożonego dnia
// 2024-11-16" keeps its date), not the whole line dropped
const MASKED = new Set([
  "an order number",
  "an account id",
  "a card's last digits",
  "a tracking number",
  "an invoice number",
]);
const masked = (line) =>
  PERSONAL.filter(([what]) => MASKED.has(what)).reduce(
    (l, [, re]) =>
      l.replace(new RegExp(re.source, `${re.flags}g`), (m) =>
        m.replace(/[A-Za-z0-9]*\d[A-Za-z0-9]*/g, (v) => "X".repeat(v.length)),
      ),
    line,
  );

// a block of address lines starts with one of these and ends at the next empty-ish heading
const ADDRESS_START =
  /^(adres( dostawy| do faktury| rozliczeniowy)?|dane (do faktury|odbiorcy|kupującego)|shipping address|billing address|dispatch to|ship to|delivery address|odbiorca|kupujący|buyer)\b/i;

/**
 * Page lines without personal details: lines that look personal go (an order, tracking or invoice number, card
 * digits: only they are masked with X), and so do the (up to 6) lines after an address heading – the heading itself
 * stays (it's how the reader knows where the address was).
 */
export function redactLines(lines) {
  const out = [];
  let skip = 0;
  for (const raw of lines || []) {
    const l = String(raw);
    if (ADDRESS_START.test(l.trim())) {
      out.push(l.trim().split(/[:\n]/)[0]);
      skip = 6;
      continue;
    }
    // the address ends at an amount or at the next label ("Produkty:")
    if (skip > 0 && !/\d[\d\s.,]*\s?(zł|pln|€|\$|£|eur|usd|gbp)/i.test(l) && !/:\s*$/.test(l.trim())) {
      skip--;
      continue;
    }
    skip = 0;
    const kinds = personalIn(l);
    if (!kinds.length) out.push(l);
    else if (kinds.every((k) => MASKED.has(k))) out.push(masked(l));
  }
  return out;
}
