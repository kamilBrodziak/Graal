// <g-name-cell>: one name in one of your languages – yours or your BGG edition's; ✎ edits it, an empty name goes back to
// BGG's / English. kind: where yours is kept – a game's in games.json (shared with its models and plans), an
// expansion's on its BGG entry (myNames), your own entry's / bundle's on it (names).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { state, setGameName } from '../../../../app/state.js';
import { dataVersion, bumpData } from '../../../../app/reactive-state.js';
import { shortExpansionName } from '../../bgg.js';
import { persist } from '../../games-data.js';

export class NameCell extends Component {
    item = prop();
    language = prop();
    kind = prop();
    base = prop();
    editing = false;
    focusNext = false;

    /** Yours (games.json isn't reactive: dataVersion is bumped after setGameName). */
    get own() {
        dataVersion.value;
        const it = this.item;
        const l = this.language.id;
        return this.kind === 'game' ? state.games[it.name]?.names?.[l] : this.kind === 'expansion' ? it.myNames?.[l] : it.names?.[l];
    }

    get fromBgg() {
        return this.kind === 'extra' ? '' : this.item.names?.[this.language.id] || '';
    }

    get shown() {
        return this.short(this.own || this.fromBgg || '');
    }

    get shownTitle() {
        return this.own ? this.labels.yours : this.labels.bggEdition;
    }

    get bggOnly() {
        return !this.own && !!this.fromBgg;
    }

    get placeholder() {
        return format(this.labels.placeholder, { name: this.short(this.item.name), lang: this.language.label });
    }

    get inputTitle() {
        return this.kind === 'extra' ? this.labels.emptyExtra : this.labels.empty;
    }

    get editTitle() {
        return format(this.labels.edit, { lang: this.language.label });
    }

    renderedCallback() {
        if (this.editing && this.focusNext && this.refs.input) {
            this.focusNext = false;
            this.refs.input.focus();
            this.refs.input.select();
        }
    }

    edit() {
        this.editing = true;
        this.focusNext = true;
    }

    key(e) {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') {
            e.currentTarget.value = this.shown;
            e.currentTarget.blur();
        }
    }

    async done(e) {
        if (!this.editing) return;
        const v = e.currentTarget.value.trim();
        this.editing = false;
        // the same as BGG's edition name: nothing of your own to keep
        await this.setOwn(v && v !== this.short(this.fromBgg) ? v : '');
    }

    /** An expansion shows its short name (without the game's). */
    short(n) {
        const base = this.base;
        const l = this.language.id;
        return base && n ? shortExpansionName(n, state.games[base.name]?.names?.[l] || base.names?.[l] || base.name) : n;
    }

    async setOwn(v) {
        const it = this.item;
        const l = this.language.id;
        if (this.kind === 'game') {
            await setGameName(it.name, l, v);
            return bumpData();
        }
        const key = this.kind === 'expansion' ? 'myNames' : 'names';
        const names = { ...(it[key] || {}) };
        if (v) names[l] = v;
        else delete names[l];
        if (Object.keys(names).length) it[key] = names;
        else delete it[key];
        persist();
    }
}
