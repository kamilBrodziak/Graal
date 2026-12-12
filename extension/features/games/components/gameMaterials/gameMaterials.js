// <g-game-materials>: the Materials tab – the sleeves of the game and each of its expansions (several rows for different
// card sizes; products and prices in Settings › Materials), then the insert's filament. The View menu's Sleeves /
// Inserts switches leave them out. Costs only with Orders & prices, the insert only with Models (Settings › Features).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { state } from '../../../../app/state.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { shortExpansionName } from '../../bgg.js';
import { sleevesCost, filamentCost, sleeveLabel } from '../../costs.js';
import { expsOf, insertModelOf, showSleeves, showInserts, persist, money } from '../../games-data.js';

export class GameMaterials extends Component {
    static sheets = ['../games.css'];
    item = prop();
    kind = prop();

    get isGame() {
        return this.kind === 'game';
    }

    get sleeves() {
        return showSleeves();
    }

    get inserts() {
        return showInserts();
    }

    get prices() {
        return features().orders;
    }

    get models() {
        return features().myModels;
    }

    /** The insert's filament row: a game's, with Models turned on. */
    get hasInsert() {
        return this.isGame && this.models;
    }

    get products() {
        return (rs.settings.sleeves || []).map(p => ({ id: p.id, label: sleeveLabel(p) }));
    }

    /** The game (or the loose expansion) and its BGG expansions, each with its sleeve rows. */
    get blocks() {
        const it = this.item;
        const products = rs.settings.sleeves || [];
        const cur = rs.settings.currency || 'PLN';
        const items = [
            { it, name: it.type === 'expansion' ? it.name : format(this.labels.baseGame, { name: it.name }) },
            ...(this.isGame ? expsOf(it).map(e => ({ it: e, name: shortExpansionName(e.name, it.name) })) : []),
        ];
        return items.map(({ it, name }) => ({
            key: it.id,
            it,
            name,
            rows: (it.sleeves || []).map((r, i) => {
                const cost = sleevesCost([r], products);
                return { i, r, cost: cost && this.prices ? money(cost, cur) : '' };
            }),
        }));
    }

    /** The insert's filament: the model it comes from, its grams and cost. */
    get insert() {
        const m = insertModelOf(this.item);
        if (!m) return null;
        const perKg = rs.settings.filamentPerKg;
        return {
            href: `#/model/${encodeURIComponent(m.id)}`,
            title: m.title || m.id,
            grams: `${m.stats.filamentEstimated ? '≈ ' : ''}${m.stats.filament} g`,
            cost: perKg && this.prices ? money(filamentCost(m.stats.filament, perKg), state.settings.currency || 'PLN') : '',
        };
    }

    setProduct(e, { s }) {
        s.r.productId = e.currentTarget.value;
        persist();
    }

    setCount(e, { s }) {
        const v = e.currentTarget.value;
        s.r.count = v === '' ? null : Number(v);
        persist();
    }

    removeRow(e, { b, s }) {
        b.it.sleeves.splice(s.i, 1);
        if (!b.it.sleeves.length) delete b.it.sleeves;
        persist();
    }

    addRow(e, { b }) {
        if (!b.it.sleeves) b.it.sleeves = [];
        b.it.sleeves.push({ productId: rs.settings.sleeves?.[0]?.id || '', count: null });
        persist();
    }
}
