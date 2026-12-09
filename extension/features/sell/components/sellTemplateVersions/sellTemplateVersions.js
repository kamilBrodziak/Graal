// <g-sell-template-versions>: the Versions tab – every version of the sell template, newest first, with when it was
// saved; opening one (an older one read-only), and New version: the next version starts as a copy of the latest, so
// two versions of your offers can be compared.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { state, latestSellTemplate } from '../../../../app/state.js';
import { sp, openVersion, startNewVersion } from '../../sell-template-data.js';

export class SellTemplateVersions extends Component {
    static sheets = ['../../../models/components/model.css'];

    get canStart() {
        return !sp.readOnly;
    }

    get rows() {
        sp.rev;
        const latest = latestSellTemplate().version;
        return [...state.sellTemplates]
            .sort((a, b) => b.version - a.version)
            .map(t => ({
                id: t.version,
                name: format(this.labels.name, { v: t.version }),
                latest: t.version === latest,
                shown: t.version === sp.t.version,
                facts: t.savedAt ? format(this.labels.savedOn, { date: fmtDate(t.savedAt) }) : '',
                openText: t.version === latest ? this.labels.edit : this.labels.view,
            }));
    }

    openIt(e, { v }) {
        openVersion(v.latest ? undefined : v.id);
    }

    startVersion() {
        startNewVersion();
    }
}
