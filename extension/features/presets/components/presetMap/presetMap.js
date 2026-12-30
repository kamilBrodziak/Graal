// <g-preset-map missing>: the filaments your 3MFs name, and another one to use in a filament's place (the colours in the
// 3MFs stay): the ones for the printer picked, else for the printers of the 3MFs with it. missing: only the ones that aren't in your slicer (the preview).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { SLICERS } from '../../../slicing/slicers.js';
import { rs } from '../../../../app/reactive-state.js';
import { offeredFor, pickedPrinter, pr, setFilament } from '../../presets-data.js';

const MOST = 40;

export class PresetMap extends Component {
    missing = prop(false);

    get rows() {
        const map = rs.settings.presetMap || {};
        const { labels } = this;
        const families = new Set(pr.used.map(u => u.family));
        return pr.used
            .filter(u => u.kind === 'filament' && (!this.missing || !u.found))
            .map(u => ({
                ...u,
                sub: [families.size > 1 ? SLICERS[u.family] : '', format(labels.files, { n: u.count })].filter(Boolean).join(' · '),
                to: map[u.id] || '',
                without: u.found ? labels.same : labels.leave,
                gone: !u.found && !map[u.id],
                other: this.isOther(u, map[u.id] || u.name),
                find: q => this.search(u, q),
            }));
    }

    get empty() {
        return !this.rows.length;
    }

    /** (the field calls it: held to this component) */
    get ownNote() {
        const { yours } = this.labels;
        return c => (c.own ? yours : '');
    }

    choices(u) {
        const picked = pickedPrinter(u.family);
        const printers = picked.length ? picked : u.printers || [];
        const all = pr.names[u.family]?.filament || [];
        return printers.length ? all.filter(c => offeredFor(u.family, c, printers)) : all;
    }

    /** Whether the filament used isn't for the printer picked. */
    isOther(u, name) {
        const picked = pickedPrinter(u.family);
        const c = picked.length && pr.names[u.family]?.filament.find(x => x.name === name);
        return !!c && !offeredFor(u.family, c, picked);
    }

    /** The filaments with these words in their name, yours first. */
    search(u, q) {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        return this.choices(u)
            .filter(c => c.name !== u.name && words.every(w => c.name.toLowerCase().includes(w)))
            .slice(0, MOST);
    }

    pick(e, { r }) {
        setFilament(r.id, e.detail.name);
    }

    typed(e, { r }) {
        const known = this.choices(r).find(c => c.name === e.detail);
        if (!e.detail || known) setFilament(r.id, e.detail);
        else e.currentTarget.resetField();
    }
}
