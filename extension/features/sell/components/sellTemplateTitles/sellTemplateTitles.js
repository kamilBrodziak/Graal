// <g-sell-template-titles>: the Titles tab – the title pattern for each kind of offer (a list post template: its one
// pattern and the short one) (a game with what comes with it,
// accessories / upgrades only, an insert only), the pieces {{expansions}}, {{insert}} and {{sleeves}} are made of
// (a short form for expansions when a portal's title limit is near), the line between two languages of one
// description; in the language edited, with what the {{variables}} mean and the sample offers' titles.
import { Component, format } from '../../../../core/ui/component/component.js';
import { sellTitle, listTitle } from '../../template.js';
import { sp, spec, raw, sampleCtx, pvPortal } from '../../sell-template-data.js';

const v = name => `{{${name}}}`;

export class SellTemplateTitles extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sp = sp;

    get titlesHint() {
        return this.word('titlesHint');
    }

    get piecesHint() {
        return this.word('piecesHint');
    }

    get patterns() {
        return spec().titles.map(({ id, field }) => ({ id, field, key: `title:${field}`, label: this.labels[`type_${id}`] }));
    }

    get pieces() {
        return spec().parts.map(field => ({ id: field, field, key: `title:${field}`, label: format(this.labels[`part_${field}`], { names: v('names'), n: v('n') }) }));
    }

    get legend() {
        return spec().titleVars.map(name => ({ code: v(name), text: this.labels[`var_${name}`] }));
    }

    get separatorLabel() {
        return format(this.labels.separator, { lang: v('lang') });
    }

    get examples() {
        sp.rev;
        const portal = pvPortal();
        const titleOf = sp.kind === 'list' ? listTitle : sellTitle;
        return spec().samples.map(id => ({ id, type: this.labels[`type_${id}`], title: titleOf(spec().sample(id), raw(), { lang: sp.lang, portal, ctx: sampleCtx() }) }));
    }

    get examplesHint() {
        const portal = pvPortal();
        if (!portal) return this.word('examples');
        return format(portal.titleMax ? this.word('examplesMax') : this.word('examplesOn'), { portal: portal.name, n: portal.titleMax });
    }

    /** A text in the kind's words: the list post template's own (<key>_list) where it has one. */
    word(key) {
        return this.labels[sp.kind === 'list' && `${key}_list` in this.labels ? `${key}_list` : key];
    }
}
