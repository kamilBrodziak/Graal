// <g-model-page>: a model (#/model/<id>, #/model/new) – its title with Upgrade (when its template isn't the latest),
// the language it's edited in, the Publish menu (each site in its own language) and ⋯ (Duplicate, Move to trash); the
// rail on the left (the tabs, the outline of the Description sections, Find a setting), where it's published with the
// site numbers, the form's tabs and the sticky preview. Every tab is drawn (the hidden ones too), so Find a setting
// sees them all.
import { Component, format } from '../../../../core/ui/component/component.js';
import { confirmModal, toast } from '../../../../core/ui/dom.js';
import { newId } from '../../../../core/id.js';
import { BASE, langLabel } from '../../../../core/lang.js';
import { currentVersion } from '../../../../core/text.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { latestTemplate, siteLang, trashModel } from '../../../../app/state.js';
import { modeFor } from '../../../publish/job.js';
import { publishedAt, siteUpdatedAt, modifiedAt, changedSincePublished } from '../../published.js';
import { mp, ui, openModel, setLang, publishTo, setWords, upgradeToLatest, template, siteName } from '../../model-data.js';

const SITES = ['printables', 'makerworld', 'forum'];
const DOT = { printables: 'var(--printables)', makerworld: 'var(--makerworld)', forum: 'var(--info)' };

export class ModelPage extends Component {
    static sheets = ['../page.css'];
    static css = false;
    mp = mp;
    ui = ui;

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
            ...(saved ? [{ key: 'duplicate', name: this.labels.duplicate, sub: this.labels.duplicateHint }] : []),
            ...(saved ? [{ key: 'trash', name: this.labels.trash, sub: this.labels.trashHint, danger: true }] : []),
        ];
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

    get outdated() {
        return mp.model.templateVersion !== latestTemplate().version;
    }

    get upgradeNote() {
        return format(this.labels.upgradeNote, { v: mp.model.templateVersion, latest: latestTemplate().version });
    }

    get upgradeLabel() {
        return format(this.labels.upgradeTo, { v: mp.model.templateVersion, latest: latestTemplate().version });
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
        setWords({
            enterTitle: this.labels.enterTitle,
            saved: this.labels.saved,
            cantSave: this.labels.cantSave,
            unsaved: this.labels.unsaved,
            leave: this.labels.leave,
            cantSaveTemplate: this.labels.cantSaveTemplate,
        });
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

    async more(e) {
        if (e.detail === 'duplicate') return this.duplicate();
        if (e.detail === 'trash') return this.trash();
    }

    upgrade() {
        toast(format(this.labels.upgraded, { v: upgradeToLatest() }));
    }

    /** A copy as a starting point for a new model (e.g. a Big Box edition): not published, no updates. */
    duplicate() {
        const c = structuredClone(JSON.parse(JSON.stringify(mp.model)));
        c.id = newId('new-');
        c.title = format(this.labels.copyTitle, { title: mp.model.title });
        c.published = { printables: null, makerworld: null };
        c.createdAt = c.updatedAt = new Date().toISOString();
        delete c.updatedLocal;
        c.updates = [];
        history.replaceState(null, '', '#/model/new');
        openModel(c, true);
    }

    async trash() {
        const ok = await confirmModal(format(this.labels.trashAsk, { title: mp.model.title }), { title: this.labels.trashTitle, ok: this.labels.trashOk });
        if (!ok) return;
        mp.dirty = false;
        await trashModel(mp.model.id);
        location.hash = '#/';
    }
}
