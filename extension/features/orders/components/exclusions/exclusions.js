// <g-exclusions ex={e} list>: what isn't part of the order on a shop's pages. After ⊘: click it, then the block outlined
// on the page made wider or narrower and excluded. With `list`, everything excluded so far, each with ⌖ (outline it on
// the page) and × (part of the order again), and ＋ to pick another. State and work: ../../capture/exclusions.js.
import { Component, prop, format } from '../../../../core/ui/component/component.js';

export class Exclusions extends Component {
    static sheets = ['../orders.css'];
    ex = prop();
    list = prop(false);

    get found() {
        return this.ex.found;
    }

    get foundText() {
        return format(this.labels.found, { name: this.found.label });
    }

    get headingText() {
        return format(this.labels.byHeading, { name: this.found.heading });
    }

    get canWiden() {
        return this.found.up < this.found.max;
    }

    get canNarrow() {
        return this.found.up > 0;
    }

    get idle() {
        return this.list && !this.found && !this.ex.picking;
    }

    get rows() {
        const L = this.labels;
        return this.ex.list.map(row => ({
            key: row.key,
            row,
            name: row.name,
            kind: row.block ? L.kindBlock : row.heading.everywhere ? L.kindHeadingAll : L.kindHeading,
            missing: this.ex.missing === row.key,
        }));
    }

    pickBlock() {
        this.ex.hooks.pick();
    }

    widen() {
        this.ex.hooks.wider();
    }

    narrow() {
        this.ex.hooks.narrower();
    }

    accept() {
        this.ex.hooks.accept();
    }

    acceptHeading() {
        this.ex.hooks.acceptHeading();
    }

    cancel() {
        this.ex.hooks.cancel();
    }

    locate(e, { r }) {
        this.ex.hooks.locate(r.row);
    }

    removeRow(e, { r }) {
        this.ex.hooks.remove(r.row);
    }
}
