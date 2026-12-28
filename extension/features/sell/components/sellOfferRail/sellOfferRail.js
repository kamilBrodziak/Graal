// <g-sell-offer-rail offer={offer}>: the offer page's left column – its tabs (what it sells, price, description,
// photos, listings), each with what it holds so far (how many items, the price, where it's listed); under Description
// the outline of its sections (the one you're on marked, the ones off for this offer struck through – pick one to
// bring it up in the form).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { sv, OFFER_TABS, moneyText, coverOf } from '../../sell-data.js';
import { offerState } from '../../offers.js';
import { recordShows, ownSection, templateChanged } from '../../../templates/sections.js';
import { offerSections, pickOfferSection } from '../../offer-sections.js';

export class SellOfferRail extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);
    sv = sv;

    get cover() {
        return coverOf(this.offer);
    }

    /** The tabs up to Description: its sections' outline goes right under it, then the other tabs. */
    get tabsUpToSections() {
        return this.tabs.slice(0, OFFER_TABS.indexOf('description') + 1);
    }

    get tabsAfterSections() {
        return this.tabs.slice(OFFER_TABS.indexOf('description') + 1);
    }

    get onDescription() {
        return sv.otab === 'description';
    }

    get outline() {
        const o = this.offer;
        return offerSections(o).map(sec => {
            const off = !recordShows(o, sec);
            const own = !!ownSection(o, sec.id);
            const changed = templateChanged(o, sec);
            return {
                id: sec.id,
                name: sec.name || sec.id,
                hint: [off ? this.labels.offHere : '', changed ? this.labels.templateChanged : own ? this.labels.ownText : ''].filter(Boolean).join(' · '),
                cls: { oi: true, on: sec.id === sv.sec, off, own, changed },
            };
        });
    }

    get tabs() {
        const o = this.offer;
        const st = offerState(o);
        const counts = {
            contents: String((o.items || []).length + (o.inserts || []).length),
            price: moneyText(o.price?.amount, o.price?.currency, currentLanguage()),
            listings: st.sold ? this.labels.sold : st.listed ? String(st.listed) : '',
        };
        return OFFER_TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: counts[id] || '', warn: id === 'price' && !counts.price }));
    }

    get state() {
        const st = offerState(this.offer);
        return st.sold ? this.labels.stateSold : st.draft ? this.labels.stateDraft : format(this.labels.stateListed, { n: st.listed });
    }

    pick(e, { o }) {
        pickOfferSection(o.id, { scroll: true });
    }

    pickTab(e) {
        sv.otab = e.detail;
        const top = this.getBoundingClientRect().top + scrollY - 20;
        if (scrollY > top) scrollTo({ top: Math.max(0, top) });
    }
}
