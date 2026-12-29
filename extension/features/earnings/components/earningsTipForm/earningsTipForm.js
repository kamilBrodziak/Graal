// <g-earnings-tip-form onclose={…}>: Add a tip… – one that didn't come through PayPal (Revolut, buycoffee.to, cash): when,
// how much, where it came through and, if you know it, the model. Fires `close` when done.
import { Component, track } from '../../../../core/ui/component/component.js';
import { isoToday } from '../../../../app/state.js';
import { findGames } from '../../../sell/sell-data.js';
import { addTip, currency, currencies } from '../../earnings-data.js';

export class EarningsTipForm extends Component {
    static sheets = ['../earnings.css'];
    draft = track({ at: isoToday(), amount: null, currency: '', by: '', model: '' });

    get currencyList() {
        return currencies().map(id => ({ id }));
    }

    get findModel() {
        return q => findGames(q, 'insert');
    }

    get cantSave() {
        return !this.draft.at || !(this.draft.amount > 0);
    }

    connectedCallback() {
        this.draft.currency = currency();
    }

    setText(e) {
        this.draft[e.currentTarget.name] = e.currentTarget.value.trim();
    }

    setAmount(e) {
        this.draft.amount = Number(e.currentTarget.value) || null;
    }

    pickModel(e) {
        this.draft.model = e.detail.model;
    }

    /** A name typed that isn't a model picked: the tip has none. */
    typeModel() {
        this.draft.model = '';
    }

    save() {
        if (this.cantSave) return;
        addTip({ ...this.draft });
        this.done();
    }

    done() {
        this.dispatch('close');
    }
}
