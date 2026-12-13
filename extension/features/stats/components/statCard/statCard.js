// <g-stat-card card={c}>: one statistic on the Stats page – its name, its modes (Years / Months…), and what it shows:
// figure tiles, columns over time, ranked lists with bars, a value to type (your target per play). While Customize
// is on it has its switch: a card turned off is shown faded then, and not at all otherwise.
// `card`: { id, heading, hint?, note?, empty?, modes?: [{ id, label }], mode?, tiles?, cols?, columns?: [{ key,
// label, value, text }], lists?: [{ id, head?, rows: [{ key, name, link?, sub?, value, text }] }], input?: { value,
// label, placeholder, set(value) } }.
import { Component, prop } from '../../../../core/ui/component/component.js';
import { view, isShown, setShown, setMode } from '../../stats-data.js';

/** A bar's share of the largest in its list or chart. */
const share = (v, max) => (max > 0 ? Math.max(0, (v / max) * 100) : 0);

export class StatCard extends Component {
    card = prop();

    get customize() {
        return view.customize;
    }

    get shown() {
        return isShown(this.card.id);
    }

    get cardCls() {
        return this.shown ? 'card scard' : 'card scard off';
    }

    get modeTabs() {
        return this.card.modes || [];
    }

    get hasModes() {
        return this.modeTabs.length > 1;
    }

    get hasTiles() {
        return !this.card.empty && (this.card.tiles || []).length > 0;
    }

    get cols() {
        return this.card.cols || Math.min(4, (this.card.tiles || []).length) || 3;
    }

    get columns() {
        const list = this.card.columns || [];
        const max = Math.max(0, ...list.map(c => c.value));
        return list.map(c => ({ ...c, style: { height: `${Math.max(c.value ? 3 : 0, share(c.value, max))}%` } }));
    }

    get hasColumns() {
        return !this.card.empty && this.columns.length > 0;
    }

    get lists() {
        if (this.card.empty) return [];
        // a list with no rows and nothing to say about it (the worst value when the best already has them all) goes
        return (this.card.lists || [])
            .filter(l => l.rows.length || l.empty)
            .map(l => {
                const max = Math.max(0, ...l.rows.map(r => r.value));
                return { ...l, rows: l.rows.map(r => ({ ...r, style: { width: `${share(r.value, max)}%` } })), none: !l.rows.length && !!l.empty };
            });
    }

    get input() {
        return this.card.input || null;
    }

    pickMode(e) {
        setMode(this.card.id, e.detail);
    }

    flip(e) {
        setShown(this.card.id, e.detail);
    }

    typed(e) {
        this.card.input.set(e.currentTarget.value);
    }
}
