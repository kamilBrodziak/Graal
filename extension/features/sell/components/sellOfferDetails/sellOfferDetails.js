// <g-sell-offer-details offer={offer}>: what the offer's description says beyond its contents – the game's facts the
// template shows (players, play time, age…) and the template's sections for this type of offer, a card each
// (<g-sell-offer-section>: on / off, its ticks and prices, Edit for this offer).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { changed, fillFacts } from '../../sell-data.js';
import { offerSections } from '../../offer-sections.js';

const FACTS = ['players', 'playtime', 'age', 'year', 'publisher', 'bggUrl'];

export class SellOfferDetails extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);

    get facts() {
        const about = this.offer.about || {};
        return FACTS.map(id => ({ id, label: this.labels[`fact_${id}`], value: about[id] || '' }));
    }

    /** The template's sections for this type of offer, each a card of its own. */
    get sections() {
        return offerSections(this.offer);
    }

    get canFill() {
        return !!this.offer.bggId;
    }

    get blurb() {
        return this.offer.about?.blurb || '';
    }

    setBlurb(e) {
        (this.offer.about ||= {}).blurb = e.target.value;
        changed(this.offer);
    }

    fillFromBgg() {
        const n = fillFacts(this.offer);
        toast(n ? format(this.labels.filled, { n }) : this.labels.nothingToFill);
    }

    setFact(e, { f }) {
        (this.offer.about ||= {})[f.id] = e.target.value;
        changed(this.offer);
    }
}
