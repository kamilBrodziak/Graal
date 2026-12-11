// The order editor's shared state (what <g-order-receipt> and its parts read and change): one reactive "editor"
// around a Session (capture/session.js). The Orders page and the capture panel each make one with makeEditor() and
// give it to <g-order-receipt editor={…}>; their own work (picking on the page, saving, teaching, moving a line to
// another order) comes in as `hooks`. No app/state.js here: the capture panel loads these components too.
import { reactive, computed, markRaw, toRaw } from "../../core/vendor/reactivity.js";
import { fixesOf } from "./review.js";

/** Reads its arguments (a computed then depends on them). */
const touch = () => {};

/**
 * @param {{ session: any, mode?: 'read' | 'edit', where?: 'shop' | 'app', shop?: string, orderId?: string, hooks?: object }} opts
 *   where: 'shop' (the capture panel: values can be picked on the page) or 'app' (the Orders page: typed); shop:
 *   the receipt's heading (the shop's host, the order's shop)
 *   hooks: { pick() -> text | null, picked(field, text), save(), cancel(), addLine(), showItem(choice),
 *     moveTargets() -> [{ id, label }] } – each optional
 */
export function makeEditor({ session, mode = "edit", where = "shop", shop = "", orderId = "", hooks = {} }) {
  markRaw(session.cat);
  const ed = reactive({
    s: session,
    mode,
    where,
    shop,
    orderId,
    hooks: markRaw(hooks),
    /** the lines shown open (raw line objects) */
    open: new Set(),
    /** a line's planned move (Orders page): raw line -> order id ('new': a new order) */
    moves: new Map(),
    /** the field being picked on the page (its ⌖ shows …) */
    picking: "",
    /** the save's progress: null | { kind: 'saving' | 'saved' | 'queued' | 'error', n?, m?, why?, text? } */
    status: null,
    busy: false,
    saved: false,
    /** the line being dragged into a bundle (its index; -1: none) */
    dragging: -1,
  });
  // the totals: worked out on the raw session (it writes each line's `alloc`), after reading what they depend on
  ed.totals = computed(() => {
    const s = ed.s;
    for (const l of s.lines) touch(l.price, l.qty, l.tax, l.keep, l.choice, l.cur);
    touch(s.lines.length, s.o.shipping, s.o.discount, s.o.total, s.o.shipTax, s.o.currency);
    touch(s.mixed, s.o.shipCur, s.o.discCur);
    return toRaw(s).totals();
  });
  ed.fixes = computed(() => {
    touch(ed.totals);
    return fixesOf(toRaw(ed.s));
  });
  return ed;
}

/** A line's amount (its share of the discount off), the totals read first so it follows every change. */
export const allocOf = (ed, l) => {
  touch(ed.totals);
  return toRaw(l).alloc || null;
};

const ids = new WeakMap();
let next = 0;
/** A line's (or a bundle's item's) key for g:for (they have no ids; they're added, moved and removed). */
export function keyOf(l) {
  const r = toRaw(l);
  if (!ids.has(r)) ids.set(r, `l${++next}`);
  return ids.get(r);
}

export const isOpen = (ed, l) => ed.open.has(toRaw(l));

export function toggleLine(ed, l) {
  const r = toRaw(l);
  if (ed.open.has(r)) ed.open.delete(r);
  else ed.open.add(r);
}

export const reading = (ed) => ed.mode === "read";
export const onShop = (ed) => ed.where === "shop" && ed.mode !== "read";

/**
 * ⌖: the panel waits for your click on the shop's page, then parse(text) gives the value (null: not one).
 * -> { value, text } or null
 */
export async function pickOnPage(ed, field, parse) {
  if (!ed.hooks.pick) return null;
  ed.picking = field;
  try {
    const text = await ed.hooks.pick();
    if (text == null) return null;
    const value = parse(text);
    return value === null || value === undefined ? null : { value, text };
  } finally {
    ed.picking = "";
  }
}
