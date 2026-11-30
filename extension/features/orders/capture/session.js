// @ts-check
// One review of an order in the capture panel: its lines (what each saves as, its price) and the order's values
// (date, currency, shipping, discount, total paid), the check against the total, and the purchase to save.
// No DOM: the components (order-card.js, line-detail.js…) draw it.
import { allocate, taxOnTop } from "../reader/index.js";
import { variantOf } from "./catalog.js";

const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;

export class Session {
  /**
   * @param {{ cat: import("./catalog.js").Catalog, order: any, href: string }} opts
   */
  constructor({ cat, order, href }) {
    this.cat = cat;
    this.order = order;
    this.href = href;
    /** tax added on top (Gamefound): its rate, and the shipping's tax from the page's VAT line when it's there */
    this.tt = taxOnTop(order);
    const s = order.summary;
    this.o = {
      date: order.date || "",
      currency: order.currency || cat.index.currency || "PLN",
      discount: s.discount?.amount ?? 0,
      // fees paid on top (Vinted's buyer protection) count with the shipping
      shipping: s.shipping || s.fee ? r2((s.shipping?.amount || 0) + (s.fee?.amount || 0)) : null,
      total: s.total?.amount ?? null,
      shipTax: !!this.tt,
      // the order's link (the page's; editable in the app's order editor) and its name (an order without a link)
      url: href,
      name: "",
    };
    this.pageShipping = this.o.shipping;
    this.lines = cat.inOrder(order.items.map((it) => cat.lineFrom(it)));
    this.known = cat.knownOrder(this.lines, href);
    /** the line shown in the detail */
    this.sel = 0;
    /** sections of the lines you removed (teaching) */
    this.removedSections = /** @type {string[]} */ ([]);
    /** Settings › Currencies "Tax on shipping": the destination country's rate */
    this.taxRate = Number(cat.index.shippingTax ?? 23) || 0;
  }

  /** The shipping's tax read from the page's VAT line, while the shipping is still the page's. */
  exactShipTax() {
    return this.tt?.shippingTax != null && Number(this.o.shipping) === Number(this.pageShipping)
      ? this.tt.shippingTax
      : null;
  }
  /** Shipping as paid (tax included). */
  shipGross() {
    const ship = Number(this.o.shipping) || 0;
    if (!this.o.shipTax) return r2(ship);
    return r2(ship + (this.exactShipTax() ?? (ship * this.taxRate) / 100));
  }
  /** Gamefound's discount is net too: with tax on top it takes the products' tax rate. */
  discGross() {
    return r2((Number(this.o.discount) || 0) * (this.o.shipTax && this.tt ? 1 + this.tt.rate : 1));
  }

  /**
   * Each kept line's price (its share of the order's discount comes off; `l.alloc`) and the check against the
   * total paid. The total minus the lines you skipped (a product you didn't keep); a skipped line that wasn't a
   * product (a summary the reader took for one) isn't in the total: matching either way is fine.
   */
  totals() {
    const a = allocate(this.lines, { discount: this.discGross(), shipping: 0, total: null });
    let kept = 0;
    let sumKept = 0;
    let skipped = 0;
    this.lines.forEach((l, i) => {
      l.alloc = a[i];
      if (a[i]) (kept += 1), (sumKept += a[i].price - a[i].discount);
      else skipped += r2((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1));
    });
    const ship = this.shipGross();
    const counted = r2(sumKept + ship);
    const plain = this.o.total != null ? r2(Number(this.o.total)) : null;
    const less = plain != null ? r2(plain - skipped) : null;
    const matchesPlain = plain != null && Math.abs(counted - plain) <= 0.05;
    const expected = plain == null ? null : matchesPlain || !skipped || less < 0 ? plain : less;
    return {
      kept,
      sumKept: r2(sumKept),
      ship,
      counted,
      expected,
      lessSkipped: expected !== plain,
      ok: expected != null && Math.abs(counted - expected) <= 0.05,
    };
  }

  /** Splits a line in two (one listing, two things); the price is halved. */
  splitLine(i) {
    const l = this.lines[i];
    const half = r2(Number(l.price) / 2);
    const copy = {
      ...l,
      price: r2(Number(l.price) - half),
      tax: r2(Number(l.tax || 0) / 2),
      extras: (l.extras || []).map((e) => ({ ...e })),
      contents: null,
      known: false,
      choice: l.choice.startsWith("new:") ? l.choice : "new:expansion",
    };
    Object.assign(l, { price: half, tax: r2(Number(l.tax || 0) - copy.tax) });
    this.lines.splice(i + 1, 0, copy);
    this.sel = i + 1;
  }

  removeLine(i) {
    // its section: when you remove / skip everything under one, teaching suggests skipping it (teach.js)
    this.removedSections.push(this.lines[i]?.section || "");
    this.lines.splice(i, 1);
    this.sel = Math.max(0, Math.min(this.sel, this.lines.length - 1));
  }

  /** A line added by hand (picked or typed). */
  addLine(name, price) {
    this.lines.push(this.cat.lineFrom({ name, qty: 1, price, tax: 0, currency: this.o.currency }));
    this.sel = this.lines.length - 1;
  }

  /**
   * The purchase to queue for the app (`purchase:<time>`), or { error, line } when a kept line can't be saved yet.
   * Its order's shipping (tax included) is the order's; items get their price with their share of the discount.
   */
  purchase() {
    this.totals();
    const out = [];
    for (const l of this.lines) {
      if (!l.keep || !l.alloc) continue;
      const t = /** @type {any} */ (this.cat.targetOf(l));
      if (!t) continue;
      if (t.kind === "new" && (!t.name || (l.choice !== "new:universal" && !t.baseId)))
        return { error: `"${l.name}": choose its game and give it a name.`, line: this.lines.indexOf(l) };
      const a = l.alloc;
      out.push({
        target: t,
        replace: l.replace,
        paid: {
          price: a.price,
          currency: this.o.currency,
          date: this.o.date || "",
          url: this.o.url,
          ...(variantOf(l) ? { variant: variantOf(l) } : {}),
          ...(a.discount ? { discount: { kind: "amount", value: a.discount } } : {}),
          ...(a.qty > 1 ? { qty: a.qty, unit: a.unit } : {}),
        },
      });
    }
    const o = this.o;
    return {
      record: {
        at: new Date().toISOString(),
        url: this.o.url,
        // shipping not on the page and not typed: unknown (null), so an order captured again keeps what it had
        order: {
          url: o.url,
          name: o.name || "",
          date: o.date || "",
          currency: o.currency,
          shipping: o.shipping == null ? null : this.shipGross(),
          total: o.total,
        },
        lines: out,
      },
    };
  }
}
