// <g-expansion-link item={e}>: "🔗 game…" – put an expansion under the game it belongs to (your link wins over BGG's /
// the name match); ↺ removes your link. start={true}: the game search right away (the Bought tab's "Move to another
// game…"); it fires `done` when you pick or cancel. Picking uses suggestInput (core/ui/suggest.js) through g:ref.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { suggestInput } from '../../../../core/ui/suggest.js';
import { search as searchItems } from '../../bgg.js';
import { statusBadges } from '../../badges.js';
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

    connectedCallback() {
        if (this.start) this.picking = true;
    }

    renderedCallback() {
        const box = this.refs.picker;
        if (!box || box.firstChild) return;
        const s = suggestInput({
            placeholder: this.labels.search,
            find: q =>
                searchItems(
                    allItems().filter(x => x.type !== 'expansion' && x.inCollection),
                    q,
                    { limit: 10 }
                ),
            sub: g => (Object.values(g.names || {})[0] && Object.values(g.names)[0] !== g.name ? Object.values(g.names)[0] : ''),
            meta: g => statusBadges(g),
            onPick: g => {
                this.item.myBaseId = g.id;
                this.picking = false;
                persist();
                this.dispatch('done');
            },
        });
        box.append(s.el);
        s.input.focus();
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
