// <g-model-expansions obj={plan} kind="expansion" had={names}>: on Plans, the expansions & extras (or kind="upgrade": the
// upgrades) a plan covers, a row each (a model's are chips: <g-model-holds>; what both do is in holds.js). "+ Add" opens
// a search over the game's expansions on BGG and your own entries, with "Add all owned"; ALL IN (expansions) makes the
// plan's line in the forum post say "ALL IN" instead of listing them. had: what the model a plan updates already has
// (ticked, locked).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { search } from '../../../games/bgg.js';
import { statusBadgeList } from '../../../games/badges.js';
import { KINDS, prefs, namesOf, offered, isYours, setOn, addTo, dropFrom } from '../../holds.js';

export class ModelExpansions extends Component {
    static sheets = ['../model.css'];
    obj = prop(null);
    kind = prop('expansion');
    had = prop([]);
    prefs = prefs;
    q = '';
    /** bumped after this component changed the game's list (games.json) */
    listRev = 0;

    get up() {
        return this.kind === 'upgrade';
    }

    get heading() {
        return this.up ? this.labels.upgrades : this.labels.expansions;
    }

    get hadSet() {
        return new Set(this.had || []);
    }

    get names() {
        this.listRev;
        return namesOf(this.obj, this.kind, this.had || []);
    }

    get rows() {
        const flags = this.obj[KINDS[this.kind].flags] || {};
        return this.names.map(n => {
            const had = this.hadSet.has(n);
            const on = had || !!flags[n];
            return { id: n, name: n, on, had, adding: on && !had && this.hadSet.size > 0, cls: on ? 'ex' : 'ex off' };
        });
    }

    get none() {
        return !this.names.length;
    }

    get offers() {
        this.listRev;
        return offered(this.obj, this.kind, this.had || []);
    }

    get candidates() {
        const byItem = new Map(this.offers.filter(x => this.up || !prefs.ownedOnly || isYours(x.it)).map(x => [x.it, x.name]));
        return search([...byItem.keys()], this.q, { limit: 200 })
            .slice(0, 12)
            .map(it => ({ id: String(it.id), name: byItem.get(it), badges: it.kind ? [{ key: 'yours', cls: 'badge', label: this.labels.yours }] : statusBadgeList(it) }));
    }

    get owned() {
        return this.offers.filter(x => isYours(x.it));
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

    setAllIn(e) {
        this.obj.allIn = e.detail;
    }

    newSearch() {
        this.q = '';
    }

    typed(e) {
        this.q = e.currentTarget.value;
    }

    keyed(e) {
        if (e.key !== 'Enter' || !this.q.trim()) return;
        e.preventDefault();
        const first = this.candidates[0];
        this.add(first && first.name.toLowerCase().startsWith(this.q.trim().toLowerCase()) ? first.name : this.q.trim());
    }

    async addAllOwned() {
        for (const x of this.owned) await addTo(this.obj, this.kind, x.name);
        this.listRev++;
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
        setOn(this.obj, this.kind, r.name, e.currentTarget.checked);
    }

    async drop(e, { r }) {
        await dropFrom(this.obj, this.kind, r.name);
        this.listRev++;
    }

    async add(name) {
        await addTo(this.obj, this.kind, name);
        this.q = '';
        this.listRev++;
    }
}
