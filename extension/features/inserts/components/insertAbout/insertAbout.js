// <g-insert-about ins={insert}>: what you say about someone else's insert – the game it's for (guessed from its title
// when it was added; a search to change it) and which of its expansions it holds, where you are with it (an idea,
// planned, ordered, have), a model's print profile and filament (the profile's grams, or your own) or a product's
// price and what you paid, notes. A printed or bought insert counts in its game's total on the Games page; "use for
// the game's cost" picks it when the game has others.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { state } from '../../../../app/state.js';
import { rs, features, priv } from '../../../../app/reactive-state.js';
import { search as searchItems } from '../../../games/bgg.js';
import { formatMoney } from '../../../games/costs.js';
import { usedInsert, insertPick, persist as persistGames } from '../../../games/games-data.js';
import { STATUSES, kindOf, counts, insertCost, pickProfile } from '../../insert.js';
import { perKgOf } from '../../../filaments/filaments.js';
import { changed, gamesList, expansionsFor, setGame, statusKey } from '../../inserts-data.js';

export class InsertAbout extends Component {
    static uses = { 'g-filament-field': '../../../filaments/components/filamentField/filamentField.js' };
    ins = prop();
    picking = false;

    get kind() {
        return kindOf(this.ins);
    }

    get printed() {
        return this.kind === 'print';
    }

    get hasGame() {
        return !!this.ins.game && !this.picking;
    }

    get game() {
        return this.ins.game ? rs.bgg.items[this.ins.game] || null : null;
    }

    /** the game search (<g-suggest-field>): your games, not expansions */
    get findGame() {
        return q => searchItems(gamesList(), q, { limit: 10 });
    }

    get gameSub() {
        return g => (Object.values(g.names || {})[0] && Object.values(g.names)[0] !== g.name ? Object.values(g.names)[0] : '');
    }

    get exps() {
        return expansionsFor(this.ins.game).map(e => ({ id: String(e.id), name: e.name, on: !!this.ins.expansions?.[e.id] }));
    }

    get statuses() {
        return STATUSES[this.kind].map(id => ({ id, label: this.labels[statusKey(this.kind, id)] }));
    }

    /** Does it count in the game's total, and with what. */
    get countsText() {
        if (!this.ins.game) return this.labels.countsNoGame;
        if (!counts(this.ins)) return this.labels.countsNot;
        const u = this.game && usedInsert(this.game);
        return u?.insert?.id === this.ins.id ? format(this.labels.countsIn, { name: this.ins.gameName }) : format(this.labels.countsOther, { name: this.ins.gameName });
    }

    /** The game counts another insert now: this one can be picked instead. */
    get canUse() {
        if (!this.game || !counts(this.ins)) return false;
        return usedInsert(this.game)?.insert?.id !== this.ins.id;
    }

    get profiles() {
        return (this.ins.profiles || []).map(p => ({
            id: p.id,
            text: [p.title || p.id, p.grams ? `${p.grams} g` : '', this.duration(p.minutes), p.material, p.maker ? format(this.labels.byMaker, { name: p.maker }) : ''].filter(Boolean).join(' · '),
        }));
    }

    get gramsValue() {
        return this.ins.grams ?? '';
    }

    get timeText() {
        return this.duration(this.ins.minutes) || '–';
    }

    get prices() {
        return features().orders;
    }

    get costText() {
        if (!this.prices) return '';
        const c = insertCost(this.ins, { filamentPerKg: perKgOf(rs.settings, this.ins), currency: state.settings.currency || 'PLN' });
        if (c) return format(this.labels.filamentCost, { cost: priv(formatMoney(c.amount, c.currency)) });
        return Number(this.ins.grams) > 0 ? this.labels.setFilamentPrice : '';
    }

    get shopPrice() {
        const p = this.ins.price;
        return p?.amount ? priv(formatMoney(p.amount, p.currency || '')) : '–';
    }

    get variants() {
        const cur = this.ins.price?.currency || '';
        return (this.ins.variants || []).map((v, i) => ({ key: `${i}:${v.name}`, text: `${v.name || '–'}: ${priv(formatMoney(v.amount, cur))}` }));
    }

    get paidAmount() {
        return this.ins.paid?.amount ?? '';
    }

    get paidCurrency() {
        return this.ins.paid?.currency || this.ins.price?.currency || state.settings.currency || 'PLN';
    }

    get paidDate() {
        return this.ins.paid?.date || '';
    }

    get currencies() {
        return [...new Set([...(rs.settings.currencies || ['PLN']), this.paidCurrency])].map(id => ({ id }));
    }

    changeGame() {
        this.picking = true;
    }

    clearGame() {
        setGame(this.ins, null);
    }

    pickGame(e) {
        this.picking = false;
        setGame(this.ins, e.detail);
    }

    toggleExp(e, { x }) {
        if (e.currentTarget.checked) this.ins.expansions[x.id] = true;
        else delete this.ins.expansions[x.id];
        changed(this.ins);
    }

    pickStatus(e) {
        this.ins.status = e.detail;
        changed(this.ins);
    }

    /** The game's total counts this insert (the Games page's Insert tab picks the same way). */
    useForCost() {
        this.game.insertModel = insertPick(this.ins);
        persistGames();
    }

    pickProfile(e) {
        pickProfile(this.ins, e.currentTarget.value);
        changed(this.ins);
    }

    setGrams(e) {
        const v = e.currentTarget.value.trim();
        this.ins.grams = v === '' ? null : Math.max(0, Math.round(Number(v)) || 0);
        this.ins.gramsOwn = v !== '';
        changed(this.ins);
    }

    filamentsChanged() {
        changed(this.ins);
    }

    /** Back to the picked profile's grams. */
    siteGrams() {
        this.ins.gramsOwn = false;
        pickProfile(this.ins, this.ins.profileId);
        changed(this.ins);
    }

    setPaid(e) {
        const n = Number(e.currentTarget.value);
        this.ins.paid = n > 0 ? { amount: n, currency: this.paidCurrency, date: this.paidDate } : null;
        changed(this.ins);
    }

    setCurrency(e) {
        this.ins.paid = { amount: this.ins.paid?.amount || 0, currency: e.currentTarget.value, date: this.paidDate };
        changed(this.ins);
    }

    setDate(e) {
        this.ins.paid = { amount: this.ins.paid?.amount || 0, currency: this.paidCurrency, date: e.currentTarget.value };
        changed(this.ins);
    }

    setNotes(e) {
        this.ins.notes = e.currentTarget.value;
        changed(this.ins);
    }

    duration(min) {
        if (!(Number(min) > 0)) return '';
        const h = Math.floor(min / 60);
        return h ? format(this.labels.hours, { h, m: String(min % 60).padStart(2, '0') }) : format(this.labels.minutes, { m: min });
    }
}
