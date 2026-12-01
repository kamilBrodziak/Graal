// <g-template-titles>: the Titles tab – the pattern new models get their title from (until Custom title is on in the
// model) and the forum post's title, in the language edited; what their {{variables}} mean, and examples from them.
import { Component } from '../../../../core/ui/component/component.js';
import { autoTitle, DEFAULT_TITLE_PATTERN } from '../../../../core/text.js';
import { tr } from '../../../../core/lang.js';
import { titleFor, DEFAULT_FORUM_TITLE } from '../../template.js';
import { tp, raw, sampleModel, sampleCtx } from '../../template-data.js';

const v = name => `{{${name}}}`;

export class TemplateTitles extends Component {
    static sheets = ['../model.css'];
    tp = tp;
    defaultPattern = DEFAULT_TITLE_PATTERN;
    defaultForum = DEFAULT_FORUM_TITLE;

    get legend() {
        return [
            { code: v('game'), text: this.labels.varGame },
            { code: v('expansions'), text: this.labels.varExpansions },
            { code: v('title'), text: this.labels.varTitle },
        ];
    }

    get examples() {
        tp.rev;
        const pattern = tr(tp.t, 'titlePattern', tp.lang);
        return [autoTitle('Hegemony', { count: 2 }, pattern), autoTitle('Barrage', { allIn: true }, pattern), titleFor(sampleModel(), raw(), sampleCtx(), { lang: tp.lang, site: 'forum' })].join(
            '  ·  '
        );
    }
}
