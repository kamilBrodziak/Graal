// <g-games-filters>: the Filters button and its panel – every filter the open tab has: the categories at its left
// (each with how many of its filters are on), the picked one's filters beside them. The column menus change the same ones (games-filters.js); the ones on show as chips beside the button (<g-games-chips>).
import { Component, format } from '../../../../core/ui/component/component.js';
import { view } from '../../view.js';
import { FILTERS, GROUPS, PLAYER_FITS } from '../../filters.js';
import { editable, filtersOn, clearFilters, chooseFilter, setFilterRange, choicesOf, findValues, filterName, filterProblem, groupName, fitName, unitOf } from '../../games-filters.js';

/** A searched filter's suggestions, one function each: the field keeps its own between draws. */
const FINDERS = Object.fromEntries(
    Object.keys(FILTERS)
        .filter(id => FILTERS[id].search)
        .map(id => [id, q => findValues(id, q)])
);

/** A field's value; what isn't a number ("1e") is taken out of it. */
function typedIn(input) {
    if (input.type === 'number' && input.validity.badInput) input.value = '';
    return input.value;
}

export class GamesFilters extends Component {
    open = false;
    picked = '';

    get buttonText() {
        const n = filtersOn().length;
        return n ? format(this.labels.filtersOn, { n }) : this.labels.filters;
    }

    get buttonCls() {
        return filtersOn().length ? 'fbtn on' : 'fbtn';
    }

    /** The categories with a filter on this tab. */
    get groups() {
        const on = filtersOn();
        return GROUPS.map(g => ({ id: g.id, label: groupName(g.id), filters: g.filters.filter(editable), count: g.filters.filter(id => on.includes(id)).length || null })).filter(
            g => g.filters.length
        );
    }

    /** The category shown: the one picked, else the first (also when this tab doesn't have it). */
    get group() {
        return this.groups.find(g => g.id === this.picked) || this.groups[0];
    }

    get fields() {
        return this.group.filters.map(id => this.fieldOf(id));
    }

    get fits() {
        return PLAYER_FITS.map(value => ({ value, label: fitName(value) }));
    }

    /** What follows a suggestion: how many of the tab's games have it. */
    get countOf() {
        return v => [{ key: 'n', cls: 'muted small', label: String(v.n) }];
    }

    toggled(e) {
        this.open = e.detail;
    }

    pickGroup(e) {
        this.picked = e.detail;
    }

    choose(e, { f, o }) {
        chooseFilter(f.id, o.value, !o.on);
    }

    setFrom(e, { f }) {
        setFilterRange(f.id, typedIn(e.currentTarget), f.to);
    }

    setTo(e, { f }) {
        setFilterRange(f.id, f.from, typedIn(e.currentTarget));
    }

    setPlayers(e) {
        view.filters.players.n = typedIn(e.currentTarget);
    }

    setFit(e) {
        view.filters.players.how = e.currentTarget.value;
    }

    addValue(e, { f }) {
        chooseFilter(f.id, e.detail.name, true);
        e.currentTarget.clearField();
    }

    dropValue(e, { f, p }) {
        chooseFilter(f.id, p, false);
    }

    clearAll() {
        clearFilters();
    }

    /** A filter as the template draws it: buttons to press, from – to, a player count, or a search with what's picked. */
    fieldOf(id) {
        const { kind, type, search, min, max, step } = FILTERS[id];
        const v = view.filters[id];
        const opts = choicesOf(id).map(o => ({ ...o, cls: o.on ? 'opt on' : 'opt', pressed: String(o.on) }));
        const problem = filterProblem(id);
        const bad = k => (problem?.at.includes(k) ? 'true' : null);
        return {
            id,
            name: filterName(id),
            problem: problem?.text,
            fromBad: bad('from'),
            toBad: bad('to'),
            nBad: bad('n'),
            opts,
            hasOpts: opts.length > 0,
            hasRange: !!type,
            inputType: type === 'date' ? 'date' : 'number',
            min,
            max,
            step,
            from: v.from,
            to: v.to,
            unit: unitOf(id),
            isPlayers: kind === 'players',
            n: v.n,
            how: v.how,
            find: search ? FINDERS[id] : null,
            picked: search ? [...v] : [],
        };
    }
}
