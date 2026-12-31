// <g-sell-offer-todo offer={offer}>: what's still open before an offer goes up – no price, no photos, how much it was
// played, whether it's complete (answered here), a parcel size. Gone once it's listed somewhere or sold, or nothing is open.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { sv, changed } from '../../sell-data.js';
import { carrierName } from '../../delivery.js';
import { offerState } from '../../offers.js';
import { offerTodo } from '../../offer-sections.js';

export class SellOfferTodo extends Component {
    offer = prop(null);

    get rows() {
        if (!offerState(this.offer).draft) return [];
        const lang = currentLanguage();
        return offerTodo(this.offer).map(x => ({
            id: x.id,
            input: x.input,
            text: format(this.labels[`todo_${x.id}`], {
                name: x.input ? x.input.i18n?.[lang]?.label || x.input.label : (x.carriers || []).map(c => carrierName(c, lang)).join(', '),
            }),
            isPhotos: x.id === 'photos',
        }));
    }

    openPhotos() {
        sv.otab = 'photos';
    }

    yes(e, { r }) {
        this.answer(r, true);
    }

    no(e, { r }) {
        this.answer(r, false);
    }

    answer(r, value) {
        (this.offer.inputs ||= {})[r.input.id] = value;
        changed(this.offer);
    }
}
