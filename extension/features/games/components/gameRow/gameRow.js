// <g-game-row>: one row of the table – cover, game (your names, designer, publisher, how many items lack a price),
// status, your rating and BGG's average, when it was bought (its bundle's date when it's in one), ✓ insert, total – the columns of the parts turned on
// (Settings › Features); a click opens it (<g-game-detail>).
// kind: "game", "loose" (an expansion whose game is in another tab) or "universal" (a universal upgrade).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { statusBadgeList } from '../../badges.js';
import { tabOf, view, people, niceDate, bggUrl, columns, pricesOn } from '../../view.js';
import { isExtra, kidsOf, ownKidsOf, standalonesHere, lacksHere, localName, paidOf, costOf, itemCost, approx, money, insertsFor } from '../../games-data.js';

export class GameRow extends Component {
    static sheets = ['../games.css'];
    item = prop();
    rowKey = prop();
    kind = prop();

    /** The columns shown (view.js columns). */
    get cols() {
        return Object.fromEntries(columns().map(c => [c.id, true]));
    }

    get open() {
        return view.open.has(this.rowKey);
    }

    get rowCls() {
        return this.open ? 'grow-row open' : 'grow-row';
    }

    get img() {
        return this.item.thumbnail || this.item.image;
    }

    get noImg() {
        const it = this.item;
        return isExtra(it) ? (it.kind === 'upgrade' || it.baseId === null ? '★' : '+') : '?';
    }

    /** Its BGG page (your own entries have none). */
    get bgg() {
        return isExtra(this.item) ? '' : bggUrl(this.item);
    }

    get year() {
        return this.item.year || this.item.yearFirst;
    }

    get kids() {
        return this.kind === 'game' ? kidsOf(this.item) : [];
    }

    /** Standalone games put under this one (they show in its row). */
    get standalones() {
        return this.kind === 'game' ? standalonesHere(this.item) : [];
    }

    /** Your names in your other languages, then what it has (the games under it, expansions, plays). */
    get subline() {
        const it = this.item;
        const extra = isExtra(it);
        const local = LANGS.filter(l => l.id !== BASE)
            .map(l => (extra ? it.names?.[l.id] : localName(it, l.id)))
            .filter(n => n && n !== it.name);
        const n = this.kind === 'game' ? [it, ...this.standalones].reduce((a, g) => a + ownKidsOf(g).length, 0) : 0;
        const l = this.labels;
        const with_ = this.standalones.length ? format(l.withStandalones, { names: this.standalones.map(s => s.name).join(', ') }) : '';
        const sub = this.kind === 'game' ? [with_, n ? format(l.kids, { n }) : '', it.numplays ? format(l.plays, { n: it.numplays }) : ''] : this.kind === 'loose' ? [l.expansion] : [];
        return [local.join(' · '), ...sub].filter(Boolean).join(' · ');
    }

    get people() {
        const it = this.item;
        return [people(it.designers), people(it.publishers)].filter(Boolean).join(' · ');
    }

    get warn() {
        if (this.kind !== 'game' || !tabOf().edit || !pricesOn()) return '';
        const n = this.kids.filter(x => lacksHere(x, 'price')).length;
        return n ? format(this.labels.kidsWithoutPrice, { n }) : '';
    }

    get badges() {
        return this.kind === 'universal' ? [{ key: 'u', cls: 'badge', label: this.labels.universal }] : statusBadgeList(this.item, true);
    }

    /** Your rating ("" when you haven't rated it; your own entries have none). */
    get myRating() {
        return this.kind === 'universal' || !this.item.rating ? '' : `★ ${this.item.rating}`;
    }

    /** BGG's average rating, one decimal ("" when BGG has none yet). */
    get bggRating() {
        const avg = this.kind === 'universal' ? null : this.item.ratings?.average;
        return avg ? format(this.labels.bggAverage, { n: avg.toFixed(1) }) : '';
    }

    /** What dates it: the game's paid, or its bundle's. */
    get bought() {
        return this.kind === 'universal' ? this.item.paid : paidOf(this.item);
    }

    get boughtDate() {
        return this.bought?.date ? niceDate(this.bought.date) : '';
    }

    get boughtWarn() {
        return !this.bought?.date && tabOf().edit ? this.labels.noDate : '';
    }

    get hasInsert() {
        return this.kind === 'game';
    }

    /** Your models for the game and other people's inserts for it (the ✓ column). */
    get models() {
        return insertsFor(this.item);
    }

    get modelTitles() {
        return this.models.map(m => m.title || m.id).join('\n');
    }

    /** The total in the page currency, "" when nothing has a price (null on tabs without prices). */
    get total() {
        if (!tabOf().tiles) return null;
        const c = this.kind === 'game' ? costOf(this.item) : itemCost(this.item, this.kind === 'universal' ? 'extra' : 'bgg');
        return c && (c.count ?? 1) ? money(c.total, view.currency, approx(c.exact)) : '';
    }

    get totalTitle() {
        return this.kind === 'game' ? this.labels.totalTitle : '';
    }

    get noTotal() {
        return this.total === '';
    }

    toggle(e) {
        if (e.target.closest('a, button, input, select, label')) return;
        if (this.open) view.open.delete(this.rowKey);
        else view.open.add(this.rowKey);
    }
}
