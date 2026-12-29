// <g-games-cards>: Card counts… on the Games page – which of your lists to read (owned, preordered, previously owned, wishlist, any of them
// together), how many of their games have cards not counted yet, and the start of reading them from BGG, game by game, in
// a tab of its own (../../cards-sync.js, ../../cards/).
import { Component, format } from '../../../../core/ui/component/component.js';
import { pagesToRead } from '../../cards.js';
import { CARD_LISTS, cardLists, pickCardList, cardGroups, readCards } from '../../games-data.js';

export class GamesCards extends Component {
    /** the games counted already are checked again too */
    again = false;

    get lists() {
        const picked = cardLists();
        return CARD_LISTS.map(id => {
            const groups = cardGroups([id]);
            const n = pagesToRead(groups).length;
            const text = !groups.length ? this.labels.noGames : n ? format(this.labels.toCount, { n, all: groups.length }) : this.labels.counted;
            return { id, name: this.labels[`list_${id}`], picked: picked.includes(id), text };
        });
    }

    get groups() {
        return cardGroups(cardLists());
    }

    get left() {
        return pagesToRead(this.groups, { again: this.again }).length;
    }

    get status() {
        if (!cardLists().length) return this.labels.pickOne;
        return this.left ? format(this.labels.left, { n: this.left }) : this.labels.allDone;
    }

    pickList(e, { l }) {
        pickCardList(l.id, e.currentTarget.checked);
    }

    setAgain(e) {
        this.again = e.currentTarget.checked;
    }

    start() {
        readCards(this.groups, this.again);
    }
}
