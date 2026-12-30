// <g-model-numbers>: what was read from the model's files, under them on the Files & numbers tab – filament, minimum bed,
// parts and plates as figures you click to change, the filaments, the print settings (re-reading the files changes a
// number only while it's still what was read; one you typed says what the files do). What the template asks for on each
// model (its inputs) is on the Description tab, with the section that reads it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { modelDir } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { densityOf, usedKey } from '../../../filaments/filaments.js';
import { usedIn } from '../../files.js';
import { mp, isUnsaved } from '../../model-data.js';

/** The figures shown, each the model's numbers it holds. */
const TILES = [
    { id: 'filament', ids: ['filament'], unit: 'g' },
    { id: 'bed', ids: ['bedX', 'bedY'], unit: 'mm' },
    { id: 'parts', ids: ['parts'] },
    { id: 'plates', ids: ['plates'] },
];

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

    get tiles() {
        const { files, stats } = mp.model;
        const about = !!stats.filamentEstimated;
        return TILES.map(({ id, ids, unit = '' }) => {
            const read = ids.map(x => files?.auto?.[x]);
            const values = ids.map(x => stats[x] ?? '');
            // you typed another figure than the files': theirs, to compare or use
            const differs = read.every(Boolean) && values.some(Boolean) && values.some((v, i) => String(v) !== String(read[i]));
            const isFilament = id === 'filament';
            const saidAbout = isFilament && files?.analysis?.estimated ? '~' : '';
            return {
                id,
                ids,
                unit,
                label: this.labels[`stat_${id}`],
                about: isFilament && about,
                hint: isFilament ? (about ? this.labels.filamentEstimated : this.labels.filamentFrom) : this.labels.autoHint,
                cls: isFilament ? 'tile weight' : 'tile',
                parts: ids.map((x, i) => ({ id: x, value: values[i], second: i > 0, label: this.labels[`stat_${x}`] })),
                said: differs ? format(this.labels.filesSay, { v: `${saidAbout}${read.join(' × ')} ${unit}`.trim() }) : '',
            };
        });
    }

    setStat(e, { p }) {
        const { stats } = mp.model;
        stats[p.id] = e.currentTarget.value;
        if (p.id === 'filament') delete stats.filamentEstimated;
    }

    useFiles(e, { t }) {
        const { files, stats } = mp.model;
        for (const id of t.ids) stats[id] = files.auto[id];
        if (t.id !== 'filament') return;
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
}
