// <g-game-insert>: the Insert tab – the insert the game's total counts (picture, filament or price, cost, where it's
// from): a model of yours (My models) or someone else's insert you printed or bought (the Inserts page); the game's
// other ones ("use for the cost" picks one), "+ New model for this game" and "+ Insert by someone else".
import { Component, prop, track, format } from '../../../../core/ui/component/component.js';
import { state, thumbUrl } from '../../../../app/state.js';
import { dataVersion, features } from '../../../../app/reactive-state.js';
import { filamentCost } from '../../costs.js';
import { SITE_IDS, publishedAt } from '../../../models/published.js';
import { modelsFor, niceDate } from '../../view.js';
import { usedInsert, othersFor, insertPick, showInserts, persist, money } from '../../games-data.js';
import { insertCost, counts, kindOf } from '../../../inserts/insert.js';
import { perKgOf } from '../../../filaments/filaments.js';
import { iv, sourceName, amountOf, statusKey } from '../../../inserts/inserts-data.js';

const SITE_NAMES = { printables: 'Printables', makerworld: 'MakerWorld' };
const grams = m => (Number(m.stats?.filament) > 0 ? `${m.stats.filamentEstimated ? '~' : ''}${m.stats.filament} g` : '');

export class GameInsert extends Component {
    static sheets = ['../games.css'];
    game = prop();
    /** model id -> its picture's URL (loaded as they're shown) */
    pics = track({});

    get models() {
        return modelsFor(this.game);
    }

    get others() {
        return othersFor(this.game);
    }

    get used() {
        return usedInsert(this.game);
    }

    /** The one shown big: the one counted, else your first model, else the first of the others'. */
    get main() {
        const u = this.used;
        if (u?.model) return this.modelCard(u.model);
        if (u?.insert) return this.insertCard(u.insert);
        if (this.models[0]) return this.modelCard(this.models[0]);
        return this.others[0] ? this.insertCard(this.others[0]) : null;
    }

    get rest() {
        const key = this.main?.key;
        return [...this.models.map(m => this.modelCard(m)), ...this.others.map(i => this.insertCard(i))].filter(c => c.key !== key);
    }

    get myModels() {
        return features().myModels;
    }

    /** Other people's inserts are on (Settings › Features). */
    get othersOn() {
        return features().models;
    }

    get noInsertFor() {
        return format(this.labels.noInsertFor, { name: this.game.name });
    }

    get makeOneText() {
        return this.myModels && this.othersOn ? this.labels.makeOne : this.myModels ? this.labels.makeOnly : this.labels.addOne;
    }

    get countsNote() {
        if (!this.used) return this.main?.kind === 'insert' ? this.labels.notCounted : this.labels.noAmount;
        if (!showInserts()) return this.labels.insertsOff;
        return this.used.insert && kindOf(this.used.insert) === 'buy' ? this.labels.countsPrice : this.labels.counts;
    }

    /** The cost: with Orders & prices turned on (Settings › Features). */
    get prices() {
        return features().orders;
    }

    connectedCallback() {
        // each model's picture, once: on opening and when a model for the game is added (raw data: dataVersion)
        this.watch(
            () => (dataVersion.value, this.models.map(m => m.id).join('|')),
            () => {
                for (const m of this.models)
                    if (!(m.id in this.pics)) {
                        this.pics[m.id] = '';
                        thumbUrl(m.id).then(u => u && (this.pics[m.id] = u));
                    }
            },
            { now: true }
        );
    }

    newModel() {
        state.pendingGame = this.game.id;
        location.hash = '#/model/new';
    }

    /** Someone else's insert for this game: the Inserts page, its link field for this game. */
    addInsert() {
        iv.addFor = String(this.game.id);
        location.hash = '#/inserts';
    }

    useIt(e, { c }) {
        this.game.insertModel = c.pick;
        persist();
    }

    modelCard(m) {
        const g = grams(m);
        const url = this.pics[m.id];
        const perKg = perKgOf(state.settings, m);
        const at = publishedAt(m);
        return {
            key: `m:${m.id}`,
            kind: 'model',
            pick: m.id,
            href: `#/model/${encodeURIComponent(m.id)}`,
            title: m.title || m.id,
            amount: g || '–',
            sub: g || this.labels.noFilament,
            canUse: !!g,
            style: url ? `background-image: url("${url}")` : '',
            cost: g && perKg ? money(filamentCost(m.stats.filament, perKg), state.settings.currency || 'PLN') : '–',
            third: this.labels.published,
            thirdValue: at ? niceDate(at) : this.labels.notYet,
            sites: SITE_IDS.filter(s => m.published?.[s]).map(s => ({ id: s, name: SITE_NAMES[s], url: m.published[s].url || '#' })),
        };
    }

    insertCard(ins) {
        const kind = kindOf(ins);
        const c = insertCost(ins, { filamentPerKg: perKgOf(state.settings, ins), currency: state.settings.currency || 'PLN' });
        const pic = ins.images?.[0];
        const status = this.labels[statusKey(kind, ins.status)] || ins.status;
        return {
            key: `i:${ins.id}`,
            kind: 'insert',
            pick: insertPick(ins),
            href: `#/insert/${encodeURIComponent(ins.id)}`,
            title: ins.title || ins.id,
            amount: amountOf(ins) || '–',
            sub: [sourceName(ins), status, amountOf(ins)].filter(Boolean).join(' · '),
            canUse: counts(ins) && !!c,
            style: pic ? `background-image: url("${pic}")` : '',
            cost: c ? money(c.amount, c.currency) : '–',
            third: this.labels.from,
            thirdValue: [sourceName(ins), ins.author].filter(Boolean).join(' · ') || '–',
            sites: [{ id: ins.source, name: sourceName(ins), url: ins.url }],
        };
    }
}
