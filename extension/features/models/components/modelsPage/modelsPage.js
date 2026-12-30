// <g-models-page>: the Models page (#/) – your models as cards (search, sort, filters:
// <g-filter-panel>) or, on another tab, the Statistics from Printables and MakerWorld (the tabs: <g-models-head>); Plans opens what you plan next.
import { Component, format } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { lib, models, thumbs, SORTS } from '../../models-data.js';
import { filters, shownModels } from '../../models-filters.js';
import { STAT_SITES, statsOf } from '../../stats.js';

export class ModelsPage extends Component {
    static uses = {
        'g-preset-button': '../../../presets/components/presetButton/presetButton.js',
        'g-slice-button': '../../../slicing/components/sliceButton/sliceButton.js',
        'g-slice-errors': '../../../slicing/components/sliceErrors/sliceErrors.js',
    };
    lib = lib;
    filters = filters;

    get on() {
        return features();
    }

    get isStats() {
        return lib.tab === 'stats';
    }

    /** When the numbers were read (the latest Sync that brought some). */
    get syncNote() {
        let at = '';
        for (const m of models()) for (const site of STAT_SITES) at = [at, statsOf(m, site)?.at || ''].sort().pop();
        return at ? format(this.labels.numbersFrom, { date: fmtDate(at) }) : this.labels.noNumbers;
    }

    get all() {
        return models();
    }

    get sorts() {
        return SORTS.map(id => ({ id, label: this.labels[`sort_${id}`] }));
    }

    get shown() {
        return shownModels();
    }

    get count() {
        return format(this.labels.count, { shown: this.shown.length, all: models().length });
    }

    get noModels() {
        return !models().length;
    }

    get nothing() {
        return !this.shown.length;
    }

    connectedCallback() {
        thumbs.clear(); // a cover may have changed in the editor
    }

    openPlans() {
        location.hash = '#/plans';
    }

    newModel() {
        location.hash = '#/model/new';
    }

    search(e) {
        lib.q = e.currentTarget.value;
    }

    setSort(e) {
        lib.sort = e.currentTarget.value;
    }
}
