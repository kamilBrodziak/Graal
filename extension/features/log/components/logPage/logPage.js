// <g-log-page>: the Log, in Settings (#/settings/log) – search and the period read, the last 30 days per kind (tiles with a column per
// day), the entries that want a look first (a merge that kept your side, a recheck with differences: "Seen" puts them
// away), then the rest by day with the kinds as pills. Each entry is a <g-log-entry>. What the components share is in
// ../../log-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { view, kinds, PERIODS, loadLog, attention, searched, shown, byDay, lastMonth, localDay, markSeen } from '../../log-data.js';

export class LogPage extends Component {
    view = view;

    get periods() {
        return PERIODS.map(m => ({ id: m, label: format(this.labels.months, { n: m }) }));
    }

    get tiles() {
        const L = this.labels;
        return lastMonth().map(t => ({
            id: t.kind,
            k: L[`kind_${t.kind}`] || t.kind,
            v: t.n,
            s: format(L.tileWeek, { n: t.week }),
            spark: t.days,
            sparkHint: L.sparkHint,
        }));
    }

    get tileCols() {
        return Math.min(4, Math.max(1, this.tiles.length));
    }

    get hasTiles() {
        return this.tiles.length > 0;
    }

    get looks() {
        return attention();
    }

    get hasLooks() {
        return this.looks.length > 0;
    }

    get kindTabs() {
        const all = searched();
        return [
            { id: 'all', label: this.labels.all, count: all.length },
            ...kinds()
                .map(k => ({ id: k, label: this.labels[`kind_${k}`], count: all.filter(e => e.kind === k).length }))
                .filter(t => t.count || t.id === view.kind),
        ];
    }

    get days() {
        const today = localDay(new Date().toISOString());
        const yesterday = localDay(new Date(Date.now() - 86400000).toISOString());
        return byDay().map(d => ({
            ...d,
            label:
                d.id === today
                    ? this.labels.today
                    : d.id === yesterday
                      ? this.labels.yesterday
                      : new Date(`${d.id}T12:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
            count: d.entries.length,
        }));
    }

    get empty() {
        return !shown().length;
    }

    get emptyText() {
        return view.entries.length ? this.labels.noMatch : this.labels.nothing;
    }

    get cantRead() {
        return format(this.labels.cantRead, { error: view.error });
    }

    search(e) {
        view.q = e.currentTarget.value;
    }

    setPeriod(e) {
        view.months = Number(e.currentTarget.value) || 3;
        loadLog();
    }

    async seeAll() {
        for (const e of attention()) await markSeen(e);
    }

    pickKind(e) {
        view.kind = e.detail;
    }
}
