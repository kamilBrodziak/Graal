// @ts-check
// Searching by name, in any language: every typed word must appear ("rico" and "puerto" both find Puerto Rico).

/** Lower case, no accents, "&" as "and", only letters, digits and single spaces. */
export function norm(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Items whose name (or any of `names`) has every typed word. Sorted: name starts with the query, then a word
 * starts with it, then `rank(item)` (lower first), then the name.
 * @template {{ name: string, names?: Record<string, string> }} T
 * @param {T[]} items
 * @param {string} query
 * @param {{ limit?: number, filter?: (it: T) => boolean, rank?: (it: T) => number }} [opts]
 * @returns {T[]}
 */
export function searchByName(items, query, { limit = 12, filter = () => true, rank = () => 0 } = {}) {
  const q = norm(query);
  const words = q.split(" ").filter(Boolean);
  const scored = [];
  for (const it of items) {
    if (!filter(it)) continue;
    const n = norm([it.name, ...Object.values(it.names || {})].join(" | "));
    if (!words.every((w) => n.includes(w))) continue;
    const score = !q ? 2 : n.startsWith(q) ? 0 : (" " + n).includes(" " + words[0]) ? 1 : 2;
    scored.push({ it, score });
  }
  scored.sort((a, b) => a.score - b.score || rank(a.it) - rank(b.it) || a.it.name.localeCompare(b.it.name));
  return scored.slice(0, limit).map((x) => x.it);
}
