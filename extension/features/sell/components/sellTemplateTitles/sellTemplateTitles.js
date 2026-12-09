// <g-sell-template-titles>: the Titles tab – the title pattern for each kind of offer (a game with what comes with it,
// accessories / upgrades only, an insert only), the pieces {{expansions}}, {{insert}} and {{sleeves}} are made of
// (a short form for expansions when a portal's title limit is near), the line between two languages of one
// description; in the language edited, with what the {{variables}} mean and the sample offers' titles.
import { Component, format } from '../../../../core/ui/component/component.js';
import { OFFER_TYPES, TITLE_FIELDS, TITLE_PARTS, SAMPLE_IDS, sampleOffer, sellTitle } from '../../template.js';
import { sp, raw, sampleCtx, pvPortal } from '../../sell-template-data.js';

const v = name => `{{${name}}}`;

export class SellTemplateTitles extends Component {
    static sheets = ['../../../models/components/model.css', '../sell-editor.css'];
    sp = sp;

    get patterns() {
        return OFFER_TYPES.map(type => ({ id: type, field: TITLE_FIELDS[type], key: `title:${TITLE_FIELDS[type]}`, label: this.labels[`type_${type}`] }));
    }

    get pieces() {
        return TITLE_PARTS.map(field => ({ id: field, field, key: `title:${field}`, label: format(this.labels[`part_${field}`], { names: v('names'), n: v('n') }) }));
    }

    get legend() {
        return ['game', 'expansions', 'insert', 'sleeves', 'items'].map(name => ({ code: v(name), text: this.labels[`var_${name}`] }));
    }

    get separatorLabel() {
        return format(this.labels.separator, { lang: v('lang') });
    }

    get examples() {
        sp.rev;
        const portal = pvPortal();
        return SAMPLE_IDS.map(id => ({ id, type: this.labels[`type_${id}`], title: sellTitle(sampleOffer(id), raw(), { lang: sp.lang, portal, ctx: sampleCtx() }) }));
    }

    get examplesHint() {
        const portal = pvPortal();
        if (!portal) return this.labels.examples;
        return format(portal.titleMax ? this.labels.examplesMax : this.labels.examplesOn, { portal: portal.name, n: portal.titleMax });
    }
}
