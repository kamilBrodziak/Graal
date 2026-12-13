// <g-buy-row game={g} missing={list} row-key={id}>: a game you own on the Buy page – cover, name (with your names in
// other languages), designer and publisher, how many of its expansions you don't have; a click opens it to them, each
// with its BGG page and its status when it's in your collection (on your wishlist, previously owned…).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { statusBadgeList } from '../../../games/badges.js';
import { bggUrl, people } from '../../../games/view.js';
import { localName } from '../../../games/games-data.js';
import { view } from '../../buy-data.js';

export class BuyRow extends Component {
    game = prop();
    missing = prop([]);
    rowKey = prop();

    get open() {
        return view.open.has(this.rowKey);
    }

    get rowCls() {
        return this.open ? 'brow open' : 'brow';
    }

    get img() {
        return this.game.thumbnail || this.game.image;
    }

    get bgg() {
        return bggUrl(this.game);
    }

    get year() {
        return this.game.year || this.game.yearFirst;
    }

    /** Your names in your other languages. */
    get subline() {
        const g = this.game;
        return LANGS.filter(l => l.id !== BASE)
            .map(l => localName(g, l.id))
            .filter(n => n && n !== g.name)
            .join(' · ');
    }

    get people() {
        const g = this.game;
        return [people(g.designers), people(g.publishers)].filter(Boolean).join(' · ');
    }

    get count() {
        const n = this.missing.length;
        return n === 1 ? this.labels.missingOne : format(this.labels.missingMany, { n });
    }

    /** The expansions you don't have: BGG page, year, your name for it, status when it's in your collection. */
    get expansions() {
        return this.missing.map(e => ({
            key: e.id,
            name: e.name,
            url: bggUrl({ ...e, type: 'expansion' }),
            img: e.thumbnail || e.image || '',
            year: e.year || e.yearFirst || '',
            local: LANGS.filter(l => l.id !== BASE)
                .map(l => localName(e, l.id))
                .filter(n => n && n !== e.name)
                .join(' · '),
            badges: e.inCollection ? statusBadgeList(e, true) : [],
        }));
    }

    toggle(e) {
        if (e.target.closest('a, button, input, select, label')) return;
        if (this.open) view.open.delete(this.rowKey);
        else view.open.add(this.rowKey);
    }
}
