// @ts-check
// The forums the rich editor works on (forums.json in the config folder, copied to chrome.storage `forumProfiles`
// for background.js and the forum pages): one profile per host – its address, name, what "Teach these" found. A
// forum taken off stays as { removed: true } until both copies have seen it, so a copy that still has it doesn't
// bring it back.

/**
 * @typedef {{ host: string, origin: string, name?: string, at: string, removed?: boolean,
 *   taught?: Record<string, boolean>, looks?: Record<string, string> }} ForumProfile
 *   looks: what the forum makes of a tag it knows ("{content}" where the text goes; "" when it couldn't be read)
 * @typedef {Record<string, ForumProfile>} ForumProfiles
 */

/** Both copies -> one: per forum, the one changed last. @param {ForumProfiles} [a] @param {ForumProfiles} [b] */
export function mergeForums(a = {}, b = {}) {
  /** @type {ForumProfiles} */
  const out = { ...(a || {}) };
  for (const [h, p] of Object.entries(b || {}))
    if (!out[h] || String(p?.at || "") > String(out[h].at || "")) out[h] = p;
  return out;
}

/** The forums in use (not taken off), by name. @param {ForumProfiles} [all] @returns {ForumProfile[]} */
export const activeForums = (all = {}) =>
  Object.values(all || {})
    .filter((p) => p && !p.removed && p.origin)
    .sort((x, y) => String(x.name || x.host).localeCompare(String(y.name || y.host)));

/**
 * A forum recognised (or recognised again): its profile, keeping what was taught.
 * @param {ForumProfiles} all @param {{ origin: string, host: string, name?: string }} site @param {string} now ISO time
 * @returns {ForumProfiles}
 */
export function addForum(all, site, now) {
  const old = all?.[site.host];
  return {
    ...(all || {}),
    [site.host]: {
      host: site.host,
      origin: site.origin,
      name: site.name || old?.name || site.host,
      at: now,
      taught: { ...(old?.taught || {}) },
    },
  };
}

/** A forum taken off. @param {ForumProfiles} all @param {string} host @param {string} now */
export function removeForum(all, host, now) {
  const old = all?.[host];
  if (!old) return all || {};
  return { ...all, [host]: { host, origin: old.origin, name: old.name, at: now, removed: true } };
}

/**
 * What "Teach these" found, added to the forum's profile. @param {ForumProfiles} all @param {string} host
 * @param {Record<string, boolean>} found @param {string} now
 */
export function teachForum(all, host, found, now, looks = {}) {
  const old = all?.[host];
  if (!old || old.removed) return all || {};
  return {
    ...all,
    [host]: { ...old, at: now, taught: { ...(old.taught || {}), ...found }, looks: { ...(old.looks || {}), ...looks } },
  };
}

/** The pages the editor's page script runs on: each forum in use. @param {ForumProfiles} [all] */
export const forumMatches = (all) => activeForums(all).map((p) => `${p.origin}/*`);

/**
 * A page's signs of phpBB (read by background.js on the page) -> is it a phpBB forum? Two signs are enough: the
 * prosilver page id, phpBB's file names in its links and forms, its editor's script, its cookie notice's class.
 * @param {{ bodyId?: string, links?: string[], scripts?: string[], hasBbtags?: boolean, generator?: string }} signs
 */
export function looksPhpbb(signs) {
  if (/phpbb/i.test(signs.generator || "")) return true;
  let n = 0;
  if (signs.bodyId === "phpbb") n++;
  if ((signs.links || []).some((u) => /(?:^|\/)(?:viewtopic|viewforum|posting|ucp|memberlist)\.php/i.test(u))) n++;
  if (
    (signs.scripts || []).some((u) =>
      /assets\/javascript\/(?:core|editor)\.js|styles\/[^/]+\/template\/forum_fn\.js/i.test(u),
    )
  )
    n++;
  if (signs.hasBbtags) n++;
  return n >= 2;
}
