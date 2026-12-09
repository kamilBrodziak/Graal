// <g-templates-page>: the Templates page – two large tiles, the description template (the listings of your models on
// Printables, MakerWorld and the forum) and the sell offer template (what your offers on sale portals say), each with
// its version, how many sections it has and what uses it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { state, latestTemplate, latestSellTemplate } from '../../../../app/state.js';
import { rs } from '../../../../app/reactive-state.js';
import { activePortals } from '../../../sell/portals.js';

export class TemplatesPage extends Component {
    get tiles() {
        const model = latestTemplate();
        const sell = latestSellTemplate();
        const models = state.models.filter(m => m.templateVersion === model.version).length;
        const portals = activePortals(rs.portals).length;
        return [
            {
                id: 'model',
                href: '#/templates/model',
                icon: '🧩',
                name: this.labels.modelName,
                text: this.labels.modelText,
                facts: [format(this.labels.version, { v: model.version }), format(this.labels.sections, { n: model.sections.length }), format(this.labels.models, { n: models })],
            },
            {
                id: 'sell',
                href: '#/templates/sell',
                icon: '🏷️',
                name: this.labels.sellName,
                text: this.labels.sellText,
                facts: [format(this.labels.version, { v: sell.version }), format(this.labels.sections, { n: sell.sections.length }), format(this.labels.portals, { n: portals })],
            },
        ];
    }
}
