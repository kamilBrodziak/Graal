// <g-model-numbers>: the Numbers tab – filament, minimum bed, parts and plates, print settings (filled from the
// model's files: re-reading them changes a number only while it's still what was read), and the template's
// variables (empty: the template's default, grey). They're {{name}} in the template.
import { Component } from '../../../../core/ui/component/component.js';
import { BASE, tr } from '../../../../core/lang.js';
import { mp, template } from '../../model-data.js';

const AUTO = ['bedX', 'bedY', 'parts', 'plates'];

export class ModelNumbers extends Component {
    static sheets = ['../model.css'];
    mp = mp;

    get stats() {
        return mp.model.stats;
    }

    get filamentHint() {
        return mp.model.stats.filamentEstimated ? this.labels.filamentEstimated : this.labels.filamentFrom;
    }

    get autos() {
        return AUTO.map(id => ({ id, label: this.labels[`stat_${id}`], value: mp.model.stats[id] ?? '' }));
    }

    get vars() {
        mp.rev;
        const lang = mp.lang;
        return (template().vars || []).map((v, i) => ({
            key: `${v.id}:${i}`,
            id: v.id,
            label: v.label || v.id,
            placeholder: tr(v, 'default', lang) || '',
            base: lang !== BASE ? mp.model.vars?.[v.id] || tr(v, 'default', lang) : undefined,
            fieldKey: `var:${v.id}`,
        }));
    }

    setFilament(e) {
        mp.model.stats.filament = e.currentTarget.value;
        delete mp.model.stats.filamentEstimated;
    }

    setStat(e, { a }) {
        mp.model.stats[a.id] = e.currentTarget.value;
    }
}
