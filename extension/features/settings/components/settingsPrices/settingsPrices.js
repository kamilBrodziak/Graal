// <g-settings-prices>: Settings › Currencies – the currencies you use (offered next to prices and for the totals; PLN,
// the rates' base, and the default one always on), the default currency, the tax added to shipping shown without it,
// and the exchange rates: NBP's rate of each purchase date (fetched and kept in rates.json) and the rates used until
// one is fetched. The tax only with Orders & prices, the sell price's share with Selling too (Settings › Features).
import { Component, format } from '../../../../core/ui/component/component.js';
import { ALL_CURRENCIES } from '../../../games/rates.js';
import { state } from '../../../../app/state.js';
import { rs, dataVersion, features } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

const BASE_CURRENCY = 'PLN';

export class SettingsPrices extends Component {
    /** The parts of Graal turned on (Settings › Features): their settings show. */
    get on() {
        return features();
    }

    /** The suggested sell price's share of what you paid: with Orders & prices and Selling. */
    get sellShare() {
        return features().orders && features().sell;
    }

    get s() {
        return rs.settings;
    }

    /** Yours: PLN and the default always among them. */
    get mine() {
        const s = this.s;
        return [...new Set([BASE_CURRENCY, ...(s.currencies || []), s.currency])].filter(c => ALL_CURRENCIES.includes(c));
    }

    get all() {
        const mine = this.mine;
        return ALL_CURRENCIES.map(c => {
            const fixed = c === BASE_CURRENCY || c === this.s.currency;
            return { code: c, on: mine.includes(c), fixed, hint: fixed ? this.labels.alwaysOn : '' };
        });
    }

    get autoRates() {
        return this.s.autoRates !== false;
    }

    get stored() {
        dataVersion.value;
        return format(this.labels.stored, { n: Object.keys(state.rates?.days || {}).length });
    }

    get rates() {
        return this.mine.filter(c => c !== BASE_CURRENCY).map(c => ({ code: c, label: format(this.labels.oneIn, { c }), value: this.s.rates[c] ?? '' }));
    }

    toggleCurrency(e, { c }) {
        const on = e.currentTarget.checked;
        const mine = this.mine;
        this.s.currencies = ALL_CURRENCIES.filter(x => (x === c.code ? on : mine.includes(x)));
        persist();
    }

    setDefault(e) {
        this.s.currency = e.currentTarget.value;
        if (!this.s.currencies.includes(this.s.currency)) this.s.currencies = this.mine;
        persist();
    }

    setTax(e) {
        const v = e.currentTarget.value;
        this.s.shippingTax = v === '' ? 23 : Number(v);
        persist();
    }

    setDateOrder(e) {
        this.s.dateOrder = e.currentTarget.value;
        persist();
    }

    setSellShare(e) {
        const v = Number(e.currentTarget.value);
        this.s.sellShare = v > 0 ? v : 60;
        persist();
    }

    setAutoRates(e) {
        this.s.autoRates = e.detail;
        persist();
    }

    setRate(e, { r }) {
        const v = Number(e.currentTarget.value);
        // no rate (or none at all) isn't a rate: the one there stays
        if (!(v > 0)) {
            e.currentTarget.value = this.s.rates[r.code] ?? '';
            return;
        }
        this.s.rates[r.code] = v;
        persist();
    }
}
