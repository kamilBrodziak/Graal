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
];

/** What in `text` looks personal: the kinds found. */
export const personalIn = (text) => PERSONAL.filter(([, re]) => re.test(String(text))).map(([what]) => what);

// a block of address lines starts with one of these and ends at the next empty-ish heading
const ADDRESS_START =
  /^(adres( dostawy| do faktury| rozliczeniowy)?|dane (do faktury|odbiorcy|kupującego)|shipping address|billing address|dispatch to|ship to|delivery address|odbiorca|kupujący|buyer)\b/i;

/**
 * Page lines without personal details: lines that look personal go, and so do the (up to 6) lines after an
 * address heading – the heading itself stays (it's how the reader knows where the address was).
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
    if (personalIn(l).length) continue;
    out.push(l);
  }
  return out;
}
