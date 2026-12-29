// <g-sell-formula>: the popover of ⚙ What counts on Sell › Consider selling – how much each factor counts (or a ready-made set of
// them), the games never suggested, how long a break is long for you and how strong a case it takes. Every change is
// saved (settings.json `sellFormula`) and the list follows it.
import { Component, format } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';
import { formula, factors, preset, usualBreak, reach, setLevel, setRule, scoreShares, yours, money, setFormula, pickPreset, resetFormula } from '../../consider-data.js';
import { LEVELS, PRESETS, SUGGEST_FROM } from '../../consider.js';
import { mainCurrency } from '../../sell-data.js';

/** A number field's value: above zero, else null (empty: the rule is off). */
const numberOf = e => {
    const n = Number(e.currentTarget.value);
    return n > 0 ? n : null;
};

const one = n => Math.round(n * 10) / 10;

export class SellFormula extends Component {
    get presets() {
        return Object.keys(PRESETS).map(id => ({ id, label: this.labels[`preset_${id}`], title: this.labels[`preset_${id}Title`] }));
    }

    get preset() {
        return preset();
    }

    get levels() {
        return Object.keys(LEVELS).map(id => ({ id, label: this.labels[`level_${id}`] }));
    }

    get factors() {
        const { levels } = formula();
        const share = scoreShares();
        const hints = this.hints;
        return factors().map(({ id }) => ({ id, name: this.labels[`name_${id}`], hint: hints[id], level: levels[id], isDust: id === 'dust', share: this.shareText(levels[id], share[id]) }));
    }

    /** What says keep, what is neutral and what says sell, in your own numbers; in general words where they aren't known (or privacy hides them). */
    get hints() {
        const y = yours();
        const shown = !features().privacy;
        const say = (id, known, values) => (known ? format(this.labels[`yours_${id}`], values) : this.labels[`hint_${id}`]);
        return {
            dust: say('dust', true, { n: y.turn, twice: y.turn * 2 }),
            rating: say('rating', y.rating, { average: one(y.rating), low: one(y.lowest) }),
            money: say('money', y.cost && shown, { cost: money(y.cost) }),
            players: say('players', y.players, { n: y.players }),
            plays: say('plays', y.plays, { n: y.plays }),
            perPlay: say('perPlay', y.perPlay && shown, { each: money(y.perPlay) }),
            weight: say('weight', y.weight, { usual: one(y.weight) }),
            box: this.labels.hint_box,
        };
    }

    get allOff() {
        return this.factors.every(f => f.level === 'off');
    }

    get rules() {
        return formula().rules;
    }

    get formula() {
        return formula();
    }

    get prices() {
        return features().orders;
    }

    get minCostLabel() {
        return format(this.labels.minCost, { currency: mainCurrency() });
    }

    get usualBreak() {
        return usualBreak();
    }

    /** How strong a case it takes, each with the games it suggests now. */
    get suggest() {
        const counts = reach();
        return Object.keys(SUGGEST_FROM).map(id => ({ id, label: this.labels[`suggest_${id}`], count: counts[id] }));
    }

    pickPreset(e) {
        pickPreset(e.detail);
    }

    pickLevel(e, { f }) {
        setLevel(f.id, e.detail);
    }

    setRule(e) {
        setRule(e.currentTarget.name, numberOf(e));
    }

    setTurn(e) {
        setFormula({ turnMonths: numberOf(e) });
    }

    pickSuggest(e) {
        setFormula({ suggest: e.detail });
    }

    reset() {
        resetFormula();
    }

    /** "27% of the score"; a factor that doesn't count says so. */
    shareText(level, points) {
        if (points) return format(this.labels.share, { n: Math.round(points) });
        return level === 'off' ? this.labels.notCounted : this.labels.playedOnly;
    }
}
