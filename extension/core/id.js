// @ts-check
// Ids for new records (orders, extras, bundles, plans, features…): a prefix, the time and a random part, so two
// pages (the app and the capture panel) making one in the same millisecond never collide.

/** @param {string} prefix e.g. "o" (order), "x" (own expansion / upgrade) */
export const newId = (prefix = "") => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
