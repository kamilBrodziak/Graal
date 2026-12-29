// <g-card-rows>: card sizes and counts typed by hand – a line per size, changed in place in `rows` ([{ size, count }],
// reactive); `edited` after each change. Used in the Materials tab and in the card reader's panel.
import { Component, prop } from '../../../../core/ui/component/component.js';
import { cardSize } from '../../cards.js';

export class CardRows extends Component {
    rows = prop([]);

    get lines() {
        return this.rows.map((r, i) => ({ i, r, cls: { size: true, bad: !!r.size && !cardSize(r.size) } }));
    }

    setSize(e, { l }) {
        l.r.size = e.currentTarget.value.trim();
        this.dispatch('edited');
    }

    setCount(e, { l }) {
        l.r.count = e.currentTarget.value === '' ? null : Number(e.currentTarget.value);
        this.dispatch('edited');
    }

    removeRow(e, { l }) {
        this.rows.splice(l.i, 1);
        this.dispatch('edited');
    }

    addRow() {
        this.rows.push({ size: '', count: null });
    }
}
