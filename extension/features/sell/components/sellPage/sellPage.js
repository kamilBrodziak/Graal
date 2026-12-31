// <g-sell-page>: the Market's Sell page (#/sell) – your offers still for sale (the sold ones: Market › Sales), each with Record a sale…, its price, the
// portals it's listed on and the copies sold; a new offer starts from a game in your collection (an expansion offer from
// an expansion, BGG's or your own; or a name you type); the List post tab
// is the list template's post of the offers still for sale, as each portal gets it; Consider selling (<g-sell-consider>)
// your games worth thinking about. Insert offers show with Models
// turned on (Settings › Features).
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate, toast } from '../../../../core/ui/dom.js';
import { sellTemplate } from '../../../../app/state.js';
import { sv, offers, offerShown, shownOffers, findGames, createOffer, allPortals, listPost, moneyText, coverOf, trashed, restoreOffer, portals, startFill, refreshOffers } from '../../sell-data.js';
import { offerState, offerName, OFFER_TYPES } from '../../offers.js';
import { statusBadgeList } from '../../../games/badges.js';
import { rs, features, dataVersion } from '../../../../app/reactive-state.js';

export class SellPage extends Component {
    static sheets = ['../../../models/components/page.css'];
    static uses = { 'g-convert-photos': '../../../models/components/convertPhotos/convertPhotos.js' };
    sv = sv;
    picked = null;
    type = 'game';
    /** the offer a sale is being recorded for (the popup), or null */
    selling = null;

    get tabs() {
        const all = Object.values(offers()).filter(offerShown);
        return [
            { id: 'open', label: this.labels.tab_open, count: all.filter(o => !offerState(o).sold).length },
            { id: 'list', label: this.labels.tab_list },
            { id: 'consider', label: this.labels.tab_consider },
            { id: 'trash', label: this.labels.tab_trash, count: trashed().length || '' },
        ];
    }

    /** Whose photos Convert to WebP does. */
    get forSale() {
        return shownOffers('open');
    }

    /** The search for New offer: games, or expansions for an expansion offer. */
    get findGame() {
        const type = this.type;
        return q => findGames(q, type);
    }

    get searchPlaceholder() {
        return this.labels[`search_${this.type}`];
    }

    /** Beside each name: a game's status badge (Want to sell, Own…); your own expansion says so; an upgrade or an insert
     * model its game. */
    get gameMeta() {
        return g => {
            if (g.model || g.kind === 'upgrade') return [{ key: 'game', cls: 'small muted', label: g.model ? g.game || '' : rs.bgg.items[g.baseId]?.name || this.labels.anyGame }];
            if (g.kind === 'expansion') return [{ key: 'own', cls: 'small muted', label: this.labels.ownExpansion }];
            return statusBadgeList(g, true);
        };
    }

    get onTrash() {
        return sv.tab === 'trash';
    }

    get trashRows() {
        return trashed().map(o => ({ id: o.id, game: offerName(o), type: this.labels[`type_${o.type}`], when: format(this.labels.deletedOn, { date: fmtDate(o.deletedAt) }) }));
    }

    get noTrash() {
        return !this.trashRows.length;
    }

    connectedCallback() {
        // the offers follow your collection, a sync while the page is open too
        this.watch(() => dataVersion.value, refreshOffers, { now: true });
    }

    restore(e, { r }) {
        restoreOffer(r.id);
    }

    get onConsider() {
        return sv.tab === 'consider';
    }

    get onList() {
        return sv.tab === 'list';
    }

    get types() {
        // an insert offer needs Models
        return OFFER_TYPES.filter(id => id !== 'insert' || features().myModels).map(id => ({ id, label: this.labels[`type_${id}`] }));
    }

    get cantCreate() {
        return !this.picked;
    }

    get rows() {
        const names = Object.fromEntries(allPortals().map(p => [p.id, p.name]));
        return shownOffers('open').map(o => {
            const st = offerState(o);
            const where = Object.entries(o.listings || {})
                .filter(([, l]) => l?.url)
                .map(([id]) => names[id] || id);
            return {
                id: o.id,
                href: `#/sell/${o.id}`,
                cover: coverOf(o),
                game: offerName(o),
                type: this.labels[`type_${o.type}`],
                price: moneyText(o.price?.amount, o.price?.currency) || this.labels.noPrice,
                // copies sold of one still for sale: "2 sold · 1 left"
                copies: st.sales ? format(st.left === null ? this.labels.copiesSold : this.labels.copiesLeft, { n: st.sales, left: st.left }) : '',
                status: st.draft ? this.labels.draft : st.listed ? format(this.labels.listedOn, { portals: where.join(', ') }) : this.labels.notListed,
                cls: `badge ${st.listed ? 'ok' : 'warn'}`,
            };
        });
    }

    get empty() {
        return !this.rows.length;
    }

    get post() {
        return listPost();
    }

    get listTemplate() {
        return sellTemplate('list');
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
        this.picked = { id: e.detail.id, name: e.detail.name, model: e.detail.model };
    }

    typeGame(e) {
        const name = String(e.detail || '').trim();
        this.picked = name ? { id: '', name } : null;
    }

    pickType(e) {
        this.type = e.target.value;
        // a game picked isn't an expansion (nor the other way round): pick again
        if (this.picked?.id) this.picked = null;
    }

    openSale(e, { r }) {
        this.selling = offers()[r.id];
    }

    closeSale() {
        this.selling = null;
    }

    create() {
        if (!this.picked) return;
        const id = createOffer(this.picked, this.type);
        this.picked = null;
        location.hash = `#/sell/${id}`;
    }
}
