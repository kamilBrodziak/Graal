// <g-model-expansions kind="expansion">: the expansions & extras (or kind="upgrade": the upgrades) a model holds –
// the game's list is shared by every model of the game (games.json); each model ticks its own and may describe them
// (in each language). "+ Add" opens a search over the game's expansions on BGG and your own entries, with "Add all
// owned"; ALL IN (expansions) makes the generated title say "ALL IN" instead of "+ N exp.".
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { search, findGame, expansionsOf, extrasOf, shortExpansionName, isOwned } from '../../../games/bgg.js';
import { statusBadgeList } from '../../../games/badges.js';
import { state, gameExpansions, addExpansion, removeExpansion, gameUpgrades, addUpgrade, removeUpgrade } from '../../../../app/state.js';
import { mp, ui, changed } from '../../model-data.js';

export class ModelExpansions extends Component {
    static sheets = ['../model.css'];
    kind = prop('expansion');
    mp = mp;
    ui = ui;
    open = false;
    q = '';

    get up() {
        return this.kind === 'upgrade';
    }

    get flagsKey() {
        return this.up ? 'upgrades' : 'expansions';
    }

    get notesKey() {
        return this.up ? 'upgradeNotes' : 'expansionNotes';
    }

    get heading() {
        return this.up ? this.labels.upgrades : this.labels.expansions;
    }

    get base() {
        return findGame(state.bgg, { bggId: mp.model.bggId, name: mp.model.game });
    }

    get names() {
        mp.rev;
        const flags = mp.model[this.flagsKey] || {};
        const listed = this.up ? gameUpgrades(mp.model.game, this.base?.id) : gameExpansions(mp.model.game);
        return [...new Set([...listed, ...Object.keys(flags)])];
    }

    get rows() {
        const flags = mp.model[this.flagsKey] || {};
        const keyOf = this.up ? 'upg' : 'exp';
        return this.names.map(n => ({ id: n, name: n, on: !!flags[n], cls: flags[n] ? 'ex' : 'ex off', key: `${keyOf}:${n}` }));
    }

    get none() {
        return !this.names.length;
    }

    /** BGG's expansions of the game and your own entries for it (upgrades: yours, and the universal ones). */
    pool() {
        const base = this.base;
        if (this.up) return [...(base ? extrasOf(state.bgg, base.id, 'upgrade') : []), ...extrasOf(state.bgg, null, 'upgrade')];
        return base ? [...expansionsOf(state.bgg, base.id), ...extrasOf(state.bgg, base.id, 'expansion')] : [];
    }

    label(it) {
        return shortExpansionName(it.name, this.base?.name);
    }

    get candidates() {
        const taken = new Set(this.names);
        const fits = it => this.up || it.baseId || !ui.expOwnedOnly || isOwned(it);
        return search(this.pool(), this.q, { limit: 200 })
            .filter(it => !taken.has(this.label(it)) && fits(it))
            .slice(0, 12)
            .map(it => ({ id: String(it.id), name: this.label(it), badges: it.kind ? [{ key: 'yours', cls: 'badge', label: this.labels.yours }] : statusBadgeList(it) }));
    }

    get owned() {
        const taken = new Set(this.names);
        return this.pool().filter(it => (it.baseId || isOwned(it)) && !taken.has(this.label(it)));
    }

    get ownedLabel() {
        return format(this.labels.addOwned, { n: this.owned.length });
    }

    get addPlaceholder() {
        return mp.model.game ? format(this.up ? this.labels.searchUpgrades : this.labels.searchExpansions, { game: mp.model.game }) : this.labels.chooseGame;
    }

    get freeText() {
        return this.q.trim() && !this.candidates.some(c => c.name.toLowerCase() === this.q.trim().toLowerCase()) ? format(this.labels.addOwn, { name: this.q.trim() }) : '';
    }

    constructor() {
        super();
        this.listen(document, 'click', e => {
            if (this.open && !e.composedPath().some(n => n.classList?.contains('addm'))) this.open = false;
        });
    }

    renderedCallback() {
        if (this.open) this.refs.q?.focus();
    }

    toggleMenu(e) {
        e.stopPropagation();
        this.open = !this.open;
        this.q = '';
    }

    typed(e) {
        this.q = e.currentTarget.value;
    }

    keyed(e) {
        if (e.key === 'Escape') this.open = false;
        if (e.key !== 'Enter' || !this.q.trim()) return;
        e.preventDefault();
        const first = this.candidates[0];
        this.add(first && first.name.toLowerCase().startsWith(this.q.trim().toLowerCase()) ? first.name : this.q.trim());
    }

    pickOne(e, { c }) {
        this.add(c.name);
    }

    addFree() {
        this.add(this.q.trim());
    }

    async addAllOwned() {
        for (const it of this.owned) await this.add(this.label(it), false);
        this.open = false;
        changed();
    }

    toggleOne(e, { r }) {
        mp.model[this.flagsKey] = { ...(mp.model[this.flagsKey] || {}), [r.name]: e.currentTarget.checked };
    }

    async drop(e, { r }) {
        const flags = mp.model[this.flagsKey] || {};
        delete flags[r.name];
        if (mp.model[this.notesKey]) delete mp.model[this.notesKey][r.name];
        if (mp.model.game) await (this.up ? removeUpgrade(mp.model.game, r.name) : removeExpansion(mp.model.game, r.name));
        changed();
    }

    setOwnedOnly(e) {
        ui.expOwnedOnly = e.detail;
    }

    setAllIn(e) {
        mp.model.allIn = e.detail;
    }

    async add(name, redraw = true) {
        if (!name) return;
        mp.model[this.flagsKey] = { ...(mp.model[this.flagsKey] || {}), [name]: true };
        if (mp.model.game) await (this.up ? addUpgrade(mp.model.game, name) : addExpansion(mp.model.game, name));
        this.q = '';
        if (redraw) changed();
    }
}
