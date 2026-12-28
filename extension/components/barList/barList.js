// <g-bar-list rows={list}>: a ranked list – a name, a bar and a figure per row. `rows`: [{ key, name, link?, sub? (muted,
// after the name), badge?, value (the bar), text (the figure) }]. `max`: what a full bar is (default: the largest value).
// --gBarListCols: its columns (name, bar, figure).
import { Component, prop } from '../../core/ui/component/component.js';

export class BarList extends Component {
    rows = prop([]);
    max = prop(0);

    get bars() {
        const list = this.rows || [];
        const max = this.max || Math.max(0, ...list.map(r => r.value));
        const share = v => (max > 0 ? Math.min(100, Math.max(0, (v / max) * 100)) : 0);
        return list.map(r => ({ ...r, style: { width: `${share(r.value)}%` } }));
    }
}
