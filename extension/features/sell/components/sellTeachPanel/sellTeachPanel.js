// <g-sell-teach-panel>: the teaching panel on a sale portal's "new offer" page (features/sell/teach). Its header
// moves the panel. The screens of the portal's form (Screen 1, 2… – you click the portal's own "next" yourself, then
// the next screen here); on the screen you're on, the fields picked, in the order a fill goes through them (↑ ↓),
// each with where it is on the page, Try (a sample typed in, a made-up picture for the photos), ◎ (show it) and
// its answer when you give one (your own fields, the category); the fields still to pick, and your own ones (a parcel
// size, "private person") and the game's facts the form asks for (players, play time…: chosen per offer from BGG
// among the list's options, read off the page with ⟳ Options, and what a made-up game would get shown); the screen's
// "next" button, the button that starts over when the portal offers to continue an unfinished offer, and the form's
// publish button (recorded, never pressed); what's missing, and Save (the app takes it into Settings › Portals).
import { Component, format } from '../../../../core/ui/component/component.js';
import { tell, dragFrom } from '../../teach/bridge.js';
import {
    tp,
    offerFields,
    pick,
    pickButton,
    tryField,
    show,
    forget,
    move,
    setAnswer,
    setTypeAnswer,
    addOwn,
    dropOwn,
    goScreen,
    newScreen,
    dropScreen,
    clearNext,
    clearFinal,
    clearStartOver,
    missing,
    save,
    findField,
    readOptions,
    sampleChoice,
} from '../../teach/teach-data.js';
import { OWN_KINDS, CATEGORY_TYPES, needsAnswer, isFact } from '../../teaching.js';

export class SellTeachPanel extends Component {
    tp = tp;
    ownName = '';
    ownKind = 'text';

    get portalName() {
        return tp.portal?.name || '';
    }

    get screens() {
        return tp.draft.screens.map((s, i) => ({ id: s.id, i, name: format(this.labels.screen, { n: i + 1 }), cls: i === tp.cur ? 'on' : '' }));
    }

    get canDropScreen() {
        return tp.draft.screens.length > 1;
    }

    get screen() {
        return tp.draft.screens[tp.cur];
    }

    get isLast() {
        return tp.cur === tp.draft.screens.length - 1;
    }

    get screenHint() {
        return tp.cur === 0 ? this.labels.screenFirst : format(this.labels.screenNext, { n: tp.cur });
    }

    get fields() {
        const list = this.screen.fields;
        return list.map((f, i) => {
            const here = tp.here[f.id];
            const must = needsAnswer(f);
            const fact = isFact(f.id);
            return {
                id: f.id,
                f,
                name: this.nameOf(f),
                control: this.labels[`control_${f.control}`] || f.control,
                where: this.whereOf(f),
                hereMark: here ? '✓' : '–',
                hereCls: here ? 'here yes' : 'here',
                hereTitle: here ? this.labels.onPage : this.labels.notOnPage,
                ask: must || fact,
                answer: f.answer || '',
                // the category another type of offer goes in (empty: the same as a game's)
                typeAnswers: f.id === 'category' ? CATEGORY_TYPES.map(t => ({ t, value: f.answers?.[t] || '', hint: format(this.labels.answerFor, { type: this.labels[`type_${t}`] }) })) : [],
                answerHint: fact ? this.labels.answerFact : f.id === 'category' ? this.labels.answerCategory : this.labels.answerOwn,
                // a list whose options are read off the page (the site's own: open it first)
                canRead: f.control === 'choice',
                factNote: fact ? this.factNote(f) : '',
                listId: `opts-${f.id}`,
                options: (f.options || []).map((o, k) => ({ k, o })),
                askCls: { answer: true, missing: must && !String(f.answer || '').trim() },
                first: i === 0,
                last: i === list.length - 1,
                picking: tp.picking === f.id,
            };
        });
    }

    get noFields() {
        return !this.screen.fields.length;
    }

    get toPick() {
        return this.pickRows(
            offerFields().filter(f => !f.fact),
            true
        );
    }

    get factsToPick() {
        return this.pickRows(
            offerFields().filter(f => f.fact),
            false
        );
    }

    get noFactsToPick() {
        return !this.factsToPick.length;
    }

    pickRows(fields, withOwn) {
        const offer = fields.filter(f => !findField(tp.draft, f.id)).map(f => ({ id: f.id, f, name: this.labels[`field_${f.id}`], hint: this.labels[`fieldHint_${f.id}`], need: f.need, own: false }));
        const own = withOwn ? tp.draft.own.map(o => ({ id: o.id, f: o, name: o.name, hint: this.labels[`kindHint_${o.kind}`], need: false, own: true })) : [];
        return [...offer, ...own].map(r => ({ ...r, picking: tp.picking === r.id, pickLabel: tp.picking === r.id ? this.labels.picking : this.labels.pick }));
    }

    get nothingToPick() {
        return !this.toPick.length;
    }

    get kinds() {
        return OWN_KINDS.map(id => ({ id, label: this.labels[`kind_${id}`] }));
    }

    get canAddOwn() {
        return !!this.ownName.trim();
    }

    get next() {
        return this.screen.next;
    }

    get nextLabel() {
        return this.isLast ? this.labels.nextLast : format(this.labels.nextTo, { n: tp.cur + 2 });
    }

    get nextText() {
        return this.next ? format(this.labels.buttonIs, { text: this.next.text || '?' }) : this.labels.noButton;
    }

    get nextPick() {
        return tp.picking === 'next' ? this.labels.picking : this.labels.pick;
    }

    get final() {
        return tp.draft.final;
    }

    get finalText() {
        return this.final ? format(this.labels.buttonIs, { text: this.final.text || '?' }) : this.labels.noButton;
    }

    get startOver() {
        return tp.draft.startOver;
    }

    get startOverText() {
        return this.startOver ? format(this.labels.buttonIs, { text: this.startOver.text || '?' }) : this.labels.noButton;
    }

    get startOverPick() {
        return tp.picking === 'startOver' ? this.labels.picking : this.labels.pick;
    }

    get finalPick() {
        return tp.picking === 'final' ? this.labels.picking : this.labels.pick;
    }

    get noteText() {
        const n = tp.note;
        return n ? format(this.labels[`note_${n.key}`] || n.key, n.vars) : '';
    }

    get noteCls() {
        return { note: true, warn: tp.note?.kind === 'warn' };
    }

    get missingLines() {
        const m = missing();
        const out = [];
        if (m.fields.length) out.push(format(this.labels.missingFields, { fields: m.fields.map(id => this.labels[`field_${id}`]).join(', ') }));
        if (m.noAnswer.length) out.push(format(this.labels.missingAnswers, { fields: m.noAnswer.map(id => this.nameOf({ id, ...this.fieldById(id) })).join(', ') }));
        if (m.noNext.length) out.push(format(this.labels.missingNext, { screens: m.noNext.join(', ') }));
        return out.map((t, k) => ({ k, t }));
    }

    get complete() {
        return !this.missingLines.length;
    }

    get savedText() {
        return tp.saved ? this.labels.saved : '';
    }

    grab(e) {
        if (e.composedPath().some(n => n instanceof Element && n.matches('button, input, select, a'))) return;
        dragFrom(e);
    }

    closePanel() {
        tell('close');
    }

    goTo(e, { s }) {
        goScreen(s.i);
    }

    addScreen() {
        newScreen();
    }

    removeScreen() {
        dropScreen(tp.cur);
    }

    up(e, { r }) {
        move(r.id, -1);
    }

    down(e, { r }) {
        move(r.id, 1);
    }

    pickIt(e, { r }) {
        pick({ ...r.f, id: r.id });
    }

    tryIt(e, { r }) {
        tryField(r.f);
    }

    showIt(e, { r }) {
        show(r.f);
    }

    forgetIt(e, { r }) {
        forget(r.id);
    }

    answer(e, { r }) {
        setAnswer(r.id, e.currentTarget.value.trim());
    }

    answerFor(e, { r, a }) {
        setTypeAnswer(r.id, a.t, e.currentTarget.value.trim());
    }

    dropOwnIt(e, { r }) {
        dropOwn(r.id);
    }

    typeOwn(e) {
        this.ownName = e.currentTarget.value;
    }

    setOwnKind(e) {
        this.ownKind = e.currentTarget.value;
    }

    addOwnField() {
        addOwn(this.ownName, this.ownKind);
        this.ownName = '';
    }

    pickNext() {
        pickButton('next');
    }

    showNext() {
        show(this.next);
    }

    forgetNext() {
        clearNext();
    }

    pickFinal() {
        pickButton('final');
    }

    showFinal() {
        show(this.final);
    }

    forgetFinal() {
        clearFinal();
    }

    pickStartOver() {
        pickButton('startOver');
    }

    showStartOver() {
        show(this.startOver);
    }

    forgetStartOver() {
        clearStartOver();
    }

    readIt(e, { r }) {
        readOptions(r.f);
    }

    factNote(f) {
        if (!f.options?.length) return this.labels.factNoOptions;
        return format(this.labels.factChoice, { choice: sampleChoice(f) || this.labels.factNone });
    }

    saveIt() {
        save();
    }

    nameOf(f) {
        return f.name || this.labels[`field_${f.id}`] || f.id;
    }

    fieldById(id) {
        for (const s of tp.draft.screens) {
            const f = s.fields.find(x => x.id === id);
            if (f) return f;
        }
        return {};
    }

    whereOf(f) {
        const what = f.label ? format(this.labels.whereLabel, { label: f.label }) : this.labels.whereNoLabel;
        const extra = [];
        if (f.control === 'file' && !f.sel) extra.push(this.labels.dropOnly);
        if (f.control === 'file' && f.multiple) extra.push(this.labels.multiple);
        if (f.min) extra.push(format(this.labels.min, { n: f.min }));
        if (f.max) extra.push(format(this.labels.max, { n: f.max }));
        if (f.options?.length) extra.push(format(this.labels.options, { n: f.options.length }));
        return [what, ...extra].join(' · ');
    }
}
