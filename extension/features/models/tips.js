// @ts-check
// Tips: the link a listing gives people who want to leave you a tip. A PayPal donation page shows what the tip is for
// (its item_name), so the link says which model and which site it came from: "Wingspan insert (Printables, k3f9ab)".
// The code is the model's own (model.tipCode): made once, kept when its title or its page on a site changes. Codes
// have 6 characters; the 4-character ones in PayPal's reports are from testing.

/** Letters and digits nobody mixes up when reading a code out (no 0 / o, 1 / i / l). */
const CHARS = "23456789abcdefghjkmnpqrstuvwxyz";
const LENGTH = 6;
/** PayPal's limit on item_name. */
const MAX_NAME = 127;
/** The sites as the donor reads them. @type {Record<string, string>} */
const SITE_NAMES = { printables: "Printables", makerworld: "MakerWorld", forum: "Forum" };

/** A code no other model has. @param {Set<string>} taken */
export function newTipCode(taken) {
  for (;;) {
    const code = [...crypto.getRandomValues(new Uint32Array(LENGTH))].map((n) => CHARS[n % CHARS.length]).join("");
    if (!taken.has(code)) return code;
  }
}

/** Your tip link as an address, or null. @param {string} link */
function addressOf(link) {
  try {
    const u = new URL(link);
    return /^https?:$/.test(u.protocol) ? u : null;
  } catch {
    return null;
  }
}

/** Whether a link is a PayPal donation page: the only one that can say what a tip is for. @param {string} link */
export function namesTips(link) {
  const u = addressOf(link);
  return !!u && /(^|\.)paypal\.com$/i.test(u.hostname) && /^\/donate(\/|$)/i.test(u.pathname);
}

/**
 * The tip link of a model on a site: yours (Settings › Publishing), saying the model and the site when it's PayPal's.
 * Empty when you gave none.
 * @param {string | undefined} link @param {any} model @param {string} site
 */
export function tipLink(link, model, site) {
  const u = addressOf(link || "");
  if (!u) return "";
  if (!namesTips(u.href)) return u.href;
  const from = [SITE_NAMES[site], model.tipCode].filter(Boolean).join(", ");
  const end = from ? ` (${from})` : "";
  const name = model.game ? `${model.game} insert` : model.title || "";
  u.searchParams.set("item_name", `${name.slice(0, MAX_NAME - end.length)}${end}`.trim());
  // spaces as %20 (a real + is %2B already)
  u.search = u.search.replace(/\+/g, "%20");
  return u.href;
}

/**
 * What a tip's text says: { name, site, code, test } – `test`: a 4-character code, from trying the link out –, or null
 * for a text that isn't one of these links' (the donation button's own).
 * @param {string | undefined} text
 */
export function readTipName(text) {
  const m = /^(.*?)\s*\((Printables|MakerWorld|Forum), ([a-z0-9]{6}|[a-z0-9]{4})\)$/i.exec(String(text ?? "").trim());
  if (!m) return null;
  const site = Object.keys(SITE_NAMES).find((k) => SITE_NAMES[k].toLowerCase() === m[2].toLowerCase()) || "";
  const code = m[3].toLowerCase();
  return { name: m[1], site, code, test: code.length !== LENGTH };
}
