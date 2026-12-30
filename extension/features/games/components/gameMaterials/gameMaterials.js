// <g-game-materials>: the Materials tab – the sleeves of the game and each of its expansions (several rows for different
// card sizes; products and prices in Settings › Materials), then the insert's filament. The View menu's Sleeves /
// Inserts switches leave them out. Costs only with Orders & prices, the insert only with Models (Settings › Features).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { state } from '../../../../app/state.js';
import { rs, features, toRaw } from '../../../../app/reactive-state.js';
import { shortExpansionName } from '../../bgg.js';
import { homeOf } from '../../family.js';
import { sleevesCost, filamentCost, sleeveLabel } from '../../costs.js';
import { newSleeveRow } from '../../cards.js';
import { sleeveless, readCards, raw, gameHere, expsOf, standalonesHere, usedInsert, gramsOf, showSleeves, showInserts, persist, money } from '../../games-data.js';
import { insertCost, kindOf } from '../../../inserts/insert.js';
import { perKgOf } from '../../../filaments/filaments.js';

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
        return features().inserts;
    }

    /** The insert's filament row: a game's, with inserts turned on (other people's or your models). */
    get hasInsert() {
        return this.isGame && this.models;
    }

    get products() {
        return (rs.settings.sleeves || []).map(p => ({ id: p.id, label: sleeveLabel(p) }));
    }

    /** The game (or the loose expansion) and its BGG expansions, then each game put under it with its own, each with its sleeve rows. */
    get blocks() {
        const it = this.item;
        const products = rs.settings.sleeves || [];
        const cur = rs.settings.currency || 'PLN';
        const items = [
            { it, name: it.type === 'expansion' ? it.name : format(this.labels.baseGame, { name: it.name }) },
            ...(this.isGame ? expsOf(it).map(e => ({ it: e, name: shortExpansionName(e.name, it.name) })) : []),
            ...(this.isGame ? standalonesHere(it).flatMap(s => [{ it: s, name: s.name }, ...expsOf(s).map(e => ({ it: e, name: shortExpansionName(e.name, s.name) }))]) : []),
        ];
        return items.map(({ it, name }) => ({
            key: it.id,
            it,
            name,
            counts: !!it.type,
            sleeveless: sleeveless(it),
            rows: (it.sleeves || []).map((r, i) => {
                const cost = sleevesCost([r], products);
                return { i, r, cost: cost && this.prices ? money(cost, cur) : '' };
            }),
        }));
    }

    /** The games whose Card Sets pages have the row's cards: its own, and those put under it (games-data.js cardGroups). */
    get cardPages() {
        const it = this.item;
        if (this.isGame) return [it, ...standalonesHere(it)].map(g => ({ page: g, items: [g, ...expsOf(g)] }));
        const id = homeOf(raw(), toRaw(it), gameHere);
        return [{ page: id ? { id, name: rs.bgg.items[id]?.name || it.name } : it, items: [it] }];
    }

    /** No sleeves for anything in this row (plastic cards): marked here, or on the game a loose expansion belongs to. */
    get noSleeves() {
        return sleeveless(this.item);
    }

    get gameSaysSo() {
        return this.noSleeves && !this.item.noSleeves;
    }

    get canRead() {
        return !!this.item.type;
    }

    /** The insert: the model it comes from (yours, or someone else's insert), its grams and cost – or a bought one's price. */
    get insert() {
        const u = usedInsert(this.item);
        if (!u) return null;
        const perKg = perKgOf(rs.settings, u.model || u.insert);
        if (u.model) {
            const m = u.model;
            return {
                href: `#/model/${encodeURIComponent(m.id)}`,
                title: m.title || m.id,
                grams: `${m.stats.filamentEstimated ? '~' : ''}${m.stats.filament} g`,
                cost: perKg && this.prices ? money(filamentCost(m.stats.filament, perKg), state.settings.currency || 'PLN') : '',
            };
        }
        const ins = u.insert;
        const cost = insertCost(ins, { filamentPerKg: perKg, currency: state.settings.currency || 'PLN' });
        const grams = gramsOf(u);
        return {
            href: `#/insert/${encodeURIComponent(ins.id)}`,
            title: ins.title || ins.id,
            grams: kindOf(ins) === 'print' ? (grams ? `${grams} g` : '–') : this.labels.bought,
            cost: cost && this.prices ? money(cost.amount, cost.currency) : '',
        };
    }

    setNoSleeves(e) {
        if (e.currentTarget.checked) this.item.noSleeves = true;
        else delete this.item.noSleeves;
        persist();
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
        b.it.sleeves.push(newSleeveRow(toRaw(b.it), toRaw(rs.settings).sleeves));
        persist();
    }

    readFromBgg() {
        readCards(this.cardPages, true);
    }
}
