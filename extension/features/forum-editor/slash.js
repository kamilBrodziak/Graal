// @ts-check
// The "/" list (editor/commands.js): when a "/" being typed asks for it, and which commands its letters fit.

/**
 * The letters after a "/" that ends the text typed so far, when the "/" starts the line or follows a space or a
 * bracket; null otherwise ("one/two", "one / ", "https://"). @param {string} before the line up to the caret
 */
export function slashQuery(before) {
  const m = /(?:^|[\s(\u200b])\/([\p{L}\p{N}]{0,20})$/u.exec(before);
  return m ? m[1] : null;
}

/** Without accents and capitals ("Podkreślenie" is found by "podkres"). @param {string} s */
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l");

/**
 * The commands a word of which starts with the letters typed; those named by it first.
 * @template {{ name: string, words: string }} T @param {T[]} commands @param {string} query @returns {T[]}
 */
export function matching(commands, query) {
  const q = plain(query);
  if (!q) return commands;
  const named = (/** @type {T} */ c) => plain(c.name).replace(/^\[/, "").startsWith(q);
  const fits = commands.filter((c) =>
    plain(c.words)
      .split(/\s+/)
      .some((w) => w.startsWith(q)),
  );
  return [...fits.filter(named), ...fits.filter((c) => !named(c))];
}
