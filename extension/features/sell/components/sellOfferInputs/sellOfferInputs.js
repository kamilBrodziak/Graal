// <g-sell-offer-inputs offer={offer} inputs={list}>: some of the sell template's inputs as an offer has them – a tick
// (one following the offer's sleeves says auto; ↺ follows them again) or a text of your own.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { changed } from '../../sell-data.js';
import { inputValue, inputIsAuto } from '../../sections/scope.js';

export class SellOfferInputs extends Component {
    offer = prop(null);
    inputs = prop([]);
    /** the ids of the ticks that change nothing in the preview's text */
    elsewhere = prop([]);

    get rows() {
        return (this.inputs || []).map(i => {
            const own = this.offer.inputs?.[i.id];
            return {
                id: i.id,
                i,
                label: i.price ? format(this.labels.priceOf, { name: this.labelOf(i) }) : this.labelOf(i),
                isYes: i.kind === 'yesno',
                isLong: i.kind === 'longtext' || i.kind === 'lines',
                yes: i.kind === 'yesno' && !!inputValue(i, this.offer, {}),
                elsewhere: this.elsewhere.includes(i.id),
                auto: inputIsAuto(i, this.offer),
                canAuto: !!i.auto && !inputIsAuto(i, this.offer),
                value: Array.isArray(own) ? own.join('\n') : String(own ?? ''),
                placeholder: typeof i.default === 'string' ? i.default : '',
            };
        });
    }

    tick(e, { r }) {
        this.own()[r.id] = e.currentTarget.checked;
        changed(this.offer);
    }

    /** The tick follows the offer's sleeves again. */
    tickAuto(e, { r }) {
        delete this.own()[r.id];
        changed(this.offer);
    }

    setText(e, { r }) {
        const v = e.currentTarget.value;
        if (!v.trim()) delete this.own()[r.id];
        else this.own()[r.id] = r.i.kind === 'lines' ? v.split('\n') : v;
        changed(this.offer);
    }

    /** An input's name in the app's language, the offer's facts in its {{variables}} ("👥 2–4 players"). */
    labelOf(i) {
        const label = i.i18n?.[currentLanguage()]?.label || i.label || i.id;
        return label.replace(/\{\{(\w+)\}\}/g, (m, k) => this.offer.about?.[k] || '…');
    }

    own() {
        this.offer.inputs ||= {};
        return this.offer.inputs;
    }
}
