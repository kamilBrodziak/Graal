// <g-confirm-bar text={t} points={list} ok={label} danger oncancel={…} onconfirm={…}>: a strip that asks before
// something is done (no dialog): the question, what will happen (points: a list of lines), Cancel and the button that
// does it (`ok`). danger: for removing something (red). Fires `cancel` or `confirm`. Orders (delete, merge) and Plans
// (remove, Create / Update model) ask with it.
import { Component, prop } from '../../core/ui/component/component.js';

export class ConfirmBar extends Component {
    text = prop('');
    points = prop([]);
    ok = prop('');
    danger = prop(false);

    /** danger written as a bare attribute or a value */
    get isDanger() {
        return this.danger === '' || !!this.danger;
    }

    get barCls() {
        return this.isDanger ? 'ask danger' : 'ask';
    }

    get okCls() {
        return this.isDanger ? 'primary danger' : 'primary';
    }

    get rows() {
        return (this.points || []).map((p, i) => ({ key: i, text: p }));
    }

    get hasPoints() {
        return this.rows.length > 0;
    }

    cancelIt(e) {
        e.stopPropagation();
        this.dispatch('cancel');
    }

    confirmIt(e) {
        e.stopPropagation();
        this.dispatch('confirm');
    }
}
