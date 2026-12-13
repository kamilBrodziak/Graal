// <g-sell-offer-details offer={offer}>: what the offer's description says beyond its contents – the game's facts the
// template shows (players, play time, age…) and the template's sections for this offer (one switched off; its items
// ticked: the condition, delivery and its prices) – the ones for its type of offer (an insert has no condition of a
// played game, a game no availability of copies…).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { localizeTemplate } from '../../../../core/lang.js';
import { forType } from '../../template.js';
import { latestSellTemplate } from '../../../../app/state.js';
import { toast } from '../../../../core/ui/dom.js';
import { changed, fillFacts } from '../../sell-data.js';

const FACTS = ['players', 'playtime', 'age', 'year', 'publisher', 'bggUrl'];
/** The kinds of section an offer switches on or off (and ticks the items of). */
const SECTION_KINDS = ['condition', 'delivery', 'payment', 'list', 'sleeves', 'insert', 'about', 'stock', 'text'];
const snippet = text => {
    const t = String(text || '')
        .replace(/\s+/g, ' ')
        .trim();
    return t.length > 48 ? `${t.slice(0, 47)}…` : t;
};

export class SellOfferDetails extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    offer = prop(null);

    get facts() {
        const about = this.offer.about || {};
        return FACTS.map(id => ({ id, label: this.labels[`fact_${id}`], value: about[id] || '' }));
    }

    /** The template's sections for this type of offer with what it can change: on / off, and the items of an item section. */
    get sections() {
        const t = localizeTemplate(latestSellTemplate('sell'), currentLanguage());
        const own = this.offer.sections || {};
        const type = this.offer.type || 'game';
        return t.sections
            .filter(s => SECTION_KINDS.includes(s.kind) && forType(s, type))
            .map(s => {
                const st = own[s.id] || {};
                return {
                    id: s.id,
                    st,
                    on: !st.off,
                    // a text without a heading: its first words
                    name: `${s.icon ? `${s.icon} ` : ''}${s.heading || (s.kind === 'text' && snippet(s.text)) || s.id}`,
                    items: (s.items || [])
                        .filter(it => forType(it, type))
                        .map(it => ({
                            key: it.id,
                            sid: s.id,
                            id: it.id,
                            // the facts it shows, as this offer has them (a placeholder stays while it hasn't)
                            text: String(it.text || '').replace(/\{\{(\w+)\??\}\}/g, (m, k) => this.offer.about?.[k] || m),
                            on: st.items?.[it.id] ?? it.on !== false,
                            price: s.kind === 'delivery',
                            priceValue: st.prices?.[it.id] ?? '',
                            pricePlaceholder: it.price || this.labels.price,
                        })),
                };
            });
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

    toggleSection(e, { s }) {
        this.section(s.id).off = !e.detail;
        changed(this.offer);
    }

    toggleItem(e, { it }) {
        (this.section(it.sid).items ||= {})[it.id] = e.target.checked;
        changed(this.offer);
    }

    setItemPrice(e, { it }) {
        const prices = (this.section(it.sid).prices ||= {});
        if (e.target.value.trim()) prices[it.id] = e.target.value;
        else delete prices[it.id];
        changed(this.offer);
    }

    /** The offer's own settings for a template section (made when first changed). */
    section(id) {
        return ((this.offer.sections ||= {})[id] ||= {});
    }
}
