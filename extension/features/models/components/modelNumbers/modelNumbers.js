// <g-model-numbers>: the Numbers tab – filament, minimum bed, parts and plates, print settings (filled from the
// model's files: re-reading them changes a number only while it's still what was read). What the template asks for
// on each model (its inputs) is on the Description tab, with the section that reads it.
import { Component } from '../../../../core/ui/component/component.js';
import { mp } from '../../model-data.js';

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

    setFilament(e) {
        mp.model.stats.filament = e.currentTarget.value;
        delete mp.model.stats.filamentEstimated;
    }

    setStat(e, { a }) {
        mp.model.stats[a.id] = e.currentTarget.value;
    }
}
