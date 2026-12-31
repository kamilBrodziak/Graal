// @ts-check
// One review of an order in the capture panel: its lines (what each saves as, its price) and the order's values
// (date, currency, shipping, discount, total paid), the check against the total, and the purchase to save.
// A line is a product, or a bundle (one price for several of your items: its rows, `l.contents`). With mixed
// currencies (⋯ in the panel) a line, the shipping and the discount each have their own; the totals convert them to
// the order's at your rates (Settings › Currencies). No DOM: the components (features/orders/components) draw it.
import { allocate, taxOnTop } from "../reader/index.js";
import { variantOf, isBundle } from "./catalog.js";
import { split } from "../split.js";
import { sectionPhrase } from "./teach.js";
import { convert } from "../../games/costs.js";

const r2 = (x) => Math.round(Number(x || 0) * 100) / 100;

/** How far a shop's exchange rate can be from yours. */
const RATE_MARGIN = 0.15;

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
      // mixed currencies: the shipping's and the discount's own ("" = the order's)
      shipCur: "",
      discCur: "",
      // something is still to be paid or added (the Orders page's Not completed tab), and what
      unfinished: false,
      unfinishedNote: "",
    };
    /** mixed currencies: a currency per line (`l.cur`), for the shipping and the discount */
    this.mixed = false;
    // the page has the shipping in another currency than the products (a group buy in EUR, delivery in zł)
    if (s.shipping?.currency && s.shipping.amount && s.shipping.currency !== this.o.currency) {
      this.mixed = true;
      this.o.shipCur = s.shipping.currency;
    }
    this.pageShipping = this.o.shipping;
    /** the other way to read a date like 04/11/25, when the page doesn't say which it is ("" otherwise) */
    this.dateOr = order.dateOr || "";
    /** the order's game when the page names it (a pledge page's project), else "" */
    this.game = cat.gameOfProject(order.project);
    this.lines = cat.inOrder(
      order.items.map((it) => cat.lineFrom(it, { game: this.game })),
      this.game,
    );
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

  /** A line's currency: its own with mixed currencies, else the order's. */
  curOf(l) {
    return (this.mixed && l.cur) || this.o.currency;
  }
  shipCurrency() {
    return (this.mixed && this.o.shipCur) || this.o.currency;
  }
  discCurrency() {
    return (this.mixed && this.o.discCur) || this.o.currency;
  }
  /** An amount in `cur` in the order's currency (your rates, Settings › Currencies). */
  inOrder(amount, cur) {
    return cur === this.o.currency ? Number(amount) || 0 : convert(amount, cur, this.o.currency, this.cat.index.rates);
  }
  /** A line's own discount (typed for it, not the order's), as an amount: it stays the line's when the order is edited. */
  ownOff(l) {
    const d = l.ownDiscount;
    if (!d) return 0;
    if (d.kind !== "%") return Number(d.value) || 0;
    return r2(((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1) * Number(d.value)) / 100);
  }
  /** Mixed currencies on or off; off, everything is in the order's currency again. */
  setMixed(on) {
    this.mixed = !!on;
    if (on) return;
    for (const l of this.lines) delete l.cur;
    Object.assign(this.o, { shipCur: "", discCur: "" });
  }

  /**
   * Each kept line's price (its share of the order's discount comes off; `l.alloc`) and the check against the
   * total paid. The total minus the lines you skipped (a product you didn't keep); a skipped line that wasn't a
   * product (a summary the reader took for one) isn't in the total: matching either way is fine.
   */
  totals() {
    // worked out in the order's currency; each line's own (`l.alloc`) is in its currency
    const rate = this.lines.map((l) => this.inOrder(1, this.curOf(l)));
    const inOrderCur = this.lines.map((l, i) => ({
      ...l,
      price: Number(l.price) * rate[i],
      tax: Number(l.tax || 0) * rate[i],
      off: this.ownOff(l) * rate[i],
    }));
    const discount = this.inOrder(this.discGross(), this.discCurrency());
    const a = allocate(inOrderCur, { discount, shipping: 0, total: null });
    let kept = 0;
    let sumKept = 0;
    let skipped = 0;
    this.lines.forEach((l, i) => {
      const x = a[i];
      l.alloc = x && {
        ...x,
        price: r2(x.price / rate[i]),
        unit: r2(x.unit / rate[i]),
        off: r2(x.off / rate[i]),
        discount: r2(x.discount / rate[i]),
      };
      if (x) (kept += 1), (sumKept += x.price - x.off - x.discount);
      else skipped += r2((Number(l.price) + Number(l.tax || 0)) * (Number(l.qty) || 1) * rate[i]);
    });
    const ship = r2(this.inOrder(this.shipGross(), this.shipCurrency()));
    const counted = r2(sumKept + ship);
    const plain = this.o.total != null ? r2(Number(this.o.total)) : null;
    const less = plain != null ? r2(plain - skipped) : null;
    // paid in another currency: the shop's own rate, not Settings'
    const foreign = this.lines.reduce(
      (sum, l) => sum + (l.alloc && this.curOf(l) !== this.o.currency ? this.inOrder(l.alloc.price, this.curOf(l)) : 0),
      this.shipCurrency() !== this.o.currency ? ship : 0,
    );
    const near = 0.05 + foreign * RATE_MARGIN;
    const matchesPlain = plain != null && Math.abs(counted - plain) <= near;
    const expected = plain == null ? null : matchesPlain || !skipped || less < 0 ? plain : less;
    return {
      kept,
      sumKept: r2(sumKept),
      ship,
      counted,
      expected,
      lessSkipped: expected !== plain,
      ok: expected != null && Math.abs(counted - expected) <= near,
      /** something in another currency than the order's: the totals are converted */
      converted:
        this.mixed &&
        [...this.lines.filter((l) => l.keep).map((l) => this.curOf(l)), this.shipCurrency(), this.discCurrency()].some(
          (c) => c !== this.o.currency,
        ),
    };
  }

  removeLine(i) {
    // its section: when you remove / skip everything under one, teaching suggests skipping it (teach.js)
    this.removedSections.push(this.lines[i]?.section || "");
    this.lines.splice(i, 1);
    this.sel = Math.max(0, Math.min(this.sel, this.lines.length - 1));
  }

  /** Line i as its parts (catalog.js partsOf), its price in equal ones: the page has only their sum. */
  splitLine(i) {
    const l = this.lines[i];
    const names = l && this.cat.partsOf(l);
    if (!names) return;
    const prices = split(Number(l.price), names.length);
    const taxes = split(Number(l.tax || 0), names.length);
    const { name: _n, variant: _v, choice: _c, match: _m, newName: _w, alloc: _a, ...page } = l;
    const parts = names.map((name, k) =>
      Object.assign(
        this.cat.lineFrom({ ...page, name, price: prices[k], tax: taxes[k], bundle: false }, { game: this.game }),
        { keep: true, added: l.added },
      ),
    );
    this.lines.splice(i, 1, ...parts);
  }

  /** A section taught as not part of the order: its lines go (your other changes stay). */
  dropSection(phrase) {
    this.lines = this.lines.filter((l) => !l.section || sectionPhrase(l.section) !== phrase);
    this.sel = Math.max(0, Math.min(this.sel, this.lines.length - 1));
  }

  /** A line added by hand: kept, its search of your collection open. `added`: a reading of the page again keeps it. */
  addLine() {
    const l = this.cat.lineFrom({ name: "", qty: 1, price: 0, tax: 0, currency: this.o.currency });
    this.lines.push(Object.assign(l, { keep: true, choice: "search", searching: true, added: true }));
    this.sel = this.lines.length - 1;
  }

  /** + Add a bundle: a new bundle line, its name and items to give. */
  addBundle() {
    const l = this.cat.lineFrom({ name: "", qty: 1, price: 0, tax: 0, currency: this.o.currency });
    this.lines.push(
      Object.assign(l, {
        keep: true,
        choice: "new:bundle",
        newName: "",
        baseId: this.game || "",
        contents: [],
        added: true,
      }),
    );
    this.sel = this.lines.length - 1;
  }

  /**
   * Line i dragged into the bundle at b: one of its items now. Its price, tax and currency stay with it (`from`,
   * not shown), so taking it out again gives the line back as it was.
   */
  moveIntoBundle(i, b) {
    const l = this.lines[i];
    const bundle = this.lines[b];
    if (!l || !bundle || i === b || isBundle(l) || !isBundle(bundle)) return;
    this.cat.contentsOf(bundle).push({
      text: l.name || "",
      choice: l.choice === "skip" ? "search" : l.choice,
      name: l.newName || "",
      baseId: l.baseId || "",
      qty: Number(l.qty) || 1,
      match: l.match || { matches: [] },
      extras: l.extras || [],
      from: l,
    });
    this.lines.splice(i, 1);
  }

  /** A bundle's item k back as its own line, under the bundle (its price as it had, if it was a line). */
  takeOut(b, k) {
    const bundle = this.lines[b];
    const r = bundle?.contents?.[k];
    if (!r) return;
    const l =
      r.from ||
      this.cat.lineFrom({ name: r.text || r.name || "", qty: 1, price: 0, tax: 0, currency: this.o.currency });
    Object.assign(l, {
      choice: r.choice,
      newName: r.name || l.newName || "",
      baseId: r.baseId || "",
      qty: Number(r.qty) || 1,
      extras: r.extras || [],
      keep: true,
      added: l.added || !r.from,
    });
    bundle.contents.splice(k, 1);
    this.lines.splice(b + 1, 0, l);
  }

  /** Your lines from an earlier review of the same page (read again after teaching, another layout). */
  keepAdded(before) {
    const added = (before?.lines || []).filter((l) => l.added);
    if (added.length) this.lines.push(...added);
    // mixed currencies stay as you set them
    if (before?.mixed) {
      this.mixed = true;
      Object.assign(this.o, { shipCur: before.o.shipCur, discCur: before.o.discCur });
    }
  }

  /**
   * The purchase to queue for the app (`purchase:<time>`), or { error, line } when a kept line can't be saved yet.
   * Its order's shipping (tax included) and discount are the order's; items get their full price (each one's share
   * of the discount is worked out from the order: data.js syncPaid).
   */
  purchase() {
    const t = this.totals();
    const out = [];
    for (const l of this.lines) {
      if (!l.keep || !l.alloc) continue;
      const at = this.lines.indexOf(l);
      if (l.choice === "search") return { error: `"${l.name}": choose what it is.`, line: at };
      const t = /** @type {any} */ (this.cat.targetOf(l));
      if (!t) continue;
      if (isBundle(l)) {
        const why = this.cat.bundleProblem(l);
        if (why) return { error: `"${l.newName || l.name || "Bundle"}": ${why}.`, line: at };
      } else if (t.kind === "new" && (!t.name || (l.choice !== "new:universal" && !t.baseId)))
        return { error: `"${l.name}": choose its game and give it a name.`, line: at };
      const a = l.alloc;
      out.push({
        target: t,
        replace: l.replace,
        ...(l.again ? { again: true } : {}),
        paid: {
          price: a.price,
          currency: this.curOf(l),
          date: this.o.date || "",
          url: this.o.url,
          ...(variantOf(l) ? { variant: variantOf(l) } : {}),
          ...(l.ownDiscount ? { discount: { ...l.ownDiscount } } : {}),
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
          // paid in another currency than the order's (mixed currencies)
          ...(this.shipCurrency() !== o.currency ? { shippingCurrency: this.shipCurrency() } : {}),
          discount: this.discGross(),
          ...(this.discCurrency() !== o.currency ? { discountCurrency: this.discCurrency() } : {}),
          unfinished: !!o.unfinished,
          unfinishedNote: o.unfinished ? String(o.unfinishedNote || "").trim() : "",
          // what's saved adds up: without the products you skipped
          total: t.lessSkipped && t.ok ? t.expected : o.total,
        },
        lines: out,
      },
    };
  }
}
