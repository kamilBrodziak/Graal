// <g-sell-consider>: Sell › Consider selling – your owned games by how much speaks for selling them (consider.js), the
// ones with a strong enough case or else the closest: a <g-sell-consider-row> each; games with no plays logged and the ones
// you keep have lists of their own; ⚙ What counts opens the formula over the list (<g-sell-formula>).
import { Component, format } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';
import { cv, LISTS, lists, ideas, money, couldBring } from '../../consider-data.js';

/** The most rows at first, and how many more each Show more adds. */
const PAGE = 20;

export class SellConsider extends Component {
    cv = cv;
    shown = PAGE;

    get all() {
        return lists();
    }

    get tabs() {
        const all = this.all;
        return LISTS.map(id => ({ id, label: this.labels[`list_${id}`], count: all[id].length }));
    }

    get ideas() {
        return ideas(this.all);
    }

    get suggested() {
        return this.ideas.suggested.slice(0, this.shown).map(idea => ({ key: idea.row.item.id, idea }));
    }

    get nearest() {
        return this.ideas.closest.map(idea => ({ key: idea.row.item.id, idea }));
    }

    get more() {
        return this.ideas.suggested.length > this.shown;
    }

    get onKept() {
        return cv.list === 'kept';
    }

    get empty() {
        return !this.all[cv.list].length;
    }

    get emptyText() {
        return this.labels[`empty_${cv.list}`];
    }

    get listHint() {
        const { decided } = this.all;
        const hint = this.labels[`hint_${cv.list}`];
        return decided && !this.onKept ? `${hint} ${format(this.labels.decided, { n: decided })}` : hint;
    }

    /** How many are suggested and what they could bring together. */
    get summary() {
        const list = this.ideas.suggested;
        if (this.onKept || !list.length) return '';
        const text = format(this.labels.reach, { n: list.length });
        const total = list.reduce((a, x) => a + (couldBring(x.row) || 0), 0);
        return total && features().orders ? `${text} ${format(this.labels.reachMoney, { money: money(total) })}` : text;
    }

    get closestHeading() {
        return this.ideas.suggested.length ? this.labels.closestMore : this.labels.closestOnly;
    }

    pickList(e) {
        cv.list = e.detail;
        this.shown = PAGE;
    }

    showMore() {
        this.shown += PAGE;
    }
}
