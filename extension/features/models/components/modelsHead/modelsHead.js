// <g-models-head active="models">: the top of the Models page's tabs – My models and their Statistics (#/), Other people's
// (#/inserts: features/inserts), Tips (#/tips: features/earnings) – with what's put inside it at the right end. Only the parts turned on have a tab (Settings
// › Features); with one tab there are none to pick from.
import { Component, prop } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';
import { lib, models } from '../../models-data.js';
import { inserts } from '../../../inserts/inserts-data.js';

/** the tabs that are pages of their own */
const PAGES = { others: '#/inserts', tips: '#/tips' };

export class ModelsHead extends Component {
    active = prop('models');

    get tabs() {
        const f = features();
        return [
            f.myModels && { id: 'models', label: this.labels.mine, count: models().length },
            f.models && { id: 'others', label: this.labels.others, count: Object.values(inserts()).filter(i => !i.trashed).length },
            f.myModels && { id: 'stats', label: this.labels.stats },
            f.tips && { id: 'tips', label: this.labels.tips },
        ].filter(Boolean);
    }

    get several() {
        return this.tabs.length > 1;
    }

    pickTab(e) {
        const page = PAGES[e.detail];
        if (!page) lib.tab = e.detail;
        location.hash = page || '#/';
    }
}
