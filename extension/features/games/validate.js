// @ts-check
// bgg.json's shape, checked before every save (core/data/json-file.js `validate`). Errors stop the save (the file
// on disk stays as it was, the app says why); warnings are saved and listed (the Orders page shows the order ones).
// A bug that writes bad data is caught where it happens, not months later.

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v) => typeof v === "number" && Number.isFinite(v);
const DATE = /^\d{4}-\d{2}-\d{2}/;

/** @returns {{ errors: string[], warnings: string[] }} */
export function checkBgg(db) {
  const errors = [];
  const warnings = [];
  if (!isObj(db)) return { errors: ["not an object"], warnings };
  for (const k of ["items", "extras", "bundles", "orders", "plays"])
    if (db[k] !== undefined && !isObj(db[k])) errors.push(`${k} is not an object`);
  if (errors.length) return { errors, warnings };

  const paid = (where, p) => {
    if (p === undefined || p === null) return;
    if (!isObj(p)) return errors.push(`${where}.paid is not an object`);
    if (p.price !== undefined && p.price !== null && p.price !== "" && !num(Number(p.price)))
      errors.push(`${where}.paid.price is not a number (${JSON.stringify(p.price)})`);
    if (p.price !== undefined && typeof p.price === "number" && !Number.isFinite(p.price))
      errors.push(`${where}.paid.price is ${p.price}`);
    if (p.currency !== undefined && typeof p.currency !== "string") errors.push(`${where}.paid.currency is not text`);
    if (p.date && (typeof p.date !== "string" || !DATE.test(p.date)))
      warnings.push(`${where}: date "${p.date}" isn't YYYY-MM-DD`);
    if (p.discount !== undefined && p.discount !== null && !isObj(p.discount))
      errors.push(`${where}.paid.discount is not an object`);
    if (p.orderId && !db.orders?.[p.orderId]) warnings.push(`${where}: its order ${p.orderId} doesn't exist`);
  };
  for (const [id, it] of Object.entries(db.items || {})) {
    if (!isObj(it)) {
      errors.push(`items.${id} is not an object`);
      continue;
    }
    if (String(it.id) !== id) errors.push(`items.${id} has id ${JSON.stringify(it.id)}`);
    paid(`items.${id}`, it.paid);
    if (it.copies !== undefined && !Array.isArray(it.copies)) errors.push(`items.${id}.copies is not a list`);
  }
  for (const [id, x] of Object.entries(db.extras || {})) {
    if (!isObj(x)) {
      errors.push(`extras.${id} is not an object`);
      continue;
    }
    if (x.id !== id) errors.push(`extras.${id} has id ${JSON.stringify(x.id)}`);
    if (!String(x.name || "").trim()) errors.push(`extras.${id} has no name`);
    if (x.baseId && !db.items?.[x.baseId])
      warnings.push(`extras.${id} (${x.name}): its game ${x.baseId} isn't in the collection`);
    paid(`extras.${id}`, x.paid);
  }
  const exists = (m) =>
    (m.kind === "bgg" ? db.items : m.kind === "extra" ? db.extras : m.kind === "bundle" ? db.bundles : null)?.[m.id];
  for (const [id, b] of Object.entries(db.bundles || {})) {
    if (!isObj(b) || b.id !== id) {
      errors.push(`bundles.${id} is broken`);
      continue;
    }
    if (!Array.isArray(b.items)) errors.push(`bundles.${id}.items is not a list`);
    else
      for (const m of b.items)
        if (!exists(m)) warnings.push(`bundles.${id} (${b.name}): ${m.kind} ${m.id} doesn't exist`);
    paid(`bundles.${id}`, b.paid);
  }
  const inOrders = new Map();
  for (const [id, o] of Object.entries(db.orders || {})) {
    if (!isObj(o) || o.id !== id) {
      errors.push(`orders.${id} is broken`);
      continue;
    }
    if (!Array.isArray(o.items)) {
      errors.push(`orders.${id}.items is not a list`);
      continue;
    }
    if (o.shipping !== undefined && o.shipping !== null && !num(o.shipping))
      errors.push(`orders.${id}.shipping is not a number`);
    if (o.discount !== undefined && o.discount !== null && !num(o.discount))
      errors.push(`orders.${id}.discount is not a number`);
    if (o.total !== undefined && o.total !== null && !num(o.total)) errors.push(`orders.${id}.total is not a number`);
    for (const m of o.items) {
      const key = `${m.kind}:${m.id}`;
      if (!exists(m)) warnings.push(`orders.${id}: ${key} doesn't exist`);
      // bought before and again since: its line keeps what it cost then
      if (m.paid !== undefined) {
        paid(`orders.${id}: ${key}`, m.paid);
        continue;
      }
      if (inOrders.has(key)) warnings.push(`${key} is in two orders (${inOrders.get(key)}, ${id})`);
      inOrders.set(key, id);
    }
  }
  return { errors, warnings };
}
