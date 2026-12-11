// <g-sell-page>: the Sell page (#/sell) – your offers still for sale and the sold ones, each with its price and the
// portals it's listed on; a new offer starts from a game in your collection (or a name you type); the List post tab
// is the list template's post of the offers still for sale, as each portal gets it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { latestSellTemplate } from '../../../../app/state.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { sv, offers, shownOffers, findGames, createOffer, allPortals, listPost, moneyText } from '../../sell-data.js';
import { offerState, OFFER_TYPES } from '../../offers.js';
import { statusBadgeList } from '../../../games/badges.js';

export class SellPage extends Component {
    static sheets = ['../../../models/components/page.css'];
    sv = sv;
    picked = null;
    type = 'game';

    get tabs() {
        const all = Object.values(offers());
        const sold = all.filter(o => o.sold).length;
        return [
            { id: 'open', label: this.labels.tab_open, count: all.length - sold },
            { id: 'sold', label: this.labels.tab_sold, count: sold },
            { id: 'list', label: this.labels.tab_list },
        ];
    }

    get findGame() {
        return findGames;
    }

    /** Each game's status badge (Want to sell, Own…) beside its name. */
    get gameMeta() {
        return g => statusBadgeList(g, true);
    }

    get onList() {
        return sv.tab === 'list';
    }

    get types() {
        return OFFER_TYPES.map(id => ({ id, label: this.labels[`type_${id}`] }));
    }

    get cantCreate() {
        return !this.picked;
    }

    get rows() {
        const names = Object.fromEntries(allPortals().map(p => [p.id, p.name]));
        return shownOffers(sv.tab).map(o => {
            const st = offerState(o);
            const where = Object.entries(o.listings || {})
                .filter(([, l]) => l?.url)
                .map(([id]) => names[id] || id);
            return {
                id: o.id,
                href: `#/sell/${o.id}`,
                game: o.game,
                type: this.labels[`type_${o.type}`],
                price: moneyText(st.sold && o.sold.amount !== null ? o.sold.amount : o.price?.amount, o.price?.currency, currentLanguage()) || this.labels.noPrice,
                status: st.sold ? format(this.labels.soldOn, { date: fmtDate(o.sold.at) }) : st.draft ? this.labels.draft : format(this.labels.listedOn, { portals: where.join(', ') }),
                cls: `badge ${st.sold ? '' : st.draft ? 'warn' : 'ok'}`,
            };
        });
    }

    get empty() {
        return !this.rows.length;
    }

    get emptyText() {
        return sv.tab === 'sold' ? this.labels.noneSold : this.labels.none;
    }

    get post() {
        return listPost();
    }

    get listTemplate() {
        return latestSellTemplate('list');
    }

    get noOpen() {
        return !this.post.offers.length;
    }

    pickTab(e) {
        sv.tab = e.detail;
    }

    pickGame(e) {
        this.picked = { id: e.detail.id, name: e.detail.name };
    }

    typeGame(e) {
        const name = String(e.detail || '').trim();
        this.picked = name ? { id: '', name } : null;
    }

    pickType(e) {
        this.type = e.target.value;
    }

    create() {
        if (!this.picked) return;
        const id = createOffer(this.picked, this.type);
        this.picked = null;
        location.hash = `#/sell/${id}`;
    }
}
