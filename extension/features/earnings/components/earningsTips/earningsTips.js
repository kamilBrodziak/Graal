// <g-earnings-tips>: Models › Tips – what you got after PayPal's fees, which models and sites the tips came from, over
// time, and a table of every tip. Import from PayPal… opens <g-earnings-import> (open by itself while there are no tips),
// Add a tip… a form for the ones that came another way. A tip through a plain link has no model; a test one (a
// 4-character code) is listed but not counted.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { tips, money, currency, convert, ofYear, yearIn, timeBars, ratesFor, removeTip } from '../../earnings-data.js';
import { tipTotals, yearsOf } from '../../book.js';
import { tally } from '../../../stats/tally.js';

/** the models listed under From which model */
const TOP = 15;

export class EarningsTips extends Component {
    static sheets = ['../earnings.css'];
    static uses = { 'g-models-head': '../../../models/components/modelsHead/modelsHead.js' };
    /** "import", "add" or "" */
    panel = '';
    /** the tip asked about before it's removed (its id; null: none) */
    asking = null;

    get all() {
        return tips();
    }

    get shown() {
        return ofYear(this.all);
    }

    get counted() {
        return this.shown.filter(r => !r.test);
    }

    get years() {
        return yearsOf(this.all);
    }

    get year() {
        return yearIn(this.all);
    }

    get none() {
        return !this.all.length;
    }

    get importing() {
        return this.panel === 'import';
    }

    get adding() {
        return this.panel === 'add';
    }

    get tiles() {
        const t = tipTotals(this.shown, currency(), convert);
        const L = this.labels;
        return [
            { id: 'net', k: L.st_net, v: money(t.net), s: L.st_netHint },
            { id: 'count', k: L.st_count, v: String(t.count) },
            { id: 'average', k: L.st_average, v: money(t.average) },
            { id: 'fees', k: L.st_fees, v: money(t.fees) },
        ];
    }

    get models() {
        return tally(
            this.counted,
            r => r.model || r.name,
            r => this.inMain(r)
        )
            .slice(0, TOP)
            .map(r => {
                const one = this.counted.find(x => (x.model || x.name) === r.key);
                return { key: r.key, name: one.name || this.labels.noModel, link: this.hrefOf(one), sub: `× ${r.count}`, value: Math.max(0, r.value), text: money(r.value) };
            });
    }

    get sites() {
        return tally(
            this.counted,
            r => r.site,
            r => this.inMain(r)
        ).map(r => ({ key: r.key, name: r.key ? this.labels[`site_${r.key}`] : this.labels.noSite, sub: `× ${r.count}`, value: Math.max(0, r.value), text: money(r.value) }));
    }

    get time() {
        return timeBars(this.counted, r => this.inMain(r));
    }

    get rows() {
        return this.shown.map(r => ({
            key: r.id,
            date: r.at ? fmtDate(r.at) : '–',
            name: r.name || this.labels.noModel,
            nameCls: r.name ? '' : 'muted',
            href: this.hrefOf(r),
            // a plain link's tip: the donation button's own text
            text: r.name ? '' : r.text,
            test: r.test,
            refunded: r.refunded,
            where: [r.site && this.labels[`site_${r.site}`], r.by].filter(Boolean).join(' · '),
            gross: money(r.gross, r.currency),
            fee: r.fee ? money(r.fee, r.currency) : '–',
            net: money(r.net, r.currency),
            own: !r.text && r.by !== 'PayPal',
            asking: r.id === this.asking,
            cls: r.id === this.asking ? 'tiprow open' : 'tiprow',
            ask: format(this.labels.removeAsk, { amount: money(r.gross, r.currency), date: r.at ? fmtDate(r.at) : '–' }),
        }));
    }

    connectedCallback() {
        // it stays open after the first tips came in: it says what did
        if (this.none) this.panel = 'import';
        ratesFor(this.all);
    }

    openImport() {
        this.panel = 'import';
    }

    openAdd() {
        this.panel = 'add';
    }

    closePanel() {
        this.panel = '';
    }

    askRemove(e, { r }) {
        this.asking = r.key;
    }

    cancelAsk() {
        this.asking = null;
    }

    takeOut(e, { r }) {
        this.asking = null;
        removeTip(r.key);
    }

    hrefOf(r) {
        return r.model ? `#/model/${encodeURIComponent(r.model)}` : '';
    }

    inMain(r) {
        return convert(r.net, r.currency, currency(), r.at);
    }
}
