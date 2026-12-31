// <g-sell-offer-condition offer={offer}>: the condition of what's sold – how much it was played (<g-sell-offer-plays>) and
// the template's ticks about it (complete, sleeved, a smoke-free home…).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { conditionSection, usedInputs } from '../../offer-sections.js';

export class SellOfferCondition extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);

    get section() {
        return conditionSection(this.offer);
    }

    get inputs() {
        return this.section ? usedInputs(this.offer, this.section) : [];
    }
}
