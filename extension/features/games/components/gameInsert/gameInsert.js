// <g-game-insert>: the Insert tab – the model whose insert you use (picture, filament, cost, where it's published), the
// game's other models ("use for the cost" picks one), and "+ New model for this game".
import { Component, prop, track, format } from '../../../../core/ui/component/component.js';
import { state, thumbUrl } from '../../../../app/state.js';
import { dataVersion, features } from '../../../../app/reactive-state.js';
import { filamentCost } from '../../costs.js';
import { SITE_IDS, publishedAt } from '../../../models/published.js';
import { modelsFor, niceDate } from '../../view.js';
import { insertModelOf, showInserts, persist, money } from '../../games-data.js';

const SITE_NAMES = { printables: 'Printables', makerworld: 'MakerWorld' };
const grams = m => (Number(m.stats?.filament) > 0 ? `${m.stats.filamentEstimated ? '≈ ' : ''}${m.stats.filament} g` : '');

export class GameInsert extends Component {
    static sheets = ['../games.css'];
    game = prop();
    /** model id -> its picture's URL (loaded as they're shown) */
    pics = track({});

    get models() {
        return modelsFor(this.game);
    }

    get used() {
        return insertModelOf(this.game);
    }

    get main() {
        const m = this.used || this.models[0];
        return m ? this.card(m) : null;
    }

    get others() {
        const main = this.used || this.models[0];
        return this.models.filter(m => m !== main).map(m => this.card(m));
    }

    get noInsertFor() {
        return format(this.labels.noInsertFor, { name: this.game.name });
    }

    get countsNote() {
        if (!this.used) return this.labels.noAmount;
        return showInserts() ? this.labels.counts : this.labels.insertsOff;
    }

    get cost() {
        const m = this.main?.model;
        const perKg = state.settings.filamentPerKg;
        return m && grams(m) && perKg ? money(filamentCost(m.stats.filament, perKg), state.settings.currency || 'PLN') : '–';
    }

    /** The cost: with Orders & prices turned on (Settings › Features). */
    get prices() {
        return features().orders;
    }

    get published() {
        const at = this.main && publishedAt(this.main.model);
        return at ? niceDate(at) : this.labels.notYet;
    }

    get sites() {
        const m = this.main?.model;
        return m ? SITE_IDS.filter(s => m.published?.[s]).map(s => ({ id: s, name: SITE_NAMES[s], url: m.published[s].url || '#' })) : [];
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

    useModel(e, { m }) {
        this.game.insertModel = m.id;
        persist();
    }

    card(m) {
        const g = grams(m);
        const url = this.pics[m.id];
        return {
            id: m.id,
            href: `#/model/${encodeURIComponent(m.id)}`,
            title: m.title || m.id,
            grams: g,
            gramsText: g || this.labels.noFilament,
            gramsOrDash: g || '–',
            style: url ? `background-image: url("${url}")` : '',
            model: m,
        };
    }
}
