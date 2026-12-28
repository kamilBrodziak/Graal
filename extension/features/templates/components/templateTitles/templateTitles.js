// <g-template-titles>: the sell offer and list post templates' Titles – the title pattern for each type of offer (a
// list post: its one pattern and the short one), the pieces {{expansions}}, {{insert}} and {{sleeves}} are made of (a
// short form for expansions when a portal's title limit is near), the line between two languages of one description;
// in the language picked (a version per language), with what the {{variables}} mean and the made-up offers' titles
// on the portal the preview shows. ../../template-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { LANGS, langLabel } from '../../../../core/lang.js';
import { TEMPLATE_KINDS } from '../../../sell/template/kinds.js';
import { offerTitle } from '../../../sell/sections/render.js';
import { listTitle } from '../../../sell/template/render.js';
import { SAMPLE_VARS } from '../../../sell/template/samples.js';
import { portalList } from '../../../sell/portals.js';
import { state } from '../../../../app/state.js';
import { mt, raw, changed } from '../../template-data.js';

const v = name => `{{${name}}}`;

export class TemplateTitles extends Component {
    static sheets = ['../../../models/components/model.css', '../../../sell/components/sell-editor.css'];
    mt = mt;

    get spec() {
        return TEMPLATE_KINDS[mt.kind] || TEMPLATE_KINDS.sell;
    }

    get langTabs() {
        return LANGS.map(l => ({ id: l.id, label: langLabel(l.id) }));
    }

    get titlesHint() {
        return this.word('titlesHint');
    }

    get piecesHint() {
        return this.word('piecesHint');
    }

    get patterns() {
        return this.spec.titles.map(({ id, field }) => ({ id, field, key: `title:${field}`, label: this.labels[`type_${id}`] }));
    }

    get pieces() {
        return this.spec.parts.map(field => ({ id: field, field, key: `title:${field}`, label: format(this.labels[`part_${field}`], { names: v('names'), n: v('n') }) }));
    }

    get legend() {
        return this.spec.titleVars.map(name => ({ code: v(name), text: this.labels[`var_${name}`] }));
    }

    get separatorLabel() {
        return format(this.labels.separator, { lang: v('lang') });
    }

    get portal() {
        return (
            portalList(
                state.portals,
                LANGS.map(l => l.id)
            ).find(p => p.id === mt.site) || null
        );
    }

    get examples() {
        mt.rev;
        const portal = this.portal;
        const ctx = { gameNames: {}, sampleVars: SAMPLE_VARS };
        return this.spec.samples.map(id => {
            const sample = this.spec.sample(id);
            const opts = { lang: mt.lang, portal, ctx };
            const title = mt.kind === 'list' ? listTitle(sample, { ...raw(), vars: [] }, opts) : offerTitle(sample, raw(), opts);
            return { id, type: this.labels[`type_${id}`], title };
        });
    }

    get examplesHint() {
        const portal = this.portal;
        if (!portal) return this.word('examples');
        return format(portal.titleMax ? this.word('examplesMax') : this.word('examplesOn'), { portal: portal.name, n: portal.titleMax });
    }

    pickLang(e) {
        mt.lang = e.detail;
    }

    edited() {
        changed();
    }

    /** A text in the kind's words: the list post template's own (<key>_list) where it has one. */
    word(key) {
        return this.labels[mt.kind === 'list' && `${key}_list` in this.labels ? `${key}_list` : key];
    }
}
