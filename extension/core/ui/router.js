// @ts-check
// Matching an address (#/model/abc?x=1) to a route of a table – the patterns like Next.js's folders: "games",
// "model/:id" (a segment as a param), "settings/:tab?" (an optional one), "" (#/). Pure: the app's table and what a
// page is are app/routes.js and app/app.js.

/**
 * The route an address goes to. -> { pattern, route, params, query } (params decoded), or null when none matches.
 * @template T
 * @param {Record<string, T>} routes pattern -> what the app keeps for it
 * @param {string} hash location.hash ("#/…", "" for the start)
 */
export function matchRoute(routes, hash) {
  const [path, q = ""] = hash.replace(/^#\/?/, "").split("?");
  const parts = path.split("/").filter(Boolean);
  for (const [pattern, route] of Object.entries(routes)) {
    const want = pattern.split("/").filter(Boolean);
    if (parts.length > want.length) continue;
    /** @type {Record<string, string>} */
    const params = {};
    const ok = want.every((w, i) => {
      const p = parts[i];
      if (!w.startsWith(":")) return w === p;
      if (p === undefined) return w.endsWith("?");
      params[w.slice(1).replace(/\?$/, "")] = decodeURIComponent(p);
      return true;
    });
    if (ok) return { pattern, route, params, query: new URLSearchParams(q) };
  }
  return null;
}
