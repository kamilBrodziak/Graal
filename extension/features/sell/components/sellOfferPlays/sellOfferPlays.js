// <g-sell-offer-plays offer={offer}>: what an offer says of how much the game was played – the exact number (from the
// plays logged on BGG until you change it), a few times, new in shrink, or nothing. Without plays logged it asks: maybe
// they just weren't logged.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { typed, backToAuto, playsLogged } from '../../sell-data.js';
import { PLAYED, hasPlays } from '../../auto.js';

export class SellOfferPlays extends Component {
    offer = prop(null);

    /** Accessories aren't played: they're new, or nothing is said. */
    get modes() {
        return PLAYED.filter(id => hasPlays(this.offer) || id === 'new' || id === 'none').map(id => ({ id, label: this.labels[`mode_${id}`] }));
    }

    get exact() {
        return this.offer.played === 'exact';
    }

    get timesWord() {
        return format(this.labels.times, { n: Number(this.offer.plays) || 0 });
    }

    get changedHere() {
        const t = this.offer.typed || {};
        return !!(t.played || t.plays);
    }

    get logged() {
        return playsLogged(this.offer);
    }

    get asks() {
        return hasPlays(this.offer) && !this.offer.played;
    }

    get note() {
        if (this.asks) return this.labels.ask;
        if (!hasPlays(this.offer)) return '';
        return this.logged ? format(this.labels.logged, { n: this.logged }) : this.labels.noneLogged;
    }

    get noteCls() {
        return this.asks ? 'hint warn' : 'hint';
    }

    pickMode(e) {
        this.offer.played = e.detail;
        typed(this.offer, 'played');
    }

    setPlays(e) {
        this.offer.plays = Math.max(0, Math.floor(Number(e.target.value)) || 0);
        typed(this.offer, 'plays');
    }

    followAgain() {
        backToAuto(this.offer, 'played', 'plays');
    }
}
