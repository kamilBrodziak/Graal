// <g-templates-page>: the Templates page – large tiles: the model template (the listings of your models on
// Printables, MakerWorld and the forum), the sell offer template (what your offers on sale portals say) and the list
// post template (several offers in one post), the posts' templates (a month, a year, want to buy), each with how many sections it has and what uses it – the ones of the
// parts turned on (Settings › Features: the model template with Models, the others with Selling).
import { Component, format } from '../../../../core/ui/component/component.js';
import { state, modelTemplate, sellTemplate } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { activePortals } from '../../../sell/portals.js';

export class TemplatesPage extends Component {
    get tiles() {
        const model = modelTemplate();
        const sell = sellTemplate('sell');
        const list = sellTemplate('list');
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
                facts: [
                    format(this.labels.sections, { n: model?.sections.length ?? 0 }),
                    format(this.labels.inputs, { n: model?.inputs.length ?? 0 }),
                    format(this.labels.models, { n: state.models.length }),
                ],
            },
            {
                id: 'sell',
                feature: 'sell',
                href: '#/templates/sell',
                icon: '🏷️',
                name: this.labels.sellName,
                text: this.labels.sellText,
                facts: [format(this.labels.sections, { n: sell?.sections.length ?? 0 }), format(this.labels.inputs, { n: sell?.inputs.length ?? 0 }), format(this.labels.portals, { n: portals })],
            },
            {
                id: 'list',
                feature: 'sell',
                href: '#/templates/list',
                icon: '📋',
                name: this.labels.listName,
                text: this.labels.listText,
                facts: [format(this.labels.sections, { n: list?.sections.length ?? 0 })],
            },
            this.postTile('month', '🗓️'),
            this.postTile('year', '🎆'),
            { ...this.postTile('want', '🔎'), feature: 'buy' },
        ];
        return tiles.filter(t => !t.feature || on[t.feature]);
    }

    /** A post's template (features/posts). */
    postTile(id, icon) {
        return {
            id,
            href: `#/templates/${id}`,
            icon,
            name: this.labels[`${id}Name`],
            text: this.labels[`${id}Text`],
            facts: [format(this.labels.sections, { n: state.postTemplates[id]?.sections.length ?? 0 })],
        };
    }
}
