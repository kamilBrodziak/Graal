// <g-settings-materials>: Settings › Materials – what a game's total adds besides what you paid (the Games page): the
// filament price per kg (times your insert model's grams) and the sleeve products (brand, name, size, thickness in
// microns; the share of packs a game uses),
// in the default currency. Prices only with Orders & prices, the filament with Models too (Settings › Features).
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { newId } from '../../../../core/id.js';
import { sleeveLabel } from '../../../games/costs.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

/** A number field's value: a number, or null when it's empty. */
const numberOf = input => (input.value === '' ? null : Number(input.value));

export class SettingsMaterials extends Component {
    /** The parts of Graal turned on (Settings › Features): their settings show. */
    get on() {
        return features();
    }

    /** The filament's price: an insert's cost needs inserts (other people's or your models) and Orders & prices. */
    get filament() {
        return features().inserts && features().orders;
    }

    get s() {
        return rs.settings;
    }

    get hint() {
        return format(this.labels.hint, { c: this.s.currency });
    }

    get filamentLabel() {
        return format(this.labels.filament, { c: this.s.currency });
    }

    get packPriceHead() {
        return format(this.labels.packPrice, { c: this.s.currency });
    }

    get rows() {
        return (this.s.sleeves || []).map((p, i) => ({ key: p.id || `i${i}`, p, removeHint: format(this.labels.removeHint, { name: sleeveLabel(p) }) }));
    }

    setFilament(e) {
        this.s.filamentPerKg = numberOf(e.currentTarget);
        persist();
    }

    setText(e, { r }) {
        r.p[e.currentTarget.name] = e.currentTarget.value.trim();
        persist();
    }

    setNumber(e, { r }) {
        r.p[e.currentTarget.name] = numberOf(e.currentTarget);
        persist();
    }

    async dropSleeve(e, { r }) {
        const ok = await confirmModal(format(this.labels.removeConfirm, { name: sleeveLabel(r.p) }), { title: this.labels.removeTitle, ok: this.labels.remove, cancel: this.labels.cancel });
        if (!ok) return;
        const list = this.s.sleeves;
        list.splice(list.indexOf(r.p), 1);
        persist();
    }

    addSleeve() {
        const list = this.s.sleeves;
        const last = list.at(-1);
        list.push({ id: newId('sl'), brand: last?.brand || '', name: '', size: '', microns: last?.microns ?? null, perPack: 100, packPrice: null });
        persist();
    }
}
