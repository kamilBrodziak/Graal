// <g-game-total>: the Total tab – the amount, per play, against the tab's average and rank; what it's made of (a bar
// and a table by kind); the discounts already taken off and the shipping counted.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { view } from '../../view.js';
import { breakdown, approx, showShipping, money } from '../../games-data.js';

// colours of the parts (the bar and the table); their names are the labels part_<kind>
const PARTS = [
    ['game', 'var(--color-accent)'],
    ['standalone', 'color-mix(in srgb, var(--color-accent) 75%, var(--color-surface))'],
    ['expansion', 'color-mix(in srgb, var(--color-accent) 50%, var(--color-surface))'],
    ['upgrade', 'var(--color-info)'],
    ['bundle', 'color-mix(in srgb, var(--color-info) 50%, var(--color-surface))'],
    ['sleeves', 'var(--color-chart-amber)'],
    ['insert', 'var(--color-chart-violet)'],
];

export class GameTotal extends Component {
    static sheets = ['../games.css'];
    game = prop();

    get b() {
        return breakdown(this.game);
    }

    get total() {
        return money(this.b.total, view.currency, approx(this.b.exact));
    }

    get perPlay() {
        return this.b.plays ? money(this.b.total / this.b.plays, view.currency) : '';
    }

    get perPlayNote() {
        return format(this.labels.perPlay, { n: this.b.plays });
    }

    get avgNote() {
        return format(this.labels.ofAverage, { avg: this.avgText });
    }

    get rank() {
        return format(this.labels.rank, { rank: this.b.rank, of: this.b.ranked });
    }

    get avg() {
        return this.b.average ? Math.round((this.b.total / this.b.average) * 100) : 0;
    }

    get avgText() {
        return money(this.b.average, view.currency);
    }

    get parts() {
        const b = this.b;
        const share = a => `${Math.round((a / b.total) * 100)}%`;
        return PARTS.map(([k, color]) => {
            const label = this.labels[`part_${k}`];
            const ps = b.parts.filter(p => p.kind === k);
            const amount = ps.reduce((a, p) => a + p.amount, 0);
            return {
                k,
                label,
                amount,
                n: ['sleeves', 'insert'].includes(k) ? '' : String(ps.length),
                money: money(amount, view.currency),
                share: share(amount),
                title: `${label}: ${share(amount)}`,
                bar: `width: ${share(amount)}; background: ${color}`,
                sq: `background: ${color}`,
            };
        }).filter(x => x.amount > 0);
    }

    get discount() {
        return this.b.discount ? money(this.b.discount, view.currency, '−') : '–';
    }

    get shipping() {
        return showShipping() && this.b.shipping ? money(this.b.shipping, view.currency, '+') : '–';
    }

    get shippingNote() {
        return showShipping() ? this.labels.shippingIn : this.labels.shippingOff;
    }
}
