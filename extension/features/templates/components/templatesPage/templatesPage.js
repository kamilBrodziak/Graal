// <g-templates-page>: the Templates page – large tiles: the description template (the listings of your models on
// Printables, MakerWorld and the forum), the sell offer template (what your offers on sale portals say) and the list
// post template (several offers in one post), each with its version, how many sections it has and what uses it – the
// ones of the parts turned on (Settings › Features: the description template with Models, the others with Selling).
import { Component, format } from '../../../../core/ui/component/component.js';
import { state, latestTemplate, latestSellTemplate } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { activePortals } from '../../../sell/portals.js';

export class TemplatesPage extends Component {
    get tiles() {
        const model = latestTemplate();
        const sell = latestSellTemplate();
        const list = latestSellTemplate('list');
        const models = state.models.filter(m => m.templateVersion === model.version).length;
        const portals = activePortals(rs.portals).length;
        const on = features();
        const tiles = [
            {
                id: 'model',
                feature: 'myModels',
                href: '#/templates/model',
                icon: '🧩',
                name: this.labels.modelName,
                text: this.labels.modelText,
                facts: [format(this.labels.version, { v: model.version }), format(this.labels.sections, { n: model.sections.length }), format(this.labels.models, { n: models })],
            },
            {
                id: 'sell',
                feature: 'sell',
                href: '#/templates/sell',
                icon: '🏷️',
                name: this.labels.sellName,
                text: this.labels.sellText,
                facts: [format(this.labels.version, { v: sell.version }), format(this.labels.sections, { n: sell.sections.length }), format(this.labels.portals, { n: portals })],
            },
            {
                id: 'list',
                feature: 'sell',
                href: '#/templates/list',
                icon: '📋',
                name: this.labels.listName,
                text: this.labels.listText,
                facts: [format(this.labels.version, { v: list.version }), format(this.labels.sections, { n: list.sections.length })],
            },
        ];
        return tiles.filter(t => on[t.feature]);
    }
}
