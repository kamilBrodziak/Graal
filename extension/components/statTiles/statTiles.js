// <g-stat-tiles tiles={list} cols="3">: a row of figure tiles – a name, the figure, a line under it. `tiles`:
// [{ id, k, v, s?, bar?, note?, noteCls? }]; `bar`: [{ w (0..100), color, hint? }] draws a split bar under the figure
// (each part's share: a site, a category), `note` a short figure at the line's end (+12, ↑ 4%), in `noteCls`;
// `spark`: [numbers] draws small columns under the line (a count per day), `sparkHint` their title.
import { Component, prop } from '../../core/ui/component/component.js';

/** The columns of a spark line: each value's height against the largest (an empty one stays a thin line). */
const sparkOf = (values = []) => {
    const max = Math.max(1, ...values);
    return values.map((v, i) => ({ key: i, cls: v ? 'on' : '', style: { height: `${v ? Math.max(12, (v / max) * 100) : 6}%` } }));
};

export class StatTiles extends Component {
    tiles = prop([]);
    cols = prop(3);

    get gridStyle() {
        return { gridTemplateColumns: `repeat(${Number(this.cols) || 3}, minmax(0, 1fr))` };
    }

    get rows() {
        return (this.tiles || []).map(t => ({
            ...t,
            parts: (t.bar || []).filter(b => b.w > 0).map((b, i) => ({ ...b, key: i, style: { width: `${b.w}%`, background: b.color } })),
            hasBar: (t.bar || []).some(b => b.w > 0),
            sparks: sparkOf(t.spark),
            hasSpark: (t.spark || []).length > 0,
        }));
    }
}
