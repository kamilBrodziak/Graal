// <g-sell-consider-row idea={idea}>: a game on Sell › Consider selling (consider.js Idea) – what speaks for selling it
// and what against, its score, Make an offer and Keep; a click opens it to every factor and the points it adds.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { currentLanguage } from '../../../../core/ui/component/labels.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { features } from '../../../../app/reactive-state.js';
import { boxOf } from '../../../games/bgg.js';
import { bggUrl } from '../../../games/view.js';
import { cv, formula, money, couldBring, keep, unkeep, keptUntil } from '../../consider-data.js';
import { reasons } from '../../consider.js';
import { createOffer } from '../../sell-data.js';

const percent = share => Math.round(share * 100);
const one = n => Math.round(n * 10) / 10;

/** A box's size as players say it: "30 × 30 × 7" (cm; BGG has millimetres). */
function boxCm(game) {
    const { w, l, d } = boxOf(game);
    return [w, l, d].map(mm => Math.max(1, Math.round(mm / 10))).join(' × ');
}

/** A length of time in the app's language: "45 days", "7 months", "2.5 years". */
function timeText(months) {
    const [n, unit] = months < 2 ? [Math.round(months * 30.44), 'day'] : months < 24 ? [Math.round(months), 'month'] : [one(months / 12), 'year'];
    return new Intl.NumberFormat(currentLanguage(), { style: 'unit', unit, unitDisplay: 'long', maximumFractionDigits: 1 }).format(n);
}

export class SellConsiderRow extends Component {
    idea = prop();

    get game() {
        return this.idea.row.item;
    }

    get open() {
        return cv.open.has(this.game.id);
    }

    get rowCls() {
        return this.open ? 'crow open' : 'crow';
    }

    get img() {
        return this.game.thumbnail || this.game.image;
    }

    get bgg() {
        return bggUrl(this.game);
    }

    /** The rules that keep it out of the suggestions (it shows among the closest). */
    get guards() {
        const { rules } = formula();
        return this.idea.guards.map(id => ({ id, label: format(this.labels[`guard_${id}`], { v: rules[id] }) }));
    }

    get reasons() {
        return reasons(this.idea).sell.map(p => ({ id: p.id, text: this.textOf(p) }));
    }

    get against() {
        const { keep: p } = reasons(this.idea);
        return p ? format(this.labels.against, { reason: this.textOf(p) }) : '';
    }

    get bring() {
        const v = couldBring(this.idea.row);
        return v ? format(this.labels.bring, { money: money(v) }) : '';
    }

    get scoreTitle() {
        return format(this.labels.scoreTitle, { score: this.idea.score });
    }

    get kept() {
        const day = keptUntil(this.game.id);
        return cv.list === 'kept' && day ? format(this.labels.keptUntil, { date: fmtDate(day) }) : '';
    }

    /** Every factor that counts: what it says, a bar from "keep" to "sell", its points of the most it can add. */
    get parts() {
        return this.idea.parts.map(p => ({
            id: p.id,
            name: this.labels[`name_${p.id}`],
            text: p.value === null ? this.labels.unknown : this.textOf(p),
            style: { width: `${percent(p.value ?? 0.5)}%` },
            cls: p.value === null ? 'fill none' : 'fill',
            points: format(this.labels.points, { n: Math.round(p.points), max: Math.round(p.weight * 100) }),
        }));
    }

    toggle(e) {
        if (e.target.closest('a, button')) return;
        if (this.open) cv.open.delete(this.game.id);
        else cv.open.add(this.game.id);
    }

    makeOffer() {
        location.hash = `#/sell/${createOffer({ id: this.game.id, name: this.game.name })}`;
    }

    keepIt() {
        keep(this.game.id);
    }

    suggestAgain() {
        unkeep(this.game.id);
    }

    /** What a factor says about the game, in words. */
    textOf(p) {
        const say = (key, values) => format(this.labels[key], values);
        switch (p.id) {
            case 'dust':
                return say(p.played ? 'say_dust' : 'say_waiting', { time: timeText(p.months) });
            case 'rating':
                return say('say_rating', { mine: p.mine, average: one(p.average) });
            case 'money':
                return features().privacy || !percent(p.above) ? say('say_cost', { cost: money(p.cost) }) : say('say_money', { cost: money(p.cost), n: percent(p.above) });
            case 'players':
                return say('say_players', { n: percent(p.fit) });
            case 'plays':
                return say('say_plays', { n: p.plays });
            case 'perPlay':
                return say('say_perPlay', { each: money(p.each) });
            case 'weight':
                return say(p.value < 0.5 ? 'say_weightNear' : 'say_weight', { weight: one(p.heavy), usual: one(p.usual) });
            default:
                return say(percent(p.above) ? 'say_box' : 'say_boxSmallest', { size: boxCm(this.game), n: percent(p.above) });
        }
    }
}
