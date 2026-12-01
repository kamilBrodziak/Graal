// <g-game-detail>: an open row – its big cover, names and people on the left, its inner tabs on the right: Bought,
// Materials, Insert, Names, Total (a loose expansion and a universal upgrade have fewer). The open tab is kept in
// `view.inner` while the app is open.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { LANGS, BASE } from '../../../../core/lang.js';
import { tabOf, view, INNER, modelsFor } from '../../view.js';
import { isExtra, kidsOf, expsOf, localName, showSleeves } from '../../games-data.js';

export class GameDetail extends Component {
    static sheets = ['../games.css'];
    item = prop();
    rowKey = prop();
    kind = prop();

    /** The inner tabs this row has: id -> its count (null: no count shown). */
    get counts() {
        const g = this.item;
        if (this.kind === 'universal') return { bought: null, names: null };
        if (this.kind === 'loose') return { bought: null, materials: null, names: null };
        const exps = expsOf(g);
        return {
            bought: 1 + kidsOf(g).length,
            materials: showSleeves() ? [g, ...exps].reduce((a, x) => a + (x.sleeves || []).length, 0) : null,
            insert: modelsFor(g).length,
            names: null,
            // tabs with prices have a Total tab; wishlist / other have nothing bought
            ...(tabOf().tiles ? { total: null } : {}),
        };
    }

    get cur() {
        const ids = Object.keys(this.counts);
        const cur = view.inner.get(this.rowKey);
        return ids.includes(cur) ? cur : INNER.find(id => ids.includes(id));
    }

    get tabs() {
        const counts = this.counts;
        const cur = this.cur;
        return INNER.filter(id => id in counts).map(id => ({
            id,
            label: this.labels[`tab_${id}`],
            cls: id === cur ? 'on' : '',
            count: counts[id],
            hasCount: counts[id] !== null,
        }));
    }

    get is() {
        return { [this.cur]: true };
    }

    get img() {
        return this.item.image || this.item.thumbnail;
    }

    get names() {
        const it = this.item;
        const extra = isExtra(it);
        return LANGS.filter(l => l.id !== BASE)
            .map(l => ({ lang: l.id, short: l.short, name: extra ? it.names?.[l.id] : localName(it, l.id) }))
            .filter(n => n.name);
    }

    get designers() {
        return (this.item.designers || []).join(', ');
    }

    get publishers() {
        return (this.item.publishers || []).slice(0, 3).join(', ');
    }

    get plays() {
        return format(this.labels.plays, { n: this.item.numplays });
    }

    pick(e, { t }) {
        view.inner.set(this.rowKey, t.id);
    }
}
