// <g-model-expansions obj={m} kind="expansion" text-lang={l}>: the expansions & extras (or kind="upgrade": the
// upgrades) a model – or a plan (place="plan") – covers. The game's list is shared by every model and plan of the game
// (games.json); each ticks its own (`obj.expansions` / `obj.upgrades`: { name: true }) and a model may describe them
// (in each language). "+ Add" opens a search over the game's expansions on BGG and your own entries, with "Add all
// owned"; ALL IN (expansions) makes a model's title, and a plan's line in the forum post, say "ALL IN" instead of
// listing them. had={names}: what the model a plan updates already has (ticked, locked). Adding to or removing from
// the game's list fires `change` (games.json isn't reactive: the parent redraws what depends on it).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { reactive } from '../../../../core/vendor/reactivity.js';
import { BASE } from '../../../../core/lang.js';
import { search, findGame, expansionsOf, extrasOf, shortExpansionName, isOwned } from '../../../games/bgg.js';
import { statusBadgeList } from '../../../games/badges.js';
import { state, gameExpansions, addExpansion, removeExpansion, gameUpgrades, addUpgrade, removeUpgrade } from '../../../../app/state.js';

// kept while the app is open: suggest only the expansions you own
const prefs = reactive({ ownedOnly: true });

export class ModelExpansions extends Component {
    static sheets = ['../model.css'];
    obj = prop(null);
    kind = prop('expansion');
    place = prop('model');
    textLang = prop(BASE);
    had = prop([]);
    rev = prop(0);
    prefs = prefs;
    open = false;
    q = '';
    /** bumped after this component changed the game's list (games.json) */
    listRev = 0;

    get up() {
        return this.kind === 'upgrade';
    }

    get forPlan() {
        return this.place === 'plan';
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

    get allInHint() {
        return this.forPlan ? this.labels.allInHintPlan : this.labels.allInHint;
    }

    get base() {
        return findGame(state.bgg, { bggId: this.obj.bggId, name: this.obj.game });
    }

    get hadSet() {
        return new Set(this.had || []);
    }

    get names() {
        this.rev;
        this.listRev;
        const flags = this.obj[this.flagsKey] || {};
        const listed = this.up ? gameUpgrades(this.obj.game, this.base?.id) : gameExpansions(this.obj.game);
        return [...new Set([...listed, ...this.hadSet, ...Object.keys(flags)])];
    }

    get rows() {
        const flags = this.obj[this.flagsKey] || {};
        const keyOf = this.up ? 'upg' : 'exp';
        return this.names.map(n => {
            const had = this.hadSet.has(n);
            const on = had || !!flags[n];
            return {
                id: n,
                name: n,
                on,
                had,
                note: on && !had && !this.forPlan,
                adding: on && !had && this.hadSet.size > 0,
                offHere: !on && !this.forPlan,
                cls: on ? 'ex' : 'ex off',
                key: `${keyOf}:${n}`,
            };
        });
    }

    get none() {
        return !this.names.length;
    }

    get candidates() {
        const taken = new Set(this.names);
        const fits = it => this.up || it.baseId || !prefs.ownedOnly || isOwned(it);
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
        return this.obj.game ? format(this.up ? this.labels.searchUpgrades : this.labels.searchExpansions, { game: this.obj.game }) : this.labels.chooseGame;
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

    setAllIn(e) {
        this.obj.allIn = e.detail;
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

    async addAllOwned() {
        for (const it of this.owned) await this.add(this.label(it), false);
        this.open = false;
        this.listChanged();
    }

    pickOne(e, { c }) {
        this.add(c.name);
    }

    addFree() {
        this.add(this.q.trim());
    }

    setOwnedOnly(e) {
        prefs.ownedOnly = e.detail;
    }

    toggleOne(e, { r }) {
        this.obj[this.flagsKey] = { ...(this.obj[this.flagsKey] || {}), [r.name]: e.currentTarget.checked };
    }

    async drop(e, { r }) {
        const flags = this.obj[this.flagsKey] || {};
        delete flags[r.name];
        if (this.obj[this.notesKey]) delete this.obj[this.notesKey][r.name];
        if (this.obj.game) await (this.up ? removeUpgrade(this.obj.game, r.name) : removeExpansion(this.obj.game, r.name));
        this.listChanged();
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

    async add(name, redraw = true) {
        if (!name) return;
        this.obj[this.flagsKey] = { ...(this.obj[this.flagsKey] || {}), [name]: true };
        if (this.obj.game) await (this.up ? addUpgrade(this.obj.game, name) : addExpansion(this.obj.game, name));
        this.q = '';
        if (redraw) this.listChanged();
    }

    listChanged() {
        this.listRev++;
        this.dispatch('change');
    }
}
