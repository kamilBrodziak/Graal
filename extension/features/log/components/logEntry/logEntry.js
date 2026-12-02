// <g-log-entry entry={e}>: one entry of the activity log, a <g-fold-card>: its time, kind (a colour each), text, and
// "Needs a look" when it wants you to look. Open: its details as facts (links where they're addresses), buttons to what
// it's about (the order, the page, Games), Seen (for one that wanted a look) and the raw details, folded.
import { Component, prop } from '../../../../core/ui/component/component.js';
import { view, KINDS, wantsLook, factsOf, linksOf, markSeen } from '../../log-data.js';

export class LogEntry extends Component {
    entry = prop();

    get e() {
        return this.entry;
    }

    get isOpen() {
        return view.open.has(this.e.id);
    }

    get openCls() {
        return this.isOpen ? 'open' : '';
    }

    get wants() {
        return wantsLook(this.e);
    }

    get tone() {
        return this.wants ? 'warn' : '';
    }

    get arrow() {
        return this.isOpen ? '▾' : '▸';
    }

    get time() {
        return new Date(this.e.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    }

    get kindCls() {
        return `badge kind k-${KINDS.includes(this.e.kind) ? this.e.kind : 'other'}`;
    }

    get kindLabel() {
        return this.labels[`kind_${this.e.kind}`] || this.e.kind;
    }

    get facts() {
        return factsOf(this.e.details);
    }

    get hasFacts() {
        return this.facts.length > 0;
    }

    get links() {
        return linksOf(this.e).map(l => ({ ...l, label: this.labels[`link_${l.id}`], target: l.external ? '_blank' : null }));
    }

    get hasDetails() {
        return this.e.details !== undefined;
    }

    get raw() {
        return JSON.stringify(this.e.details, null, 2);
    }

    toggle() {
        if (this.isOpen) view.open.delete(this.e.id);
        else view.open.add(this.e.id);
    }

    markIt() {
        markSeen(this.e);
    }
}
