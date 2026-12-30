// <g-settings-materials>: Settings › Materials – what a game's total adds besides what you paid (the Games page): the
// filament (times your insert model's grams): a price per kg, and the filaments you print with, each at its own price;
// and the sleeve products (brand, name, size, thickness in
// microns; the share of packs a game uses),
// in the default currency. Prices only with Orders & prices, the filament with Models too (Settings › Features).
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal } from '../../../../core/ui/dom.js';
import { newId } from '../../../../core/id.js';
import { sleeveLabel } from '../../../games/costs.js';
import { grouped } from '../../../filaments/filaments.js';
import { SLICERS } from '../../../slicing/slicers.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { persist } from '../../settings-data.js';

/** A number field's value: a number, or null when it's empty. */
const numberOf = input => (input.value === '' ? null : Number(input.value));

export class SettingsMaterials extends Component {
    static uses = { 'g-filament-list': '../../../filaments/components/filamentList/filamentList.js', 'g-preset-settings': '../../../presets/components/presetSettings/presetSettings.js' };

    /** The parts of Graal turned on (Settings › Features): their settings show. */
    get on() {
        return features();
    }

    /** Filament is for inserts: other people's or your models (its prices show with Orders & prices). */
    get filament() {
        return features().inserts;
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

    get brand() {
        return this.s.filamentBrand || '';
    }

    /** Your filaments' brands, and the one picked though none of yours is of it now. */
    get brands() {
        const names = grouped(this.s.filaments).map(b => b.name);
        return [...new Set(this.brand ? [...names, this.brand] : names)].map(name => ({ name }));
    }

    get slicer() {
        return this.s.slicer || '';
    }

    get slicers() {
        return Object.entries(SLICERS).map(([id, name]) => ({ id, name }));
    }

    setBrand(e) {
        this.s.filamentBrand = e.currentTarget.value;
        persist();
    }

    setFilament(e) {
        this.s.filamentPerKg = numberOf(e.currentTarget);
        persist();
    }

    setSlicer(e) {
        this.s.slicer = e.currentTarget.value;
        persist();
    }

    setSliceAsk(e) {
        this.s.sliceAsk = e.currentTarget.checked;
        persist();
    }

    setSliceKeep(e) {
        this.s.sliceKeep = e.currentTarget.checked;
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
