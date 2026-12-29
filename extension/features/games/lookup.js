// @ts-check
// Lookups that a page draw repeats for every row (an item's order, its bundle, a game's expansions) answered from
// one index built for the draw, instead of scanning all orders / bundles / items each time. `indexed(db, draw)`
// builds it, the draw runs, and it's dropped: edits after the draw (event handlers) scan as before, so they always
// see the current data. The index sits on the db under a Symbol: never saved, merged or compared.

const INDEX = Symbol("mg-lookup");

/** @param {any} db */
function build(db) {
  /** @type {Map<string, any>} */
  const orderByItem = new Map();
  /** @type {Map<string, any[]>} the times it was bought before: orders/data.js earlierOf */
  const earlierByItem = new Map();
  for (const o of Object.values(db.orders || {}))
    for (const m of o.items || []) {
      const key = `${m.kind}:${m.id}`;
      if (m.paid) (earlierByItem.get(key) || earlierByItem.set(key, []).get(key)).push({ order: o, m });
      else if (!orderByItem.has(key)) orderByItem.set(key, o);
    }
  /** @type {Map<string, any>} */
  const bundleByItem = new Map();
  for (const b of Object.values(db.bundles || {}))
    for (const m of b.items || []) if (!bundleByItem.has(`${m.kind}:${m.id}`)) bundleByItem.set(`${m.kind}:${m.id}`, b);
  /** @type {Map<string, any[]>} base game id -> collection entries that are its expansions (bgg.js basesOf) */
  const expansionsByBase = new Map();
  /** @type {Map<string, any[]>} game id -> the games put under it (family.js) */
  const standalonesByGame = new Map();
  for (const it of Object.values(db.items || {})) {
    if (it.type !== "expansion" && it.myBaseId)
      (standalonesByGame.get(it.myBaseId) || standalonesByGame.set(it.myBaseId, []).get(it.myBaseId)).push(it);
    if (it.type !== "expansion") continue;
    for (const b of it.myBaseId ? [it.myBaseId] : it.baseIds || [])
      (expansionsByBase.get(b) || expansionsByBase.set(b, []).get(b)).push(it);
  }
  return { orderByItem, earlierByItem, bundleByItem, expansionsByBase, standalonesByGame };
}

/** Runs `fn` (a synchronous draw) with the index; nested calls reuse it. -> what `fn` returns */
export function indexed(db, fn) {
  if (!db || db[INDEX]) return fn();
  db[INDEX] = build(db);
  try {
    return fn();
  } finally {
    delete db[INDEX];
  }
}

/** The index while a draw runs, else null (callers scan). @returns {ReturnType<typeof build> | null} */
export const lookup = (db) => db?.[INDEX] || null;
