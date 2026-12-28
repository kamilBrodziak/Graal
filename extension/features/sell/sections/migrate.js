// @ts-check
// Section templates · moving the sell offer and list post templates (templates/sell/vN.json, templates/list/vN.json)
// to section templates (templates/sections/sell.json, list.json), and every offer with them (the app's start-up,
// once: state.js). What an offer says doesn't change:
//   - what it ticked or priced for a section (sections[id].items / .prices) and your own variables (vars) move to its
//     inputs (offer.inputs, under the template's input ids);
//   - a section's text it wrote itself (sections[id].text) or its own phrases (.custom) become its own text for that
//     section, remembering the template's text it came from;
//   - a section it switched off stays off.
import { convertSellTemplate } from "./convert.js";
import { customize } from "../../templates/sections.js";
import { inputId } from "../../models/sections/convert.js";

/** An offer from before section templates. @param {any} offer */
export const offerNeedsSections = (offer) =>
  !!offer &&
  (offer.vars !== undefined ||
    Object.values(offer.sections || {}).some(
      (/** @type {any} */ s) => s && (s.items || s.prices || s.custom || (typeof s.text === "string" && !s.base)),
    ));

/**
 * The section template and the offers moved to it.
 * @param {any} old the latest version of the old template @param {any[]} offers
 * @param {{ portals?: string[], current?: any }} [opts] current: the section template there is already
 * @returns {{ template: any, offers: any[] }} offers: only the ones that changed (copies)
 */
export function sellToSections(old, offers, { portals = [], current = null } = {}) {
  const template = current ? structuredClone(current) : convertSellTemplate(old, { portals });
  const changed = offers.filter(offerNeedsSections).map((o) => moveOffer(structuredClone(o), old, template, portals));
  return { template, offers: changed };
}

/** @param {any} offer @param {any} old @param {any} template @param {string[]} portals */
function moveOffer(offer, old, template, portals) {
  const inputs = (offer.inputs ||= {});
  const has = (/** @type {string} */ id) => template.inputs.some((/** @type {any} */ i) => i.id === id);
  for (const [k, v] of Object.entries(offer.vars || {}))
    if (v !== undefined && v !== null && String(v).trim() && has(k)) inputs[k] = v;
  delete offer.vars;
  const sections = {};
  for (const [sid, st] of Object.entries(offer.sections || {})) {
    const s = /** @type {any} */ (st) || {};
    /** @type {any} */
    const out = {};
    if (s.off) out.off = true;
    for (const [itemId, on] of Object.entries(s.items || {}))
      if (has(inputId(sid, itemId))) inputs[inputId(sid, itemId)] = !!on;
    for (const [mid, price] of Object.entries(s.prices || {}))
      if (has(`${inputId(sid, mid)}_price`)) inputs[`${inputId(sid, mid)}_price`] = price;
    const sec = template.sections.find((/** @type {any} */ x) => x.id === sid);
    const oldSec = (old.sections || []).find((/** @type {any} */ x) => x.id === sid);
    const custom = (s.custom || []).filter((/** @type {string} */ x) => String(x ?? "").trim());
    if (sec && oldSec && (typeof s.text === "string" || custom.length)) {
      customize(out, sec);
      if (typeof s.text === "string") {
        // its text, in every language (it had one text for all)
        const own = convertSellTemplate({ ...old, i18n: {}, sections: [{ ...oldSec, text: s.text }] }, { portals });
        out.text = own.sections[0].text;
        delete out.langs;
      }
      if (custom.length)
        out.text += `\n[list]\n${custom.map((/** @type {string} */ x) => `[*]${x}`).join("\n")}\n[/list]`;
      if (s.base) out.base = s.base;
    } else if (typeof s.text === "string" && s.base) Object.assign(out, s);
    if (Object.keys(out).length) /** @type {any} */ (sections)[sid] = out;
  }
  offer.sections = sections;
  return offer;
}
