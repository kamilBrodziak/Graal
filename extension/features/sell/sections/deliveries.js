// @ts-check
// Section templates · the sell offer and list post templates from before carriers were in Settings › Delivery (the app's
// start-up, once: state.js). Their "InPost parcel locker" and "Courier" lines, each a tick and a price typed on every
// offer, become one line repeated for the carriers you use ({{deliveries}}); what an offer ticked or priced moves to
// its `delivery` (../delivery.js), and a name you had worded yourself becomes the carrier's. Personal pickup stays.
import { BASE } from "../../../core/lang.js";
import { parseAmount } from "../offers.js";

/** The old methods' inputs, the carrier each one becomes and the words the template came with. */
const METHODS = [
  { input: "delivery_inpost", carrier: "inpostLocker", words: { en: "InPost parcel locker", pl: "Paczkomat InPost" } },
  { input: "delivery_courier", carrier: "inpostCourier", words: { en: "Courier", pl: "Kurier" } },
];
const GONE = METHODS.flatMap((m) => [m.input, `${m.input}_price`]);

export const METHODS_LINE =
  "[each=deliveries as=method][list][*]{{method.name}}[if=method.price] – {{method.price}}[/if][/list][/each]";

/** What a portal that handles delivery itself gets instead of the carriers: without it only the personal pickup shows. @type {Record<string, string>} */
const BY_PORTAL = {
  en: "Shipping – options and prices are in the listing",
  pl: "Wysyłka – opcje i ceny podane w ofercie",
};

/** Whether a template still has the methods as ticks. @param {any} template */
export const needsDeliveries = (template) =>
  !!template?.inputs?.some((/** @type {any} */ i) => METHODS.some((m) => m.input === i.id));

/** A section's text with the methods' lines as one repeated line: a list of its own, shown as one with the items around it. @param {string} text @param {string} [lang] its language ("": not known, so no line for a portal handling delivery) */
export function deliveriesText(text, lang = BASE) {
  if (typeof text !== "string" || !GONE.some((id) => text.includes(id))) return text;
  /** @type {string[]} */
  const out = [];
  let there = false;
  for (const line of text.split("\n")) {
    if (!GONE.some((id) => line.includes(id))) {
      out.push(line);
      continue;
    }
    if (there) continue;
    there = true;
    if (out[out.length - 1]?.trim() === "[list]") out.splice(-1, 0, METHODS_LINE);
    else out.push("[/list]", METHODS_LINE, "[list]");
  }
  const said = BY_PORTAL[lang];
  if (said && !out.some((l) => l.startsWith("[*][if=controlled]"))) {
    const line = `[*][if=controlled]${said}[/if]`;
    const end = out.lastIndexOf("[/list]");
    if (end > out.indexOf(METHODS_LINE)) out.splice(end, 0, line);
    else out.push("[list]", line, "[/list]");
  }
  return out.join("\n");
}

/** Every version of a section's text (a template's section, or an offer's own). @param {any} sec */
function versions(sec) {
  if (!sec) return;
  if (sec.text !== undefined) sec.text = deliveriesText(sec.text);
  for (const [lang, text] of Object.entries(sec.langs || {})) sec.langs[lang] = deliveriesText(text, lang);
  for (const [portal, text] of Object.entries(sec.variants || {})) sec.variants[portal] = deliveriesText(text, "");
}

/** The words a method's line had without its price, or "". @param {string} text @param {string} input */
const wordsOf = (text, input) =>
  (
    String(text || "")
      .split("\n")
      .find((l) => l.includes(`[if=${input}]`)) || ""
  )
    .match(/\[else\]([^[\]{}]*)\[\/if\]/)?.[1]
    .trim() || "";

/**
 * The templates, the offers and your carriers (the config folder's delivery.json) changed, in place.
 * @param {any[]} templates the sell offer's, then the list post's @param {any[]} offers @param {any} own
 */
export function addDeliveries(templates, offers, own) {
  const [sell] = templates;
  const input = (/** @type {string} */ id) => sell?.inputs?.find((/** @type {any} */ i) => i.id === id);
  const texts = (sell?.sections || []).filter((/** @type {any} */ s) => String(s.text).includes(METHODS[0].input));
  for (const m of METHODS) {
    const tick = input(m.input);
    if (!tick) continue;
    const mine = ((own.carriers ||= {})[m.carrier] ||= {});
    const used = tick.default !== false;
    mine.on = used;
    for (const [lang, text] of texts.flatMap((/** @type {any} */ s) => [
      [sell.lang || BASE, s.text],
      ...Object.entries(s.langs || {}),
    ])) {
      const words = wordsOf(text, m.input);
      if (!words || words === /** @type {any} */ (m.words)[lang]) continue;
      if (lang === BASE) mine.name = words;
      else mine.names = { ...mine.names, [lang]: words };
    }
    const usual = parseAmount(input(`${m.input}_price`)?.default);
    for (const o of offers) {
      const { [m.input]: ticked, [`${m.input}_price`]: typed, ...rest } = o.inputs || {};
      const st = { ...(o.delivery?.[m.carrier] || {}) };
      const price = parseAmount(typed) ?? usual;
      if (typeof ticked === "boolean" && ticked !== used) st.on = ticked;
      if (price !== null && st.price === undefined) st.price = price;
      if (Object.keys(st).length) (o.delivery ||= {})[m.carrier] = st;
      if (o.inputs) o.inputs = rest;
    }
  }
  for (const t of templates) {
    if (!t) continue;
    for (const sec of t.sections || []) versions(sec);
    t.inputs = (t.inputs || []).filter((/** @type {any} */ i) => !GONE.includes(i.id));
  }
  for (const o of offers)
    for (const st of Object.values(o.sections || {})) {
      versions(st);
      versions(/** @type {any} */ (st)?.base);
    }
}
