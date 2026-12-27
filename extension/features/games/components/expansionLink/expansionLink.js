// <g-expansion-link item={e}>: "🔗 game…" – put an expansion under the game it belongs to (your link wins over BGG's /
// the name match); ↺ removes your link. start={true}: the game search right away (the Bought tab's "Move to another
// game…", and "Put under another game…" for a standalone game); it fires `done` when you pick or cancel. Picking is a <g-suggest-field>.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { search as searchItems } from '../../bgg.js';
import { statusBadgeList } from '../../badges.js';
import { allItems, persist } from '../../games-data.js';
import { rs } from '../../../../app/reactive-state.js';

export class ExpansionLink extends Component {
    item = prop();
    start = prop(false);
    picking = false;

    get mine() {
        const id = this.item.myBaseId;
        return id ? rs.bgg.items[id] || null : null;
    }

    get linkedTo() {
        return this.mine ? format(this.labels.linkedTo, { name: this.mine.name }) : '';
    }

    /** the game search (<g-suggest-field>): your games, not expansions; for a game (Put under another game…) not itself
     * and not one that's under another game (one level only) */
    get findGame() {
        const game = this.item.type !== 'expansion';
        const fits = x => x.type !== 'expansion' && x.inCollection && (!game || (x.id !== this.item.id && !x.myBaseId));
        return q => searchItems(allItems().filter(fits), q, { limit: 10 });
    }

    get gameSub() {
        return g => (Object.values(g.names || {})[0] && Object.values(g.names)[0] !== g.name ? Object.values(g.names)[0] : '');
    }

    get gameMeta() {
        return g => statusBadgeList(g);
    }

    connectedCallback() {
        if (this.start) this.picking = true;
    }

    pickGame(e) {
        this.item.myBaseId = e.detail.id;
        this.picking = false;
        persist();
        this.dispatch('done');
    }

    pick() {
        this.picking = true;
    }

    cancel() {
        this.picking = false;
        this.dispatch('done');
    }

    unlink() {
        delete this.item.myBaseId;
        persist();
    }
}
