// <g-sell-offer-delivery offer={offer}>: how the offer is sent, on one line; Change opens it: the carriers you use
// (Settings › Delivery), each in the size its box needs (another one picked stays; ↺ takes the suggested one again, its
// dimensions under it), its price, and the template's other ways (personal pickup and where).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { deliveries, parcel, setDelivery, moneyText } from '../../sell-data.js';
import { carrierName, sizeText } from '../../delivery.js';
import { deliverySection, sectionInputsOf } from '../../offer-sections.js';
import { inputValue } from '../../sections/scope.js';

export class SellOfferDelivery extends Component {
    static sheets = ['../../../models/components/model.css'];
    offer = prop(null);
    open = false;

    get section() {
        return deliverySection(this.offer);
    }

    /** The ticks, then your own texts (a price of pickup is on the Description's fields). */
    get inputs() {
        const all = this.section ? sectionInputsOf(this.offer)[this.section.id] || [] : [];
        return [...all.filter(i => i.kind === 'yesno'), ...all.filter(i => i.kind !== 'yesno' && !i.price)];
    }

    get rows() {
        return deliveries(this.offer).map(d => {
            const c = d.carrier;
            return {
                id: c.id,
                d,
                name: carrierName(c, currentLanguage()),
                sizes: c.sizes.length > 1 ? c.sizes.map(s => ({ id: s.id, label: s.name })) : [],
                size: d.size?.id || '',
                dims: this.dimsOf(d),
                dimsCls: d.tooBig ? 'dims warn' : 'dims',
                auto: d.auto && !!d.size && c.sizes.length > 1,
                changed: !d.auto || d.ownPrice,
                price: d.price ?? '',
                currency: c.currency,
            };
        });
    }

    get summary() {
        const lang = currentLanguage();
        const sent = this.rows.filter(r => r.d.on).map(r => [r.d.size?.name ? `${r.name} ${r.d.size.name}` : r.name, moneyText(r.d.price, r.currency)].filter(Boolean).join(', '));
        const others = this.inputs.filter(i => i.kind === 'yesno' && inputValue(i, this.offer, {})).map(i => i.i18n?.[lang]?.label || i.label);
        return [...sent, ...others].join(' · ') || this.labels.none;
    }

    get openLabel() {
        return this.open ? this.labels.done : this.labels.change;
    }

    get parcelNote() {
        const p = parcel(this.offer);
        if (!p.box) return this.labels.noBox;
        const box = `${p.box.join(' × ')} cm`;
        return p.kg ? format(this.labels.parcel, { box, kg: p.kg }) : format(this.labels.parcelNoKg, { box });
    }

    flip() {
        this.open = !this.open;
    }

    setOn(e, { r }) {
        setDelivery(this.offer, r.id, { on: e.currentTarget.checked });
    }

    pickSize(e, { r }) {
        setDelivery(this.offer, r.id, { size: e.detail, price: undefined });
    }

    setPrice(e, { r }) {
        const v = e.currentTarget.value;
        setDelivery(this.offer, r.id, { price: v === '' || !(Number(v) >= 0) ? undefined : Number(v) });
    }

    suggestedAgain(e, { r }) {
        setDelivery(this.offer, r.id, { size: undefined, price: undefined });
    }

    /** The size's dimensions and weight, or why there's none. */
    dimsOf(d) {
        const s = d.size;
        if (!s) return d.tooBig ? this.labels.tooBig : d.carrier.sizes.length ? this.labels.pickSize : '';
        const kg = s.kg || d.carrier.kg;
        const dims = [sizeText(s), kg ? format(this.labels.upTo, { kg }) : ''].filter(Boolean).join(', ');
        return d.tooBig ? `${dims} · ${this.labels.tooBig}` : dims;
    }
}
