// <g-sell-sale-dialog offer={offer} onclose={…}>: Record a sale… as a popup, from an offer's page and from the offers list:
// the form (<g-sell-sale-form>) over the page. Says what became of the offer once it's recorded: how many are left, or
// that it's sold. Esc and × close it without recording; a click beside it doesn't (what's typed would be lost).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { offerName } from '../../offers.js';
import { copiesLeft } from '../../stock.js';

export class SellSaleDialog extends Component {
    offer = prop(null);
    onKey = null;

    get game() {
        return offerName(this.offer);
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.shut();
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    shut() {
        this.dispatch('close');
    }

    recorded() {
        const left = copiesLeft(this.offer);
        const L = this.labels;
        toast(left === null ? L.recorded : left ? format(L.recordedLeft, { left }) : format(L.soldOut, { game: this.game }));
        this.shut();
    }
}
