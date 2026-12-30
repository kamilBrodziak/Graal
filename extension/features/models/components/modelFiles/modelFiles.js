// <g-model-files>: Files on the Files & numbers tab – the model's folder (one of the models folder's, picked by itself
// when its name matches the game, or any folder with ⋯ › Browse…), then its versions: the main one and others (e.g.
// Version 1.0), each a header with three pickers (photos, STL, 3MFs). ⋯ also reads the files again and compares them with
// the sites (<g-model-site-files>). Reading fills the numbers (filament, bed, parts, plates, print settings) and the
// features; files that changed since they were read are read again by themselves when the model opens.
import { Component, format, currentLanguage } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { toast, fmtDate } from '../../../../core/ui/dom.js';
import { matchFolder } from '../../../../core/text.js';
import { listEntries } from '../../../../core/data/store.js';
import { state, modelDir, setModelDir, modelsRootIsConfig } from '../../../../app/state.js';
import { scanFolder, suggestMain, analyze, filesSignature, filesChanges, readAs } from '../../files.js';
import { rs, features } from '../../../../app/reactive-state.js';
import { densityOf } from '../../../filaments/filaments.js';
import { applyAnalysis, needsSwitch, oldEstimate } from '../../analysis.js';
import { followSupports, putRight, supportsText, wrongLines } from '../../supports.js';
import { mp, template, changed, generateFeatures, savedQuietly } from '../../model-data.js';

const OWN = '\u0000own';

export class ModelFiles extends Component {
    static uses = {
        'g-model-site-files': '../modelSiteFiles/modelSiteFiles.js',
    };
    static sheets = ['../model.css'];
    mp = mp;
    rootDirs = [];
    notes = [];
    scan = null;
    /** the folder couldn't be read: { text, permission } */
    problem = null;
    progress = '';
    /** the version just added: its name gets the cursor */
    added = -1;

    get files() {
        return mp.model.files;
    }

    get game() {
        return mp.model.game || '';
    }

    get folderHint() {
        if (this.files.folderRef) return this.labels.ownFolder;
        return state.modelsRoot ? format(this.labels.inRoot, { root: state.modelsRoot.name }) : '';
    }

    get moreItems() {
        const { published } = mp.model;
        const items = [{ key: 'browse', name: this.labels.browse, sub: this.labels.browseHint }];
        if (this.files.folder) items.unshift({ key: 'reread', name: this.labels.reread, sub: this.labels.rereadHint });
        if (published?.printables?.url || published?.makerworld?.url) items.splice(1, 0, { key: 'compare', name: this.labels.compare, sub: this.labels.compareHint });
        return items;
    }

    get folderValue() {
        return this.files.folderRef ? OWN : this.files.folder || '';
    }

    get folderOptions() {
        const f = this.files;
        const opts = [{ id: '', label: this.rootDirs.length ? this.labels.chooseFolder : this.labels.useBrowse }, ...this.rootDirs.map(d => ({ id: d, label: d }))];
        if (f.folderRef) opts.push({ id: OWN, label: format(this.labels.ownOption, { folder: f.folder }) });
        else if (f.folder && !this.rootDirs.includes(f.folder)) opts.push({ id: f.folder, label: f.folder });
        return opts;
    }

    get photoDirs() {
        return this.dirsBy('images');
    }

    get stlDirs() {
        return this.dirsBy('models');
    }

    /** The main version, then the others (e.g. Version 1.0): what each takes its photos, STL and 3MFs from. */
    get versions() {
        const f = this.files;
        const row = (key, v, more) => {
            const on = new Set(v.threeMf || []);
            const names = [...on];
            return {
                key,
                photosDir: v.photosDir || '',
                stlDir: v.stlDir || '',
                tmfText: names.length > 1 ? format(this.labels.nMore, { name: names[0], n: names.length - 1 }) : names[0] || this.labels.none,
                tmfHint: names.join(', '),
                tmf: (this.scan?.threeMf || []).map(x => ({
                    id: x.name,
                    name: x.name,
                    sell: x.sell,
                    on: on.has(x.name),
                    cls: x.sell ? 'check sell' : 'check',
                    hint: x.sell ? this.labels.sellHint : '',
                })),
                ...more,
            };
        };
        return [row('main', f, { main: true }), ...(f.extraSets || []).map((s, i) => row(i, s, { i, name: s.name, fresh: i === this.added }))];
    }

    get analysis() {
        const a = this.files.analysis;
        if (!a) return '';
        const parts = [format(this.labels.read, { date: fmtDate(a.at), n: (this.files.stlNames || []).length })];
        if (a.bed) parts.push(format(this.labels.biggest, { part: a.biggest, x: a.bed[0], y: a.bed[1] }));
        if (a.diagonal && a.bed && a.diagonal < a.bed[0]) parts.push(format(this.labels.diagonal, { n: a.diagonal }));
        if (a.rotated?.length) parts.push(format(this.labels.rotated, { parts: a.rotated.join(', ') }));
        if (a.supports) parts.push(format(this.labels.supports, { what: a.supports.on ? supportsText(a.supports, currentLanguage()) : this.labels.supportsNone }));
        if (a.printer) parts.push(format(this.labels.printer, { printer: a.printer }));
        return parts.join(' · ');
    }

    get warnings() {
        return (this.files.analysis?.warnings || []).map((w, i) => ({ key: i, text: w }));
    }

    /** The description says no supports while the 3MF prints with them. */
    get supportsWrong() {
        return wrongLines(mp.model, template()).length > 0;
    }

    get checkText() {
        return format(this.labels.fileCheck, { n: this.warnings.length });
    }

    connectedCallback() {
        // on opening, and when the game changes while no folder is picked yet (the folder matching it is found)
        this.watch(
            () => this.game,
            (game, old) => {
                if (old === undefined || !this.files.folder) this.load();
            },
            { now: true }
        );
    }

    async pickFolder(e) {
        const v = e.currentTarget.value;
        if (v === OWN) return;
        this.files.folder = v;
        delete this.files.folderRef;
        this.resetFiles();
        await this.fillScan(true);
    }

    async browse() {
        try {
            const d = await showDirectoryPicker({ id: 'mg-model', ...(state.modelsRoot ? { startIn: state.modelsRoot } : {}) });
            await setModelDir(toRaw(this.files), d);
            this.resetFiles();
            changed();
            await this.fillScan(true);
        } catch (err) {
            if (err.name !== 'AbortError') toast(err.message, 'error');
        }
    }

    async allow() {
        try {
            await modelDir(toRaw(this.files), true);
            await this.fillScan(false);
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    more(e) {
        if (e.detail === 'reread') this.reread();
        else if (e.detail === 'compare') this.refs.sites.compare();
        else this.browse();
    }

    pickPhotos(e, { v }) {
        this.filesOf(v).photosDir = e.currentTarget.value;
        if (!v.main) return;
        this.files.photoOrder = [];
        this.files.photoEdits = {}; // (the other folder's photos; the copies stay there)
    }

    pickStl(e, { v }) {
        this.filesOf(v).stlDir = e.currentTarget.value;
        if (v.main) this.reread();
    }

    toggle3mf(e, { v, t }) {
        const f = this.filesOf(v);
        const list = f.threeMf || (f.threeMf = []);
        if (e.currentTarget.checked) list.push(t.name);
        else list.splice(list.indexOf(t.name), 1);
        if (v.main) this.reread();
    }

    addSet() {
        const sets = this.files.extraSets || (this.files.extraSets = []);
        this.added = sets.length;
        sets.push({ name: '', photosDir: '', stlDir: '', threeMf: [] });
    }

    dropSet(e, { v }) {
        this.files.extraSets.splice(v.i, 1);
        this.added = -1;
    }

    nameSet(e, { v }) {
        this.files.extraSets[v.i].name = e.currentTarget.value;
    }

    /** Where a version keeps its choices: the main one in the model's files, the others in their set. */
    filesOf(v) {
        return v.main ? this.files : this.files.extraSets[v.i];
    }

    /** The folders to pick from, with how many `what` ("images", "models") each has. */
    dirsBy(what) {
        return [
            { id: '', label: this.labels.none, off: false },
            ...(this.scan?.dirs || []).map(d => ({ id: d.name, label: format(d.sell ? this.labels.dirSell : this.labels.dir, { name: d.name, n: d[what] }), off: d.sell })),
        ];
    }

    reread() {
        return this.runAnalysis();
    }

    /** The models folder's folders, the auto-picked folder, the folder's contents, then files that changed. */
    async load() {
        const f = this.files;
        const notes = [];
        let dirs = [];
        if (state.modelsRoot) {
            try {
                if (await modelsRootIsConfig()) notes.push(this.labels.rootIsConfig);
                else {
                    // e.g. D:\3dPrints\_Graal inside D:\3dPrints: not a model folder
                    const cfg = state.rootHandle && (await state.modelsRoot.resolve(state.rootHandle));
                    dirs = (await listEntries(state.modelsRoot)).dirs.map(d => d.name).filter(n => !(cfg?.length === 1 && cfg[0] === n));
                }
            } catch (err) {
                notes.push(format(this.labels.cantReadRoot, { error: err.message }));
            }
        }
        this.rootDirs = dirs;
        this.notes = notes.map((text, key) => ({ key, text }));
        // no folder yet: the one in the models folder that matches the game, when it's unambiguous
        let picked = '';
        if (!f.folder && mp.model.game && dirs.length) {
            picked = matchFolder([mp.model.game, mp.model.bggId && state.bgg.items[mp.model.bggId]?.name].filter(Boolean), dirs) || '';
            if (picked) {
                f.folder = picked;
                delete f.folderRef;
                this.resetFiles();
            }
        }
        if (picked) toast(format(this.labels.autoPicked, { folder: picked }));
        await this.fillScan(!!picked);
        await this.checkChanged();
    }

    resetFiles() {
        Object.assign(this.files, { photosDir: '', stlDir: '', threeMf: [], extraSets: [], photoOrder: [], photoExcluded: [], photoEdits: {} });
    }

    async fillScan(autoPick) {
        this.scan = null;
        this.problem = null;
        const f = this.files;
        if (!f.folder) return;
        try {
            this.scan = await scanFolder(await modelDir(toRaw(f)));
        } catch (err) {
            this.problem = { text: err.name === 'NeedsPermission' ? err.message : format(this.labels.cantOpen, { folder: f.folder, error: err.message }), permission: err.name === 'NeedsPermission' };
            return;
        }
        if (autoPick) {
            Object.assign(f, suggestMain(this.scan));
            await this.runAnalysis();
        }
    }

    /** Reads the files: numbers you typed stay (a number changes only while it's still what was read last time). */
    async runAnalysis({ quiet = false } = {}) {
        const f = this.files;
        if (!f.folder) return;
        try {
            const dir = await modelDir(toRaw(f));
            const on = features().slicing;
            const r = await analyze(dir, readAs(toRaw(f), on), p => (this.progress = p), densityOf(rs.settings.filaments, mp.model));
            const sig = await filesSignature(dir, toRaw(f));
            applyAnalysis(mp.model, r, sig, on);
            followSupports(mp.model, toRaw(template()));
            if (quiet) savedQuietly();
            if (!(mp.model.features || []).length && r.stlNames.length) generateFeatures();
            this.progress = '';
        } catch (err) {
            this.progress = '';
            toast(format(this.labels.cantRead, { error: err.message }), 'error');
        }
    }

    fixSupports() {
        putRight(mp.model, toRaw(template()));
    }

    /** Once per visit: files added, changed or removed since they were read are read again by themselves. */
    async checkChanged() {
        const f = this.files;
        if (mp.filesChecked || !f.folder || !f.analysis) return;
        mp.filesChecked = true;
        let ch;
        try {
            ch = filesChanges(f.analysis.sig || null, await filesSignature(await modelDir(toRaw(f)), toRaw(f)), f.stlNames || []);
        } catch {
            return; // the folder needs a click to allow access: "Re-read files" does it
        }
        // worked out the way older versions did, or with Slicing turned the other way since: again, without a word (it isn't your edit: "last modified" stays)
        if (!ch.any) return oldEstimate(mp.model) || needsSwitch(mp.model, features().slicing) ? this.runAnalysis({ quiet: true }) : undefined;
        const what = [
            ch.added.length && format(this.labels.nNew, { n: ch.added.length }),
            ch.changed.length && format(this.labels.nChanged, { n: ch.changed.length }),
            ch.removed.length && format(this.labels.nRemoved, { n: ch.removed.length }),
        ].filter(Boolean);
        toast(format(this.labels.filesChanged, { what: what.join(', ') }));
        await this.runAnalysis();
    }
}
