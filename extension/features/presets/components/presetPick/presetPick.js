// <g-preset-pick>: the printer and the print settings all your 3MFs should use, by slicer; "each 3MF's own" when none is
// picked. Print settings made for another printer than the one picked aren't offered.
import { Component, format } from '../../../../core/ui/component/component.js';
import { SLICERS } from '../../../slicing/slicers.js';
import { rs } from '../../../../app/reactive-state.js';
import { offeredFor, pickedPrinter, pr, setForAll } from '../../presets-data.js';

export class PresetPick extends Component {
    static css = false;

    /** The slicers whose presets your 3MFs take. */
    get slicers() {
        const families = [...new Set(pr.used.map(u => u.family))].filter(f => pr.names[f]);
        return families.map(family => {
            const printer = this.picked(family, 'printer');
            const process = this.picked(family, 'process');
            return {
                family,
                name: families.length > 1 ? SLICERS[family] : '',
                printer,
                process,
                printers: this.groups(pr.names[family].printer, printer),
                processes: this.groups(this.madeFor(family, printer), process),
                note: this.noteFor(family, printer, process),
            };
        });
    }

    pickPrinter(e, { x }) {
        setForAll(x.family, 'printer', e.currentTarget.value);
    }

    pickProcess(e, { x }) {
        setForAll(x.family, 'process', e.currentTarget.value);
    }

    picked(family, kind) {
        return rs.settings.presetAll?.[`${family}/${kind}`] || '';
    }

    /** Yours, then the slicer's own; the one picked is always there. */
    groups(list, picked) {
        const { labels } = this;
        const all = picked && !list.some(p => p.name === picked) ? [{ name: picked, own: true }, ...list] : list;
        return [
            { key: 'own', label: labels.yours, rows: all.filter(p => p.own) },
            { key: 'system', label: labels.builtIn, rows: all.filter(p => !p.own) },
        ].filter(g => g.rows.length);
    }

    /** The print settings for a printer; ones that don't say are left in. */
    madeFor(family, printer) {
        const all = pr.names[family].process;
        return printer ? all.filter(p => offeredFor(family, p, pickedPrinter(family))) : all;
    }

    /** What to know about the choice: print settings missing or for another printer, presets the slicer doesn't have. */
    noteFor(family, printer, process) {
        const { labels } = this;
        if (printer && !process) return labels.needsProcess;
        if (printer && !this.madeFor(family, printer).some(p => p.name === process)) return labels.notFor;
        const gone = pr.used.filter(u => u.family === family && !u.found && ((u.kind === 'printer' && !printer) || (u.kind === 'process' && !process)));
        return gone.length ? format(labels.gone, { names: gone.map(u => u.name).join(', ') }) : '';
    }
}
