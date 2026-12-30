// <g-model-numbers>: the Numbers tab – filament, minimum bed, parts and plates, print settings (filled from the
// model's files: re-reading them changes a number only while it's still what was read). What the template asks for
// on each model (its inputs) is on the Description tab, with the section that reads it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { modelDir } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { densityOf, usedKey } from '../../../filaments/filaments.js';
import { usedIn } from '../../files.js';
import { mp, isUnsaved } from '../../model-data.js';

const AUTO = ['bedX', 'bedY', 'parts', 'plates'];

export class ModelNumbers extends Component {
    static uses = {
        'g-filament-field': '../../../filaments/components/filamentField/filamentField.js',
        'g-slice-button': '../../../slicing/components/sliceButton/sliceButton.js',
        'g-slice-errors': '../../../slicing/components/sliceErrors/sliceErrors.js',
    };
    static sheets = ['../model.css'];
    mp = mp;

    get on() {
        return features();
    }

    get stats() {
        return mp.model.stats;
    }

    get filamentHint() {
        return mp.model.stats.filamentEstimated ? this.labels.filamentEstimated : this.labels.filamentFrom;
    }

    /** The filaments its 3MFs name (<g-filament-field> suggests yours from them). */
    get readUsed() {
        const files = toRaw(mp.model.files);
        if (!files?.threeMf?.length) return null;
        return async () => {
            const { grams = {}, estimated } = toRaw(mp.model.files).analysis || {};
            // the grams a sliced file has itself, else what Slice or the estimate found
            return (await usedIn(await modelDir(files), files.threeMf)).map(u => (u.grams || !grams[usedKey(u)] ? u : { ...u, grams: grams[usedKey(u)], estimated }));
        };
    }

    /** The files were read again (or sliced): their filaments are too. */
    get readAt() {
        return mp.model.files?.analysis?.at || '';
    }

    /** Slice: a model that's saved, for its 3MFs. */
    get models() {
        return isUnsaved() ? [] : [mp.model];
    }

    /** Its folder or 3MFs changed, or were read again. */
    get filesRev() {
        const { folder, threeMf = [] } = mp.model.files || {};
        return [folder, this.readAt, ...threeMf].join('|');
    }

    get filamentTag() {
        return mp.model.stats.filamentEstimated ? this.labels.estimate : this.labels.from3mf;
    }

    get filamentCls() {
        return mp.model.stats.filamentEstimated ? 'approx' : '';
    }

    /** You typed another weight than the files': theirs, to compare or use. */
    get filesSay() {
        const { files, stats } = mp.model;
        const read = files?.auto?.filament;
        if (!read || !stats.filament || stats.filament === read) return '';
        return format(this.labels.filesSay, { g: `${files.analysis?.estimated ? '~' : ''}${read}` });
    }

    get autos() {
        return AUTO.map(id => ({ id, label: this.labels[`stat_${id}`], value: mp.model.stats[id] ?? '' }));
    }

    setFilament(e) {
        mp.model.stats.filament = e.currentTarget.value;
        delete mp.model.stats.filamentEstimated;
    }

    useFiles() {
        const { files, stats } = mp.model;
        stats.filament = files.auto.filament;
        if (files.analysis?.estimated) stats.filamentEstimated = true;
        else delete stats.filamentEstimated;
    }

    /** Another filament: an estimated weight follows its density. */
    filamentsChanged() {
        const { stats, files } = mp.model;
        const density = densityOf(rs.settings.filaments, mp.model);
        const before = files?.analysis?.density;
        if (!stats.filamentEstimated || !density || !before || density === before) return;
        stats.filament = String(Math.round((Number(stats.filament) * density) / before));
        files.analysis.density = density;
        // as if it was read: Re-read files still changes it
        if (files.auto) files.auto.filament = stats.filament;
    }

    setStat(e, { a }) {
        mp.model.stats[a.id] = e.currentTarget.value;
    }
}
