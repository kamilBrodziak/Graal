// <g-buy-page>: the Market's Buy page (#/buy) – its tabs: Want to buy (your wishlist as a post, <g-post-view>) and Missing expansions, the find bar and a row per game you
// own that has expansions you don't (<g-buy-row>, opening to them), Hide promos; the empty state before any BGG data, and a hint
// when some owned games' BGG details weren't read yet (↻ Sync reads them).
import { Component, format } from '../../../../core/ui/component/component.js';
import { saveSettings } from '../../../../app/state.js';
import { rs } from '../../../../app/reactive-state.js';
import { TABS, view, missing, rows, hidePromos } from '../../buy-data.js';
import { wantCount } from '../../../posts/posts-data.js';
import { syncNote } from '../../../../app/bgg-sync.js';

export class BuyPage extends Component {
    static uses = { 'g-market-head': '../../../sell/components/marketHead/marketHead.js', 'g-post-view': '../../../posts/components/postView/postView.js' };
    view = view;

    get tabs() {
        const n = { expansions: missing().games.reduce((sum, g) => sum + g.missing.length, 0), want: wantCount() };
        return TABS.map(id => ({ id, label: this.labels[`tab_${id}`], count: n[id] }));
    }

    get onWant() {
        return view.tab === 'want';
    }

    get rows() {
        return rows();
    }

    /** Nothing missing, and no promos left out that could be. */
    get nothingAtAll() {
        return !missing().games.length && !hidePromos();
    }

    get emptyText() {
        if (this.rows.length) return '';
        return view.q ? this.labels.noMatch : this.labels.onlyPromos;
    }

    get unread() {
        if (this.onWant) return '';
        const n = missing().unread;
        return n ? syncNote('expansions', format(this.labels.unread, { n })) : '';
    }

    get hidePromos() {
        return hidePromos();
    }

    get anyOpen() {
        return view.open.size > 0;
    }

    pickTab(e) {
        view.tab = e.detail;
    }

    search(e) {
        view.q = e.currentTarget.value;
    }

    setHidePromos(e) {
        rs.settings.buyHidePromos = e.detail;
        saveSettings();
    }

    collapse() {
        view.open.clear();
    }
}
