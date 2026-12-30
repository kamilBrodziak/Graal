// <g-filament-list>: Settings › Materials › Filament – the filaments you print with, by brand, then material, then
// colour, each colour with its own price per kg (none: the price above the list). + Add filaments finds them in
// SpoolmanDB; one that isn't there is typed in.
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { persist } from '../../../settings/settings-data.js';
import { filamentName, findProducts, grouped, swatchOf } from '../../filaments.js';
import { addFilament, dropFilament, fl, loadProducts, mineOf, myBrand, myFilaments, openSearch, usesOf } from '../../filaments-data.js';

/** The products listed at once: the rest by typing more. */
const SHOWN = 60;
const EMPTY = { brand: '', material: '', name: '', color: '#808080' };

export class FilamentList extends Component {
    static sheets = ['../filaments.css'];
    fl = fl;
    own = { ...EMPTY };
    typing = false;

    /** Prices only with Orders & prices. */
    get prices() {
        return features().orders;
    }

    get basePrice() {
        return rs.settings.filamentPerKg ?? '';
    }

    get priceHead() {
        return format(this.labels.price, { c: rs.settings.currency });
    }

    get brands() {
        return grouped(myFilaments(), myBrand()).map(b => ({
            ...b,
            materials: b.materials.map(m => ({
                ...m,
                samePrice: this.prices && this.spreads(m.filaments),
                rows: m.filaments.map(f => ({ id: f.id, f, swatch: swatchOf(f.colors), removeHint: format(this.labels.removeHint, { name: filamentName(f) }) })),
            })),
        }));
    }

    get found() {
        return fl.products ? findProducts(fl.products, fl.q, myBrand()) : [];
    }

    get results() {
        return this.found.slice(0, SHOWN).map((p, i) => ({ key: `${i}:${filamentName(p)}`, p, name: filamentName(p), swatch: swatchOf(p.colors), on: !!mineOf(p) }));
    }

    get more() {
        const n = this.found.length - SHOWN;
        return n > 0 ? format(this.labels.more, { n }) : '';
    }

    get nothing() {
        return !!fl.products && !!fl.q.trim() && !this.found.length;
    }

    get errorText() {
        return fl.error ? format(this.labels.failed, { error: fl.error }) : '';
    }

    get cantAdd() {
        return !this.own.brand.trim() || !this.own.material.trim();
    }

    setPrice(e, { r }) {
        r.f.price = e.currentTarget.value === '' ? null : Number(e.currentTarget.value);
        persist();
    }

    /** Every colour of a material at the first price typed. */
    samePrice(e, { m }) {
        const price = m.filaments.find(f => f.price)?.price;
        for (const f of m.filaments) f.price = price;
        persist();
    }

    async drop(e, { r }) {
        const name = filamentName(r.f);
        const n = usesOf(r.f);
        const text = format(n ? this.labels.removeUsed : this.labels.removeConfirm, { name, n });
        const ok = await confirmModal(text, { title: this.labels.removeTitle, ok: this.labels.remove, cancel: this.labels.cancel });
        if (ok) dropFilament(r.f);
    }

    open() {
        openSearch();
    }

    close() {
        fl.adding = false;
        this.typing = false;
    }

    search(e) {
        fl.q = e.currentTarget.value;
    }

    retry() {
        loadProducts();
    }

    toggle(e, { r }) {
        const mine = mineOf(r.p);
        if (!mine) {
            addFilament(r.p);
            this.next();
        }
        // one something was printed with is asked about first
        else if (usesOf(mine)) {
            e.currentTarget.checked = true;
            this.drop(e, { r: { f: mine } });
        } else dropFilament(mine);
    }

    typeOwn() {
        this.typing = true;
    }

    setOwn(e) {
        this.own = { ...this.own, [e.currentTarget.name]: e.currentTarget.value };
    }

    addOwn() {
        const { brand, material, name, color } = this.own;
        addFilament({ brand: brand.trim(), material: material.trim(), name: name.trim(), colors: [color], density: null });
        this.own = { ...EMPTY, brand, material };
        fl.q = '';
    }

    /** One added: the search is empty for the next one. */
    next() {
        fl.q = '';
        this.refs.search.focus();
    }

    /** Some colours of a material have a price and others another, or none. */
    spreads(filaments) {
        return filaments.some(f => f.price) && new Set(filaments.map(f => f.price || 0)).size > 1;
    }
}
