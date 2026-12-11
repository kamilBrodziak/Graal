// <g-sell-page>: the Sell page (#/sell) – your offers still for sale and the sold ones, each with its price and the
// portals it's listed on; a new offer starts from a game in your collection (or a name you type); the List post tab
// is the list template's post of the offers still for sale, as each portal gets it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate, toast } from '../../../../core/ui/dom.js';
import { latestSellTemplate } from '../../../../app/state.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { sv, offers, shownOffers, findGames, createOffer, allPortals, listPost, moneyText, coverOf, trashed, restoreOffer, soldFigures, mainCurrency, portals, startFill } from '../../sell-data.js';
import { offerState, OFFER_TYPES } from '../../offers.js';
import { statusBadgeList } from '../../../games/badges.js';
import { rs } from '../../../../app/reactive-state.js';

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
            { id: 'trash', label: this.labels.tab_trash, count: trashed().length || '' },
        ];
    }

    get findGame() {
        return findGames;
    }

    /** Each game's status badge (Want to sell, Own…) beside its name. */
    get gameMeta() {
        return g => statusBadgeList(g, true);
    }

    get onSold() {
        return sv.tab === 'sold' && !this.empty;
    }

    /** What your sold offers brought, in your main currency. */
    get soldTiles() {
        const f = soldFigures();
        const cur = mainCurrency();
        const m = v => moneyText(Math.round(v), cur, currentLanguage());
        return [
            { id: 'count', k: this.labels.st_count, v: String(f.count) },
            { id: 'sold', k: this.labels.st_sold, v: m(f.sold) },
            { id: 'paid', k: this.labels.st_paid, v: m(f.paid), s: this.labels.st_paidHint },
            { id: 'diff', k: f.diff < 0 ? this.labels.st_lost : this.labels.st_gained, v: m(Math.abs(f.diff)), s: this.labels.st_diffHint },
        ];
    }

    get onTrash() {
        return sv.tab === 'trash';
    }

    get trashRows() {
        return trashed().map(o => ({ id: o.id, game: o.game, type: this.labels[`type_${o.type}`], when: format(this.labels.deletedOn, { date: fmtDate(o.deletedAt) }) }));
    }

    get noTrash() {
        return !this.trashRows.length;
    }

    restore(e, { r }) {
        restoreOffer(r.id);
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
                cover: coverOf(o),
                game: o.game,
                type: this.labels[`type_${o.type}`],
                price: moneyText(st.sold && o.sold.amount !== null ? o.sold.amount : o.price?.amount, o.price?.currency, currentLanguage()) || this.labels.noPrice,
                paid: st.sold && o.sold.paid !== null && o.sold.paid !== undefined ? format(this.labels.paidWas, { price: moneyText(o.sold.paid, o.price?.currency, currentLanguage()) }) : '',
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

    /** The portal the list post is previewed for (where Put up on… puts it). */
    get listPortal() {
        const all = portals();
        return all.find(p => p.id === sv.pv) || all[0] || null;
    }

    get putListLabel() {
        return format(this.labels.putList, { portal: this.listPortal?.name || '' });
    }

    get listListing() {
        const l = rs.sell.lists?.[this.listPortal?.id];
        return l?.url ? format(this.labels.listUp, { date: fmtDate(l.at) }) : '';
    }

    get listUrl() {
        return rs.sell.lists?.[this.listPortal?.id]?.url || '';
    }

    async putList() {
        const portal = this.listPortal;
        if (!portal) return;
        try {
            const r = await startFill(null, portal, { list: true });
            if (r !== 'opened') toast(format(this.labels[`put_${r}`], { portal: portal.name }), 'error');
        } catch (err) {
            toast(format(this.labels.put_failed, { error: err.message }), 'error');
        }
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
