// <g-models-page>: the Models page (#/) – your models as cards (search, sort, the site filter, "changed since the last
// site update", "older template") or, on another tab, the Statistics from Printables and MakerWorld (the tabs: <g-models-head>); Plans opens what you plan next.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { lib, models, shownModels, thumbs, SORTS, SITE_FILTERS } from '../../models-data.js';
import { STAT_SITES, statsOf } from '../../stats.js';

export class ModelsPage extends Component {
    lib = lib;

    get isStats() {
        return lib.tab === 'stats';
    }

    /** When the numbers were read (the latest Sync that brought some). */
    get syncNote() {
        let at = '';
        for (const m of models()) for (const site of STAT_SITES) at = [at, statsOf(m, site)?.at || ''].sort().pop();
        return at ? format(this.labels.numbersFrom, { date: fmtDate(at) }) : this.labels.noNumbers;
    }

    get sorts() {
        return SORTS.map(id => ({ id, label: this.labels[`sort_${id}`] }));
    }

    get siteFilters() {
        return SITE_FILTERS.map(id => ({ id, label: this.labels[`site_${id}`] }));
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

    setSite(e) {
        lib.site = e.currentTarget.value;
    }

    setChanged(e) {
        lib.changed = e.detail;
    }

    setOutdated(e) {
        lib.outdated = e.detail;
    }
}
