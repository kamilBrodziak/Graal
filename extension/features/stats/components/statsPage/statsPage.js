// <g-stats-page>: the Stats page (#/stats) – its tabs (Spending while Orders & prices is on, Plays, Collection), each
// a grid of statistics (<g-stats-spending>, <g-stats-plays>, <g-stats-collection>), and ⚙ Customize: every
// statistic then shows with its switch, to keep only the ones you want (Show all brings them back).
import { Component, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { view, tabs, tabOf, hiddenCount, showAll } from '../../stats-data.js';

export class StatsPage extends Component {
    view = view;

    get tabList() {
        return tabs().map(t => ({ id: t.id, label: this.labels[`tab_${t.id}`] }));
    }

    get tab() {
        return tabOf();
    }

    get noData() {
        return !Object.keys(rs.bgg.items || {}).length;
    }

    get customizeLabel() {
        return view.customize ? this.labels.done : this.labels.customize;
    }

    get hiddenText() {
        const n = hiddenCount();
        return n ? format(this.labels.showAll, { n }) : '';
    }

    pickTab(e) {
        view.tab = e.detail;
    }

    toggleCustomize() {
        view.customize = !view.customize;
    }

    showEvery() {
        showAll();
    }
}
