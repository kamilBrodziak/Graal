// <g-game-cards>: an item's cards in the Materials tab – how many of each size, with BGG's notes (or "no cards", or not
// counted yet), typed or corrected by hand (✎), a size left without sleeves, and Sleeved: sleeves for all of them.
import { Component, prop, format, track } from '../../../../core/ui/component/component.js';
import { rs, toRaw } from '../../../../app/reactive-state.js';
import { todayIso } from '../../../../core/text.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { sizeText, sleevedRows, sleeving, typedCards } from '../../cards.js';
import { persist } from '../../games-data.js';

export class GameCards extends Component {
    item = prop();
    /** the cards need no sleeves (the Materials tab's tick): only the counts show */
    sleeveless = prop(false);
    draft = track([]);
    editing = false;

    get counted() {
        return !!this.item.cards;
    }

    get noCards() {
        return this.counted && !this.item.cards.sets.length;
    }

    get sets() {
        return (this.item.cards?.sets || []).map((s, i) => ({
            i,
            s,
            size: sizeText(s.size),
            count: format(this.labels.cards, { n: s.count }),
            cls: { set: true, skip: !!s.skip && !this.sleeveless },
            skipLabel: s.skip ? this.labels.unskip : this.labels.skip,
        }));
    }

    /** Which card set was counted (a game's editions can differ), when, and BGG's note on the item. */
    get source() {
        const c = this.item.cards;
        if (!c) return '';
        const from = format(c.from === 'bgg' ? this.labels.fromBgg : this.labels.fromYou, { date: fmtDate(c.at) });
        return c.set ? `${from} · ${c.set}` : from;
    }

    get canSleeve() {
        const { known, need, have } = sleeving(this.item);
        return !this.sleeveless && known && need > have;
    }

    get sleeved() {
        const { known, need, have } = sleeving(this.item);
        return !this.sleeveless && known && need > 0 && have >= need;
    }

    edit() {
        const sets = (this.item.cards?.sets || []).map(s => ({ ...toRaw(s) }));
        this.draft.splice(0, this.draft.length, ...(sets.length ? sets : [{ size: '', count: null }]));
        this.editing = true;
    }

    saveCards() {
        const cards = typedCards(
            toRaw(this.draft).map(r => ({ ...toRaw(r) })),
            todayIso()
        );
        // nothing typed: as it was ("no cards" is its own button)
        if (cards.sets.length) {
            this.item.cards = cards;
            persist();
        }
        this.editing = false;
    }

    setNone() {
        this.item.cards = typedCards([], todayIso());
        this.editing = false;
        persist();
    }

    stopEditing() {
        this.editing = false;
    }

    toggleSkip(e, { c }) {
        if (c.s.skip) delete c.s.skip;
        else c.s.skip = true;
        persist();
    }

    sleeveAll() {
        this.item.sleeves = sleevedRows(toRaw(this.item), toRaw(rs.settings).sleeves);
        persist();
    }
}
