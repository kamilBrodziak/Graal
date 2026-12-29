// <g-import-page>: #/import – your published Printables models (and their MakerWorld twins) turned into models on the
// latest template, once, to set Graal up. The accounts and Fetch in the toolbar, tiles with what was found, search
// and filters, a row per listing (tick, the MakerWorld match and how sure it is, the model folder), and the import
// bar at the bottom. What it shares is ../../import-data.js.
import { Component, format } from '../../../../core/ui/component/component.js';
import { fmtDate } from '../../../../core/ui/dom.js';
import { norm } from '../../../../core/search.js';
import { imp, SURE, fetchListings, setMakerWorld, runImport } from '../../import-data.js';

const FILTERS = ['all', 'sure', 'check', 'none', 'imported'];
const matchOf = r => (!r.mw ? 'none' : r.score >= SURE ? 'sure' : 'check');

export class ImportPage extends Component {
    imp = imp;

    get fetched() {
        return Boolean(this.imp.rows);
    }

    get rows() {
        return this.imp.rows || [];
    }

    get fetchLabel() {
        return this.fetched ? this.labels.fetchAgain : this.labels.fetch;
    }

    get tiles() {
        const L = this.labels;
        const all = this.rows;
        const n = k => all.filter(r => matchOf(r) === k).length;
        const pct = k => (all.length ? (n(k) / all.length) * 100 : 0);
        return [
            { id: 'found', k: L.tileFound, v: all.length, s: format(L.tileFoundSub, { n: this.imp.mwAll.length }) },
            {
                id: 'matched',
                k: L.tileMatched,
                v: n('sure') + n('check'),
                s: format(L.tileMatchedSub, { sure: n('sure'), check: n('check'), none: n('none') }),
                bar: [
                    { w: pct('sure'), color: 'var(--color-success)', hint: L.f_sure },
                    { w: pct('check'), color: 'var(--color-warning)', hint: L.f_check },
                    { w: pct('none'), color: 'var(--color-border)', hint: L.f_none },
                ],
            },
            { id: 'imported', k: L.tileImported, v: all.filter(r => r.existing).length, s: L.tileImportedSub },
            { id: 'folders', k: L.tileFolders, v: all.filter(r => r.folder).length, s: format(L.tileFoldersSub, { n: all.filter(r => !r.folder).length }) },
        ];
    }

    get filters() {
        const count = id => (id === 'all' ? this.rows.length : id === 'imported' ? this.rows.filter(r => r.existing).length : this.rows.filter(r => matchOf(r) === id).length);
        return FILTERS.map(id => ({ id, label: this.labels[`f_${id}`], count: count(id) }));
    }

    get mwOptions() {
        return [{ id: '', label: this.labels.none }, ...this.imp.mwAll.map(x => ({ id: x.id, label: x.title }))];
    }

    get folderOptions() {
        return [{ id: '', label: this.labels.none }, ...this.imp.folders.map(f => ({ id: f, label: f }))];
    }

    get hasFolders() {
        return this.imp.folders.length > 0;
    }

    get shown() {
        const q = norm(this.imp.q || '');
        const f = this.imp.filter;
        return this.rows
            .filter(r => (f === 'all' ? true : f === 'imported' ? r.existing : matchOf(r) === f))
            .filter(r => !q || norm(r.p.title).includes(q))
            .map(r => ({
                key: r.p.id,
                r,
                title: r.p.title,
                url: r.p.url,
                thumb: r.p.imageUrl || '',
                dates: format(this.labels.dates, { published: fmtDate(r.p.firstPublish), updated: fmtDate(r.p.datePublished) }),
                mwId: r.mw?.id || '',
                pct: r.mw ? `${Math.round(r.score * 100)}%` : '',
                barStyle: `width: ${Math.round(r.score * 100)}%; background: var(--color-${matchOf(r) === 'sure' ? 'success' : 'warning'})`,
                hasMatch: Boolean(r.mw),
                state: r.existing ? this.labels.imported : this.labels.isNew,
                stateCls: r.existing ? 'badge accent' : 'badge',
                stateTitle: r.existing ? this.labels.importedTitle : '',
            }));
    }

    get allTicked() {
        return this.shown.length > 0 && this.shown.every(x => x.r.selected);
    }

    get selectedCount() {
        return this.rows.filter(r => r.selected).length;
    }

    get importLabel() {
        return format(this.labels.importN, { n: this.selectedCount });
    }

    get barText() {
        if (this.imp.busy && this.imp.progress) return format(this.labels.working, { what: this.imp.progress });
        if (this.imp.result) return format(this.labels.importedN, { n: this.imp.result });
        return this.labels.barHint;
    }

    get empty() {
        return this.fetched && !this.shown.length;
    }

    setPrintables(e) {
        this.imp.printablesId = e.currentTarget.value;
    }

    setMakerworld(e) {
        this.imp.makerworld = e.currentTarget.value;
    }

    fetchAll() {
        fetchListings();
    }

    search(e) {
        this.imp.q = e.currentTarget.value;
    }

    pickFilter(e) {
        this.imp.filter = e.detail;
    }

    tickAll(e) {
        const on = e.currentTarget.checked;
        for (const x of this.shown) x.r.selected = on;
    }

    tick(e, { x }) {
        x.r.selected = e.currentTarget.checked;
    }

    pickMakerworld(e, { x }) {
        setMakerWorld(x.r, e.currentTarget.value);
    }

    pickFolder(e, { x }) {
        x.r.folder = e.currentTarget.value;
    }

    importSelected() {
        runImport();
    }
}
