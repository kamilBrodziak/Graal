// <g-template-versions>: the Versions tab – every version of the template, newest first: when it was saved, how many
// models use it (the list links to them: Upgrade is in the model), and opening it (an older one read-only).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { state, latestTemplate } from '../../../../app/state.js';
import { tp, usedBy, openVersion } from '../../template-data.js';

export class TemplateVersions extends Component {
    static sheets = ['../model.css'];
    opened = new Set();

    get rows() {
        tp.rev;
        const latest = latestTemplate().version;
        return [...state.templates]
            .sort((a, b) => b.version - a.version)
            .map(t => {
                const models = usedBy(t.version);
                const open = this.opened.has(t.version);
                const n = models.length;
                return {
                    id: t.version,
                    name: format(this.labels.name, { v: t.version }),
                    latest: t.version === latest,
                    shown: t.version === tp.t.version,
                    facts: [t.savedAt ? format(this.labels.savedOn, { date: fmtDate(t.savedAt) }) : '', format(n === 1 ? this.labels.usedByOne : this.labels.usedByN, { n })]
                        .filter(Boolean)
                        .join(' · '),
                    hasModels: n > 0,
                    open,
                    toggleText: open ? this.labels.hideModels : this.labels.showModels,
                    models: models.map(m => ({ id: m.id, title: m.title || m.id, href: `#/model/${encodeURIComponent(m.id)}` })),
                    openText: t.version === latest ? this.labels.edit : this.labels.view,
                };
            });
    }

    toggle(e, { v }) {
        const next = new Set(this.opened);
        if (next.has(v.id)) next.delete(v.id);
        else next.add(v.id);
        this.opened = next;
    }

    openIt(e, { v }) {
        openVersion(v.latest ? undefined : v.id);
    }
}
