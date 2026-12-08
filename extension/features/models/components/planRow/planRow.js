// <g-plan-row plan={p}>: one plan on the Plans page, a <g-fold-card>. Its row: ⋮⋮ (drag, or ↑ ↓ on it, to change the
// order the forum lists the plans in), the game's cover, name and text, what it covers (ALL IN, expansions, upgrades),
// the model an update changes or the game's BGG status, × (asks: <g-confirm-bar>). Open: the game, the text (in the
// language picked on the page), "In forum posts", the plan's line as the forum post lists it, the expansions and
// upgrades (<g-model-expansions place="plan">: what the model has is locked) and Create model / Update model (asks
// first, saying what it will do). A done plan: when it became a model, a link to it, Reopen.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { BASE, LANGS, tr } from '../../../../core/lang.js';
import { statusBadgeList, gameSuggestMeta } from '../../../games/badges.js';
import { state, setGameName } from '../../../../app/state.js';
import { view, plans, gameOf, findGames, modelsFor, targetOf, hadOf, addingOf, tickedOf, forumOf, nextVersionOf, removePlan, movePlan, moveBy, createModel, updateModel } from '../../plans-data.js';

/** A plan by its id (the one being dragged). */
const findPlan = id => plans().items.find(p => p.id === id);

export class PlanRow extends Component {
    plan = prop();
    busy = false;
    /** bumped after the game's own name changed (games.json isn't reactive) */
    nameRev = 0;

    get p() {
        return this.plan;
    }

    get isOpen() {
        return !this.p.done && view.open.has(this.p.id);
    }

    get stateCls() {
        return [this.isOpen ? 'open' : '', this.p.done ? 'done' : '', view.drag === this.p.id ? 'dragging' : ''].filter(Boolean).join(' ');
    }

    get isUpdate() {
        return this.p.kind === 'update';
    }

    get movable() {
        return !this.p.done;
    }

    get arrow() {
        if (this.p.done) return '✓';
        return this.isOpen ? '▾' : '▸';
    }

    get game() {
        return gameOf(this.p);
    }

    get thumb() {
        return this.game?.thumbnail || '';
    }

    get initials() {
        return (this.p.game || '?')
            .split(/[\s:–-]+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(w => w[0].toUpperCase())
            .join('');
    }

    get gameName() {
        this.nameRev;
        return (view.lang !== BASE && state.games[this.p.game]?.names?.[view.lang]) || this.p.game;
    }

    get lineText() {
        return tr(this.p, 'text', view.lang) || this.labels.noText;
    }

    get target() {
        return this.isUpdate ? targetOf(this.p) : null;
    }

    get badges() {
        const L = this.labels;
        const p = this.p;
        const t = tickedOf(p);
        const out = [];
        if (p.done) {
            out.push({ key: 'done', cls: 'badge accent', label: format(this.isUpdate ? L.doneUpdated : L.doneCreated, { date: p.doneAt || '' }) });
            return out;
        }
        if (p.allIn) out.push({ key: 'exp', cls: 'badge accent', label: L.allIn, hint: L.allInHint });
        else if (t.expansions.length)
            out.push({ key: 'exp', cls: 'badge', label: format(t.expansions.length === 1 ? L.oneExpansion : L.expansions, { n: t.expansions.length }), hint: t.expansions.join(', ') });
        if (t.upgrades.length) out.push({ key: 'up', cls: 'badge', label: format(t.upgrades.length === 1 ? L.oneUpgrade : L.upgrades, { n: t.upgrades.length }), hint: t.upgrades.join(', ') });
        if (this.isUpdate && p.game) out.push(this.target ? { key: 'model', cls: 'badge info', label: this.target.title, hint: L.modelHint } : { key: 'model', cls: 'badge warn', label: L.noModel });
        if (!this.isUpdate && this.game) out.push(...statusBadgeList(this.game).map(b => ({ ...b, key: `st:${b.key}` })));
        if (p.post === false) out.push({ key: 'post', cls: 'badge warn', label: L.notPosted, hint: L.notPostedHint });
        return out;
    }

    get doneHref() {
        const id = this.p.madeModel;
        return id && state.models.some(m => m.id === id) ? `#/model/${encodeURIComponent(id)}` : '';
    }

    get askingRemove() {
        return view.confirm?.kind === 'remove' && view.confirm.id === this.p.id;
    }

    get askingConvert() {
        return view.confirm?.kind === 'convert' && view.confirm.id === this.p.id;
    }

    get removeText() {
        return this.p.game ? format(this.labels.removeAsk, { game: this.p.game }) : this.labels.removeAskEmpty;
    }

    /* ---------- open ---------- */

    get findGame() {
        return q => findGames(this.p.kind, q);
    }

    get gameMeta() {
        return it => (it.local ? [] : gameSuggestMeta(it));
    }

    get focusGame() {
        return view.focus === this.p.id;
    }

    get gameNameHere() {
        this.nameRev;
        if (view.lang === BASE || !this.p.game) return null;
        const label = LANGS.find(l => l.id === view.lang)?.label || view.lang;
        return {
            label: format(this.labels.nameIn, { lang: label }),
            value: state.games[this.p.game]?.names?.[view.lang] || '',
            placeholder: this.game?.names?.[view.lang] || this.p.game,
        };
    }

    get posted() {
        return this.p.post !== false;
    }

    get fieldKey() {
        return `plan:${this.p.id}`;
    }

    get forum() {
        const f = forumOf(this.p);
        return { ...f, lines: f.lines.map(l => ({ ...l, cls: [l.me ? 'me' : '', l.off ? 'off' : ''].filter(Boolean).join(' ') })) };
    }

    get hadExp() {
        return hadOf(this.p, 'expansions');
    }

    get hadUp() {
        return hadOf(this.p, 'upgrades');
    }

    get manyModels() {
        return modelsFor(this.p).length > 1;
    }

    get modelOpts() {
        return modelsFor(this.p).map(m => ({ id: m.id, title: m.title }));
    }

    get targetHref() {
        return this.target ? `#/model/${encodeURIComponent(this.target.id)}` : '';
    }

    get modelNote() {
        if (!this.isUpdate) return this.labels.createNote;
        return this.p.game ? (this.target ? '' : this.labels.noModelNote) : this.labels.chooseGame;
    }

    get canConvert() {
        return !this.busy && !!this.p.game && (!this.isUpdate || !!this.target);
    }

    get convertLabel() {
        return this.isUpdate ? this.labels.updateModel : this.labels.createModel;
    }

    get convertText() {
        return this.isUpdate ? format(this.labels.updateAsk, { model: this.target?.title || '' }) : format(this.labels.createAsk, { game: this.p.game });
    }

    get convertPoints() {
        const L = this.labels;
        const p = this.p;
        const t = tickedOf(p);
        if (!this.isUpdate) {
            const what = [p.allIn ? L.allIn : t.expansions.length ? format(L.expansions, { n: t.expansions.length }) : L.baseGame];
            if (t.upgrades.length) what.push(format(L.upgrades, { n: t.upgrades.length }));
            return [format(L.ptCreate, { what: what.join(', ') }), p.text ? L.ptSummary : '', L.ptDone].filter(Boolean);
        }
        const adding = addingOf(p);
        return [
            adding.length ? format(L.ptAdds, { names: adding.join(', ') }) : L.ptNothingNew,
            p.allIn && !this.target?.allIn ? L.ptAllIn : '',
            p.text ? format(L.ptUpdate, { v: nextVersionOf(p) }) : '',
            L.ptDone,
        ].filter(Boolean);
    }

    renderedCallback() {
        if (view.focus === this.p.id) view.focus = '';
    }

    toggle() {
        if (this.p.done) return;
        if (this.isOpen) view.open.delete(this.p.id);
        else view.open.add(this.p.id);
    }

    dragOver(e) {
        if (!this.canDrop()) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    }

    dropHere(e) {
        if (!this.canDrop()) return;
        e.preventDefault();
        movePlan(view.drag, this.p.id);
        view.drag = '';
    }

    dragStart(e) {
        view.drag = this.p.id;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', this.p.id);
    }

    dragEnd() {
        view.drag = '';
    }

    /** ↑ / ↓ on ⋮⋮: one place up or down */
    async gripKey(e) {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        moveBy(this.p, e.key === 'ArrowUp' ? -1 : 1);
        await Promise.resolve(); // the row drawn in its new place
        this.refs.grip?.focus();
    }

    reopen() {
        this.p.done = false;
        delete this.p.doneAt;
        view.tab = this.p.kind;
        view.open.add(this.p.id);
    }

    askRemove() {
        view.confirm = { kind: 'remove', id: this.p.id };
    }

    cancelAsk() {
        view.confirm = null;
    }

    confirmRemove() {
        view.confirm = null;
        removePlan(this.p);
    }

    async confirmConvert() {
        this.busy = true;
        try {
            await (this.isUpdate ? updateModel(this.p) : createModel(this.p));
        } finally {
            this.busy = false;
        }
    }

    pickGame(e) {
        this.setGame(e.detail.name, e.detail.id);
    }

    typeGame(e) {
        this.setGame(e.detail);
    }

    async setLocalName(e) {
        await setGameName(this.p.game, view.lang, e.currentTarget.value);
        this.nameRev++;
    }

    setPosted(e) {
        this.p.post = e.detail;
    }

    pickModel(e) {
        this.p.model = e.currentTarget.value;
    }

    askConvert() {
        view.confirm = { kind: 'convert', id: this.p.id };
    }

    /** the plan being dragged may move here: another open plan of the same kind */
    canDrop() {
        const other = view.drag ? findPlan(view.drag) : null;
        return !!other && other.id !== this.p.id && !other.done && other.kind === this.p.kind;
    }

    setGame(name, id) {
        this.p.game = name || '';
        if (id) this.p.bggId = id;
        else delete this.p.bggId;
        delete this.p.model;
    }
}
