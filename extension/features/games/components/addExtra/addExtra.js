// <g-add-extra game={g}>: your own expansion, upgrade or bundle for a game (playmat, metal coins…), its name in your
// other languages too (optional; editable later in the Names tab). Without a game: a universal upgrade.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { newId } from '../../../../core/id.js';
import { rs } from '../../../../app/reactive-state.js';
import { persist } from '../../games-data.js';

export class AddExtra extends Component {
    game = prop();

    get langs() {
        return LANGS.filter(l => l.id !== BASE).map(l => ({ ...l, placeholder: format(this.labels.optional, { lang: l.label }), title: format(this.labels.nameIn, { lang: l.label }) }));
    }

    get placeholder() {
        return this.game ? this.labels.namePlaceholder : this.labels.namePlaceholderUniversal;
    }

    get addLabel() {
        return this.game ? this.labels.add : this.labels.addUniversal;
    }

    enter(e) {
        if (e.key === 'Enter') this.add();
    }

    add() {
        const input = this.refs.name;
        const n = input.value.trim();
        if (!n) return input.focus();
        const id = newId('x');
        const locals = [...this.shadowRoot.querySelectorAll('input.lname')];
        const names = Object.fromEntries(locals.map(i => [i.dataset.lang, i.value.trim()]).filter(([, v]) => v));
        const more = Object.keys(names).length ? { names } : {};
        const db = rs.bgg;
        const kind = this.game ? this.refs.kind.value : 'upgrade';
        if (this.game && kind === 'bundle') db.bundles[id] = { id, baseId: this.game.id, name: n, items: [{ kind: 'bgg', id: this.game.id }], ...more };
        else db.extras[id] = { id, baseId: this.game ? this.game.id : null, name: n, kind, ...more };
        for (const i of [input, ...locals]) i.value = '';
        persist();
    }
}
