// <g-model-page>: a model (#/model/<id>, #/model/new) – its title, the language it's edited in, the Publish menu (each site in its own language) and ⋯ (Add a note, Duplicate, Move to trash), your private note under
// it (never published); the rail on the left (the tabs, the outline of the Description sections, Find a setting), where
// it's published on one line, the form's tabs and the sticky preview. Every tab is drawn (the hidden ones too), so Find a setting
// sees them all.
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal, toast } from '../../../../core/ui/dom.js';
import { newId } from '../../../../core/id.js';
import { BASE, langLabel } from '../../../../core/lang.js';
import { currentVersion } from '../../../../core/text.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { siteLang, trashModel } from '../../../../app/state.js';
import { modeFor } from '../../../publish/job.js';
import { publishedAt, siteUpdatedAt, modifiedAt, changedSincePublished } from '../../published.js';
import { mp, ui, openModel, setLang, publishTo, dropChanges, template, siteName } from '../../model-data.js';

const SITES = ['printables', 'makerworld', 'forum'];
const DOT = { printables: 'var(--color-printables)', makerworld: 'var(--color-makerworld)', forum: 'var(--color-info)' };

export class ModelPage extends Component {
    static sheets = ['../page.css'];
    mp = mp;
    ui = ui;
    /** you're in the note (empty too): it stays shown */
    inNote = false;
    /** asked for in ⋯: the field gets the focus */
    noteAsked = false;

    get model() {
        return mp.model;
    }

    get heading() {
        return mp.isNew && !mp.model.title ? this.labels.newModel : mp.model.title || this.labels.untitled;
    }

    get langHint() {
        return this.labels.textsIn;
    }

    get publishItems() {
        mp.rev;
        const m = mp.model;
        return SITES.map(site => {
            const p = m.published?.[site];
            const update = modeFor(site, m) === 'update';
            return {
                key: site,
                dot: DOT[site],
                name: format(update ? this.labels.updateOn : this.labels.publishTo, { site: siteName(site) }),
                sub: format(p?.url ? this.labels.lastOn : this.labels.notThere, { date: fmtDate(p?.updated || p?.date), lang: langLabel(siteLang(site)) }),
            };
        });
    }

    get moreItems() {
        const saved = !mp.model.id.startsWith('new-');
        return [
            ...(this.noteShown ? [] : [{ key: 'note', name: this.labels.addNote, sub: this.labels.noteHint }]),
            ...(saved ? [{ key: 'duplicate', name: this.labels.duplicate, sub: this.labels.duplicateHint }] : []),
            ...(saved ? [{ key: 'trash', name: this.labels.trash, sub: this.labels.trashHint, danger: true }] : []),
        ];
    }

    get noteShown() {
        return this.inNote || !!(mp.model.privateNotes || '').trim();
    }

    get facts() {
        const m = mp.model;
        const pub = publishedAt(m);
        const upd = siteUpdatedAt(m);
        return [
            [m.game, `v${currentVersion(m.updates)}`].filter(Boolean).join(' · '),
            pub
                ? format(this.labels.publishedOn, { date: fmtDate(pub) }) + (upd && upd !== pub ? format(this.labels.updatedOn, { date: fmtDate(upd) }) : '')
                : format(this.labels.createdOn, { date: fmtDate(m.createdAt) || '–' }),
            format(this.labels.modifiedOn, { date: fmtDate(modifiedAt(m)) || '–' }),
        ].filter(Boolean);
    }

    get changed() {
        return changedSincePublished(mp.model);
    }

    get translating() {
        return mp.lang !== BASE;
    }

    get langNote() {
        return format(this.labels.editingLang, { lang: langLabel(mp.lang) });
    }

    get isStats() {
        return ui.tab === 'stats';
    }

    get on() {
        return { [ui.tab]: true };
    }

    get sections() {
        mp.rev;
        return template().sections;
    }

    connectedCallback() {
        // leaving while a change isn't saved (a new model without a title, or still waiting to be saved) asks first
        window.__beforeLeave = () => !mp.dirty || confirm(this.labels.leave);
    }

    pickLang(e) {
        setLang(e.detail);
    }

    async publish(e) {
        const site = e.detail;
        try {
            const list = await publishTo(site);
            if (list.length) toast(format(list.length === 1 ? this.labels.notReadyOne : this.labels.notReady, { site: siteName(site), n: list.length }), 'error');
        } catch (err) {
            toast(format(this.labels.cantPrepare, { error: err.message }), 'error');
        }
    }

    openNote() {
        this.inNote = true;
    }

    setNote(e) {
        mp.model.privateNotes = e.currentTarget.value;
    }

    closeNote() {
        this.inNote = false;
        this.noteAsked = false;
    }

    async more(e) {
        if (e.detail === 'note') {
            this.inNote = true;
            this.noteAsked = true;
            return;
        }
        if (e.detail === 'duplicate') return this.duplicate();
        if (e.detail === 'trash') return this.trash();
    }

    /** A copy as a starting point for a new model (e.g. a Big Box edition): not published, no updates. */
    duplicate() {
        const c = structuredClone(JSON.parse(JSON.stringify(mp.model)));
        c.id = newId('new-');
        c.title = format(this.labels.copyTitle, { title: mp.model.title });
        c.published = { printables: null, makerworld: null };
        c.createdAt = c.updatedAt = new Date().toISOString();
        delete c.updatedLocal;
        delete c.tipCode; // its tips are counted apart
        c.updates = [];
        history.replaceState(null, '', '#/model/new');
        openModel(c, true);
    }

    async trash() {
        const ok = await confirmModal(format(this.labels.trashAsk, { title: mp.model.title }), { title: this.labels.trashTitle, ok: this.labels.trashOk });
        if (!ok) return;
        dropChanges();
        await trashModel(mp.model.id);
        location.hash = '#/';
    }
}
