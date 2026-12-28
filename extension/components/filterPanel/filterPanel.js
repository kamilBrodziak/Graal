// <g-filter-panel filters={page's filters} hint={text}>: the Filters button and its panel, and the filters that are on as
// chips beside it (<g-filter-chips>). The panel has the categories at its left (each with how many of its filters are
// on), the picked one's filters beside them; last, once there are any, Saved filters: the sets you saved, each with what
// it filters and Apply. "Save filters…" beside Done keeps what's on as a set. `filters`: what app/page-filters.js
// pageFilters() makes, the same object the page's column menus use. The panel opens under the toolbar it's in, which
// must be position: relative.
import { Component, prop, format } from '../../core/ui/component/component.js';

/** The rail's entry for the saved sets, after the categories. */
const SAVED = '_saved';

/** A field's value; what isn't a number ("1e") is taken out of it. */
function typedIn(input) {
    if (input.type === 'number' && input.validity.badInput) input.value = '';
    return input.value;
}

export class FilterPanel extends Component {
    filters = prop(null);
    hint = prop('');
    open = false;
    picked = '';
    /** naming the set to save: what's typed */
    naming = false;
    setName = '';
    /** the set whose × waits for your yes */
    removing = '';
    /** a searched filter's suggestions, one function each: the field keeps its own between draws */
    finders = {};

    get count() {
        return this.filters.onIds().length;
    }

    get buttonText() {
        return this.count ? format(this.labels.filtersOn, { n: this.count }) : this.labels.filters;
    }

    get buttonCls() {
        return this.count ? 'fbtn on' : 'fbtn';
    }

    get chips() {
        return this.filters.chips();
    }

    get groups() {
        return this.filters.groups();
    }

    /** The rail: the categories, then the saved sets when there are any. */
    get rail() {
        const rail = this.groups.map(g => ({ id: g.id, label: g.label, count: g.on || null }));
        return this.sets.length ? [...rail, { id: SAVED, label: this.labels.saved }] : rail;
    }

    /** What's shown beside the rail: the one picked, else the first (also when it isn't there any more). */
    get shown() {
        return this.rail.find(r => r.id === this.picked)?.id || this.rail[0]?.id;
    }

    get onSaved() {
        return this.shown === SAVED;
    }

    get fields() {
        return (this.groups.find(g => g.id === this.shown)?.filters || []).map(id => this.fieldOf(id));
    }

    /** What follows a suggestion: how many of the page's rows have it. */
    get countOf() {
        return v => (v.n ? [{ key: 'n', cls: 'muted small', label: String(v.n) }] : []);
    }

    get sets() {
        return this.filters.sets().map(s => ({
            ...s,
            nothing: !s.parts.length,
            asking: s.id === this.removing,
            question: format(this.labels.removeSetAsk, { name: s.name }),
        }));
    }

    get nothingOn() {
        return !this.count;
    }

    get cantSave() {
        return this.nothingOn || !this.setName.trim();
    }

    /** A set with the name typed is there: saving replaces it. */
    get saveText() {
        return this.setName.trim() && this.filters.setNamed(this.setName) ? this.labels.replaceSet : this.labels.saveSet;
    }

    toggled(e) {
        this.open = e.detail;
        this.stopNaming();
        this.removing = '';
    }

    pickGroup(e) {
        this.picked = e.detail;
        this.removing = '';
    }

    choose(e, { f, o }) {
        this.filters.choose(f.id, o.value, !o.on);
    }

    setFrom(e, { f }) {
        this.filters.setRange(f.id, typedIn(e.currentTarget), f.to);
    }

    setTo(e, { f }) {
        this.filters.setRange(f.id, f.from, typedIn(e.currentTarget));
    }

    setPlayers(e, { f }) {
        this.filters.setPlayers(f.id, { n: typedIn(e.currentTarget) });
    }

    setHow(e, { f }) {
        this.filters.setPlayers(f.id, { how: e.currentTarget.value });
    }

    addValue(e, { f }) {
        this.filters.choose(f.id, e.detail.value, true);
        e.currentTarget.clearField();
    }

    dropValue(e, { f, p }) {
        this.filters.choose(f.id, p.value, false);
    }

    applySet(e, { s }) {
        this.filters.applySet(s.id);
    }

    askRemove(e, { s }) {
        this.removing = s.id;
    }

    keepSet() {
        this.removing = '';
    }

    removeSet(e, { s }) {
        this.filters.removeSet(s.id);
        this.removing = '';
    }

    clearAll() {
        this.filters.clearAll();
    }

    startNaming() {
        this.naming = true;
    }

    typeName(e) {
        this.setName = e.currentTarget.value;
    }

    /** Enter saves; Esc leaves only the naming, not the panel. */
    nameKeys(e) {
        if (e.key === 'Enter') this.saveSet();
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        this.stopNaming();
    }

    saveSet() {
        if (this.cantSave) return;
        this.filters.saveSet(this.setName);
        this.stopNaming();
        this.picked = SAVED;
    }

    stopNaming() {
        this.naming = false;
        this.setName = '';
    }

    dropFilter(e) {
        this.filters.clear(e.detail);
    }

    finderOf(id) {
        return (this.finders[id] ||= q => this.filters.find(id, q));
    }

    /** A filter as the template draws it: buttons to press, from – to, a player count, or a search with what's picked. */
    fieldOf(id) {
        const F = this.filters;
        const { kind, type, search, hows = [] } = F.defs[id];
        const v = F.value(id);
        const opts = F.choices(id).map(o => ({ ...o, cls: o.on ? 'opt on' : 'opt', pressed: String(o.on) }));
        const range = F.range(id);
        const bad = k => (range.problem?.at.includes(k) ? 'true' : null);
        return {
            ...range,
            id,
            name: F.name(id),
            problem: range.problem?.text,
            fromBad: bad('from'),
            toBad: bad('to'),
            nBad: bad('n'),
            opts,
            hasOpts: opts.length > 0,
            hasRange: !!type,
            unit: F.unit(id),
            isPlayers: kind === 'players',
            n: v.n,
            how: v.how,
            hows: hows.map(value => ({ value, label: F.howName(value) })),
            find: search ? this.finderOf(id) : null,
            picked: search ? v.map(value => ({ value, label: F.valueName(id, value) })) : [],
        };
    }
}
