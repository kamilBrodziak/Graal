// @ts-check
// Three-way merge of JSON data: what the app last read / wrote (base), what it holds now (ours) and what the file
// holds now (theirs: changed by another app tab, or by hand). Each side's own changes are kept; where both changed
// the same value, ours wins and the path is reported.
// Arrays are merged item by item when their items have a key: objects with unique `id`s (plans, …) or unique
// strings / numbers (names, photo order). Other arrays are one value.

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function same(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

/** -> { value, conflicts: ["items.123.paid", …] } */
export function merge3(base, ours, theirs, path = "", conflicts = []) {
  if (same(ours, base)) return { value: theirs, conflicts };
  if (same(theirs, base) || same(theirs, ours)) return { value: ours, conflicts };
  if (isObj(ours) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
      const { value } = merge3(b[k], ours[k], theirs[k], path ? `${path}.${k}` : k, conflicts);
      if (value !== undefined) out[k] = value;
    }
    return { value: out, conflicts };
  }
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    const value = mergeArrays(Array.isArray(base) ? base : [], ours, theirs, path, conflicts);
    if (value) return { value, conflicts };
  }
  conflicts.push(path || "(all)");
  return { value: ours, conflicts };
}

/** "id" (objects with unique ids), "value" (unique strings / numbers) or null (no key: the array is one value) */
function keyKind(...arrays) {
  const unique = (keys) => new Set(keys).size === keys.length;
  const items = arrays.flat();
  if (items.every((x) => isObj(x) && (typeof x.id === "string" || typeof x.id === "number")))
    return arrays.every((a) => unique(a.map((x) => x.id))) ? "id" : null;
  if (items.every((x) => typeof x === "string" || typeof x === "number")) return arrays.every(unique) ? "value" : null;
  return null;
}

/** The keys both arrays have are in a different order. */
function reordered(a, b) {
  const inB = new Set(b);
  const inA = new Set(a);
  const x = a.filter((k) => inB.has(k));
  const y = b.filter((k) => inA.has(k));
  return x.some((k, i) => k !== y[i]);
}

/**
 * Item-by-item merge: added and removed items of both sides are kept, an item both kept is merged (objects), an
 * item one side removed and the other changed stays (a conflict). The order is the side that reordered (ours when
 * both did); items the other side added go after their neighbour there. -> null when the items have no key.
 */
function mergeArrays(base, ours, theirs, path, conflicts) {
  const kind = keyKind(base, ours, theirs);
  if (!kind) return null;
  const keyOf = kind === "id" ? (x) => x.id : (x) => x;
  const map = (a) => new Map(a.map((x) => [keyOf(x), x]));
  const [b, o, t] = [map(base), map(ours), map(theirs)];
  const kept = new Map();
  for (const k of new Set([...o.keys(), ...t.keys()])) {
    const at = `${path}[${k}]`;
    if (o.has(k) && t.has(k))
      kept.set(k, kind === "id" ? merge3(b.get(k), o.get(k), t.get(k), at, conflicts).value : o.get(k));
    else if (!b.has(k))
      kept.set(k, o.has(k) ? o.get(k) : t.get(k)); // added on one side
    else if (o.has(k)) {
      // theirs removed it: gone, unless ours changed it
      if (kind === "id" && !same(o.get(k), b.get(k))) {
        conflicts.push(at);
        kept.set(k, o.get(k));
      }
    } else if (kind === "id" && !same(t.get(k), b.get(k))) conflicts.push(at); // ours removed what theirs changed
  }
  const baseKeys = base.map(keyOf);
  const [first, second] =
    reordered(baseKeys, ours.map(keyOf)) || !reordered(baseKeys, theirs.map(keyOf)) ? [ours, theirs] : [theirs, ours];
  const keys = first.map(keyOf).filter((k) => kept.has(k));
  const placed = new Set(keys);
  let prev = null;
  for (const k of second.map(keyOf)) {
    if (kept.has(k) && !placed.has(k)) {
      keys.splice(prev === null ? 0 : keys.indexOf(prev) + 1, 0, k);
      placed.add(k);
    }
    if (placed.has(k)) prev = k;
  }
  return keys.map((k) => kept.get(k));
}

/**
 * Makes `target` equal to `next` without replacing the objects and arrays it already holds (pages keep references
 * to them: a games row to its item, the plans page to a plan): objects and arrays are updated in place, array items
 * with the same `id` too. `keep`: top-level keys of `target` that stay though `next` lacks them (a file's `omit`).
 * -> the value to hold (`next` itself when `target` can't be updated in place)
 * @param {any} target @param {any} next @param {string[]} [keep]
 */
export function assignInPlace(target, next, keep = []) {
  if (isObj(target) && isObj(next)) {
    for (const k of Object.keys(target)) if (!(k in next) && !keep.includes(k)) delete target[k];
    for (const [k, v] of Object.entries(next)) target[k] = assignInPlace(target[k], v);
    return target;
  }
  if (Array.isArray(target) && Array.isArray(next)) {
    const byId = new Map(target.filter((x) => isObj(x) && x.id != null).map((x) => [x.id, x]));
    const items = next.map((x) => (isObj(x) && byId.has(x.id) ? assignInPlace(byId.get(x.id), x) : x));
    target.splice(0, target.length, ...items);
    return target;
  }
  return next;
}
