// <g-cards-panel>: the card reader's panel on a game's Card Sets page on BGG – which game it's on, the
// cards found for your items, the ones saved before (what differs from the page: keep yours or take BGG's), the items
// the page has none of (pick another of its lines, type them, no cards, or later).
// Your click saves it all and opens the next game; nothing is saved or opened before.
import { Component, format } from '../../../../core/ui/component/component.js';
import { tell, dragFrom } from '../../../sell/teach/bridge.js';
import { cp, game, saveAndGoOn, skipGame, readPage, openPage } from '../../cards/cards-data.js';
import { sizeText } from '../../cards.js';

export class CardsPanel extends Component {
    static sheets = ['../../../sell/components/sellTeachPanel/sellTeachPanel.css'];
    cp = cp;

    get place() {
        const { games, at } = cp.job;
        return format(this.labels.place, { n: Math.min(at + 1, games.length), of: games.length });
    }

    /** The page's game; while the next one opens, the next one. */
    get gameName() {
        return game()?.name || '';
    }

    get working() {
        return ['reading', 'review', 'saving', 'failed'].includes(cp.step);
    }

    get review() {
        return cp.step === 'review';
    }

    get opening() {
        return cp.step === 'next';
    }

    get hasAsks() {
        return cp.asks.length > 0;
    }

    get changed() {
        return cp.changed.map(c => ({
            id: c.id,
            c,
            keep: !c.take,
            keepText: format(c.saved.from === 'you' ? this.labels.keepTyped : this.labels.keepSaved, { cards: this.cardsText(c.saved) }),
            takeText: format(this.labels.takeBgg, { cards: this.cardsText(c.cards) }),
        }));
    }

    get hasChanged() {
        return cp.changed.length > 0;
    }

    get kept() {
        return cp.kept.map(k => ({ id: k.id, name: k.name, text: this.cardsText(k.saved), why: k.gone ? this.labels.notOnPage : this.labels.same }));
    }

    get hasKept() {
        return cp.kept.length > 0;
    }

    /** Nothing found, different or to ask: the page has nothing new for you. */
    get nothingNew() {
        return !cp.found.length && !cp.changed.length && !cp.asks.length;
    }

    get saveLabel() {
        return cp.job.at + 1 < cp.job.games.length ? this.labels.saveNext : this.labels.saveLast;
    }

    get found() {
        return cp.found.map(f => ({ id: f.id, name: f.name, text: this.cardsText(f.cards) }));
    }

    get hasFound() {
        return cp.found.length > 0;
    }

    get lines() {
        return cp.others.map((o, i) => ({ value: `line:${i}`, label: `${o.name} (${this.cardsText(o.cards)})` }));
    }

    get asks() {
        return cp.asks.map(a => ({ id: a.id, a, typed: a.pick === 'typed' }));
    }

    get nextText() {
        return cp.left ? format(this.labels.nextIn, { name: this.gameName, n: cp.left }) : format(this.labels.next, { name: this.gameName });
    }

    get doneText() {
        const kept = cp.job.kept ? ` ${format(this.labels.doneKept, { n: cp.job.kept })}` : '';
        return format(this.labels.done, { n: cp.job.counted || 0 }) + kept;
    }

    get skippedText() {
        const n = cp.job.skipped?.length;
        return n ? format(this.labels.skipped, { n }) : '';
    }

    grab(e) {
        if (e.composedPath().some(n => n instanceof Element && n.matches('button, input, select, a'))) return;
        dragFrom(e);
    }

    closePanel() {
        tell('close');
    }

    keepMine(e, { x }) {
        x.c.take = false;
    }

    takeBgg(e, { x }) {
        x.c.take = true;
    }

    setPick(e, { x }) {
        x.a.pick = e.currentTarget.value;
    }

    save() {
        saveAndGoOn();
    }

    /** Only fills in the ones you haven't answered: saving is its own click. */
    noneHaveCards() {
        for (const a of cp.asks) if (!a.pick) a.pick = 'none';
    }

    skip() {
        skipGame();
    }

    readAgain() {
        readPage();
    }

    tryAgain() {
        openPage();
    }

    cardsText(cards) {
        if (!cards.sets.length) return this.labels.noCards;
        return cards.sets.map(s => `${sizeText(s.size)}: ${s.count}`).join(', ');
    }
}
