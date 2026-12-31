// <g-settings-delivery>: Settings › Delivery – how you send what you sell: the carriers, each used or not, with its parcel
// sizes, their prices and the day the prices are from. Graal's own list (features/sell/delivery.js) with your changes on
// top: edit one, remove it (Removed puts it back), add your own, go back to Graal's. Also the room for packing added to a
// game's box when an offer's size is suggested. Saved in delivery.json.
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal, fmtDate } from '../../../../core/ui/dom.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { newId } from '../../../../core/id.js';
import { rs } from '../../../../app/reactive-state.js';
import { formatMoney } from '../../../games/costs.js';
import { carrierList, carrierName, packingOf, resetCarrier, newSize, sizeText } from '../../../sell/delivery.js';
import { persistDelivery } from '../../settings-data.js';

const today = () => new Date().toISOString().slice(0, 10);
const number = v => (v === '' || !(Number(v) >= 0) ? null : Number(v));

export class SettingsDelivery extends Component {
    /** the carrier edited */
    editing = '';
    newName = '';
    showRemoved = false;

    get all() {
        return carrierList(rs.delivery);
    }

    get rows() {
        return this.all
            .filter(c => !c.removed)
            .map(c => {
                const open = this.editing === c.id;
                const priced = c.sizes.filter(s => typeof s.price === 'number');
                return {
                    id: c.id,
                    c,
                    open,
                    cls: c.on ? '' : 'off',
                    title: carrierName(c, currentLanguage()),
                    prices: priced.map(s => ({ key: s.id, name: s.name, price: formatMoney(s.price, c.currency), hint: [sizeText(s), s.kg ? `${s.kg} kg` : ''].filter(Boolean).join(', ') })),
                    noPrice: !priced.length,
                    from: c.checked ? fmtDate(c.checked) : '',
                    editLabel: open ? this.labels.done : this.labels.edit,
                    names: LANGS.map(l => ({ id: l.id, label: format(this.labels.nameIn, { lang: l.label }), value: l.id === BASE ? c.name : c.names[l.id] || '', placeholder: c.name })),
                    sizes: c.sizes.map(s => ({ key: s.id, s, sides: [0, 1, 2].map(n => ({ n, value: s.box?.[n] || '' })) })),
                };
            });
    }

    get removed() {
        return this.all.filter(c => c.removed).map(c => ({ id: c.id, name: carrierName(c, currentLanguage()), own: !c.builtIn }));
    }

    get removedLabel() {
        return format(this.labels.removed, { n: this.removed.length });
    }

    get packing() {
        return packingOf(rs.delivery);
    }

    get canAdd() {
        return !!this.newName.trim();
    }

    setOn(e, { r }) {
        this.edit(r.id).on = e.detail;
    }

    flipEdit(e, { r }) {
        this.editing = r.open ? '' : r.id;
    }

    setName(e, { r, l }) {
        const v = e.currentTarget.value.trim();
        if (l.id === BASE) this.edit(r.id).name = v || r.c.name;
        else this.edit(r.id).names = { ...r.c.names, [l.id]: v };
    }

    setChecked(e, { r }) {
        this.edit(r.id).checked = e.currentTarget.value;
    }

    setSizeName(e, { r, z }) {
        this.setSize(r, z, { name: e.currentTarget.value.trim() });
    }

    setSide(e, { r, z, d }) {
        const box = [0, 1, 2].map(n => Number(z.s.box?.[n]) || 0);
        box[d.n] = number(e.currentTarget.value) || 0;
        this.setSize(r, z, { box });
    }

    setKg(e, { r, z }) {
        this.setSize(r, z, { kg: number(e.currentTarget.value) || undefined });
    }

    setPrice(e, { r, z }) {
        this.setSize(r, z, { price: number(e.currentTarget.value) });
        this.edit(r.id).checked = today();
    }

    dropSize(e, { r, z }) {
        this.setSizes(
            r,
            r.c.sizes.filter(s => s.id !== z.key)
        );
    }

    addSize(e, { r }) {
        this.setSizes(r, [...r.c.sizes, newSize()]);
    }

    reset(e, { r }) {
        resetCarrier(rs.delivery, r.id);
        persistDelivery();
    }

    takeOff(e, { r }) {
        this.edit(r.id).removed = true;
        this.editing = '';
    }

    flipRemoved() {
        this.showRemoved = !this.showRemoved;
    }

    putBack(e, { x }) {
        delete this.edit(x.id).removed;
    }

    async deleteOwn(e, { x }) {
        const ok = await confirmModal(format(this.labels.deleteAsk, { name: x.name }), { title: this.labels.deleteTitle, ok: this.labels.deleteOk });
        if (!ok) return;
        delete rs.delivery.carriers[x.id];
        persistDelivery();
    }

    typeName(e) {
        this.newName = e.currentTarget.value;
    }

    addOwn() {
        const name = this.newName.trim();
        if (!name) return;
        const id = newId('d');
        (rs.delivery.carriers ||= {})[id] = { name, kind: 'other', currency: rs.settings.currency || 'PLN', on: true, checked: today(), sizes: [newSize()] };
        this.newName = '';
        this.editing = id;
        persistDelivery();
    }

    setPacking(e) {
        rs.delivery.packing = number(e.currentTarget.value) || 0;
        persistDelivery();
    }

    setSize(r, z, change) {
        this.setSizes(
            r,
            r.c.sizes.map(s => (s.id === z.key ? { ...s, ...change } : s))
        );
    }

    setSizes(r, sizes) {
        this.edit(r.id).sizes = JSON.parse(JSON.stringify(sizes));
    }

    /** Your changes to a carrier (made when first changed), saved a moment later. */
    edit(id) {
        rs.delivery.carriers ||= {};
        rs.delivery.carriers[id] ||= {};
        persistDelivery();
        return rs.delivery.carriers[id];
    }
}
