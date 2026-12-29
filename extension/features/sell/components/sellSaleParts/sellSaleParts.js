// <g-sell-sale-parts lines={[{ id, name, thumb, qty, max, on, main }]} onqty={…}>: what a sale is of, a line each with how many went:
// the thing sold (`main`: no tick) and its expansions and upgrades, unticked when you kept them. With one of it there's
// nothing to type (max: null – as many as you like). Fires `qty` with { id, qty } (0: kept). In the forms that record a
// sale and on an offer's Listings tab.
import { Component, prop, format } from '../../../../core/ui/component/component.js';

export class SellSaleParts extends Component {
    lines = prop([]);

    get rows() {
        return this.lines.map(l => {
            const several = l.max === null || l.max > 1;
            return {
                ...l,
                max: l.max ?? undefined,
                several,
                // no picture: as on the Games page
                mark: l.main ? '?' : '★',
                cls: l.main ? 'line main' : 'line',
                of: several && l.max !== null ? format(this.labels.of, { n: l.max }) : '',
                title: format(this.labels.qtyTitle, { name: l.name }),
            };
        });
    }

    flip(e, { r }) {
        const l = this.lines.find(x => x.id === r.id);
        this.tell(r.id, r.on ? 0 : l.take || (l.max ?? 1));
    }

    setQty(e, { r }) {
        const n = Math.max(1, Math.floor(Number(e.currentTarget.value)) || 1);
        const qty = r.max ? Math.min(n, r.max) : n;
        e.currentTarget.value = String(qty);
        this.tell(r.id, qty);
    }

    tell(id, qty) {
        this.dispatch('qty', { id, qty });
    }
}
