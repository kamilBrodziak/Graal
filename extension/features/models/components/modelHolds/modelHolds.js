// <g-model-holds onchange={…}>: what the model holds besides the game – its expansions and, when the template says them,
// its upgrades – as chips. A click on one: its note (in each language), leave it out of this model or put it back,
// remove it from the game's list (shared by every model of the game: holds.js). "+ Add" searches BGG's and your own
// ones. `change`: the game's list changed (games.json isn't reactive: the parent redraws what depends on it).
import { Component, format } from '../../../../core/ui/component/component.js';
import { marks } from '../../../../core/ui/marks.js';
import { ownTrIn } from '../../../../core/lang.js';
import { search } from '../../../games/bgg.js';
import { statusBadgeList } from '../../../games/badges.js';
import { KINDS, prefs, namesOf, offered, isYours, setOn, addTo, dropFrom } from '../../holds.js';
import { mp, template, sectionUses } from '../../model-data.js';

export class ModelHolds extends Component {
    static sheets = ['../model.css'];
    mp = mp;
    prefs = prefs;
    q = '';
    /** bumped after this component changed the game's list (games.json) */
    listRev = 0;

    /** The kinds the template's sections say. */
    get kinds() {
        mp.rev;
        return template().sections.some(s => sectionUses(s.id).has('upgrades')) ? ['expansion', 'upgrade'] : ['expansion'];
    }

    get heading() {
        return this.kinds.length > 1 ? this.labels.expansionsAndUpgrades : this.labels.expansions;
    }

    get chips() {
        mp.rev;
        this.listRev;
        return this.kinds.flatMap(kind => {
            const { flags, notes, key } = KINDS[kind];
            return namesOf(mp.model, kind).map(name => {
                const on = !!mp.model[flags]?.[name];
                const id = `${key}:${name}`;
                return {
                    id,
                    kind,
                    name,
                    notes,
                    on,
                    noted: on && !!String(ownTrIn(mp.model, notes, name, mp.lang) ?? '').trim(),
                    cls: `holds${on ? '' : ' off'}${on && marks.untr.has(id) ? ' untr' : ''}`,
                    hint: on ? this.labels[kind] : format(this.labels.offHint, { kind: this.labels[kind] }),
                    flip: on ? this.labels.leaveOut : this.labels.putBack,
                };
            });
        });
    }

    get offers() {
        this.listRev;
        return this.kinds.flatMap(kind => offered(mp.model, kind).map(x => ({ ...x, kind })));
    }

    get candidates() {
        const fits = this.offers.filter(x => x.kind === 'upgrade' || !prefs.ownedOnly || isYours(x.it));
        const byItem = new Map(fits.map(x => [x.it, x]));
        return search([...byItem.keys()], this.q, { limit: 200 })
            .slice(0, 12)
            .map(it => {
                const { kind, name } = byItem.get(it);
                const own = [{ key: 'yours', cls: 'badge', label: kind === 'upgrade' ? this.labels.upgrade : this.labels.yours }];
                return { id: `${kind}:${it.id}`, kind, name, badges: it.kind ? own : statusBadgeList(it) };
            });
    }

    get owned() {
        return this.offers.filter(x => x.kind === 'expansion' && isYours(x.it));
    }

    get ownedLabel() {
        return format(this.labels.addOwned, { n: this.owned.length });
    }

    get addPlaceholder() {
        return mp.model.game ? format(this.labels.search, { game: mp.model.game }) : this.labels.chooseGame;
    }

    /** What you typed as an entry of your own, of each kind. */
    get freeText() {
        const name = this.q.trim();
        if (!name || this.candidates.some(c => c.name.toLowerCase() === name.toLowerCase())) return [];
        return this.kinds.map(kind => ({ kind, label: format(this.labels[`addOwn_${kind}`], { name }) }));
    }

    flip(e, { c }) {
        setOn(mp.model, c.kind, c.name, !c.on);
    }

    async drop(e, { c }) {
        await dropFrom(mp.model, c.kind, c.name);
        this.listChanged();
    }

    newSearch() {
        this.q = '';
    }

    typed(e) {
        this.q = e.currentTarget.value;
    }

    keyed(e) {
        const name = this.q.trim();
        if (e.key !== 'Enter' || !name) return;
        e.preventDefault();
        const first = this.candidates[0];
        if (first?.name.toLowerCase().startsWith(name.toLowerCase())) this.add(first.kind, first.name);
        else this.add('expansion', name);
    }

    async addAllOwned() {
        for (const x of this.owned) await addTo(mp.model, x.kind, x.name);
        this.listChanged();
    }

    pickOne(e, { c }) {
        this.add(c.kind, c.name);
    }

    addFree(e, { f }) {
        this.add(f.kind, this.q.trim());
    }

    setOwnedOnly(e) {
        prefs.ownedOnly = e.detail;
    }

    async add(kind, name) {
        await addTo(mp.model, kind, name);
        this.q = '';
        this.listChanged();
    }

    listChanged() {
        this.listRev++;
        this.dispatch('change');
    }
}
