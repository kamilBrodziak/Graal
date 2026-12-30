// A link's name read from the page it goes to (page-title.js), when you ask for it with a click: Chrome first asks
// whether Graal may read that site. The page is asked for without your cookies, so you're nobody there and nothing is
// done in your name. A page that can't be read (no access, a bot check, no title) gets a name from its address.
import { fetchTimeout } from "./net.js";
import { titleOf, nameFromUrl } from "./page-title.js";

const WAIT_MS = 10000;
/** How much of a page is read looking for its title (some have a lot before it). */
const MAX_BYTES = 2_000_000;

/** Reading a site's pages is allowed, or you allow it now (Chrome's question, only from a click). */
async function access(origin) {
  const origins = [`${origin}/*`];
  if (await chrome.permissions.contains({ origins })) return true;
  return chrome.permissions.request({ origins });
}

/** The start of a page, up to the end of its <head>, in its own encoding. @param {Response} r */
async function headOf(r) {
  const reader = r.body.getReader();
  const chunks = [];
  let size = 0;
  let seen = "";
  const ascii = new TextDecoder("latin1");
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    const text = ascii.decode(value);
    if (/<\/head/i.test(seen.slice(-10) + text)) break;
    seen = text;
  }
  reader.cancel().catch(() => {});
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  const charset =
    /charset=["']?([\w-]+)/i.exec(r.headers.get("content-type") || "")?.[1] ||
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(ascii.decode(bytes.slice(0, 4096)))?.[1];
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes); // an encoding nobody knows
  }
}

/**
 * A name for a link. -> { name, read: it's the page's own title (else made from the address) }
 * @param {string} url http(s) @returns {Promise<{ name: string, read: boolean }>}
 */
export async function linkName(url) {
  let title = "";
  try {
    if (await access(new URL(url).origin)) {
      const r = await fetchTimeout(url, { credentials: "omit", referrerPolicy: "no-referrer" }, WAIT_MS);
      if (r.ok && /html/i.test(r.headers.get("content-type") || "")) title = titleOf(await headOf(r), url);
    }
  } catch {
    // no answer, or it leads to a site Graal may not read: the address names it
  }
  return title ? { name: title, read: true } : { name: nameFromUrl(url), read: false };
}
