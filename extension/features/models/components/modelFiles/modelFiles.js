// <g-model-files>: the Files tab's folders – the model's folder (one of the models folder's, picked by itself when its
// name matches the game, or any folder with Browse…), its main version (photos, STL, the sliced 3MFs) and other file
// sets (e.g. Version 1.0). Reading the files fills Numbers (filament, bed, parts, plates, print settings) and the
// features; files that changed since they were read are read again by themselves when the model opens.
import { Component, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { toast, fmtDate } from '../../../../core/ui/dom.js';
import { matchFolder } from '../../../../core/text.js';
import { listEntries } from '../../../../core/data/store.js';
import { state, modelDir, setModelDir, modelsRootIsConfig } from '../../../../app/state.js';
import { scanFolder, suggestMain, analyze, filesSignature, filesChanges } from '../../files.js';
import { mp, changed, generateFeatures } from '../../model-data.js';

const OWN = '\u0000own';

export class ModelFiles extends Component {
    static sheets = ['../model.css'];
    mp = mp;
    rootDirs = [];
    notes = [];
    scan = null;
    /** the folder couldn't be read: { text, permission } */
    problem = null;
    progress = '';
    /** the game the folder was last looked for (a new model gets its folder once the game is picked) */

    get files() {
        return mp.model.files;
    }

    get game() {
        return mp.model.game || '';
    }

    get where() {
        if (this.files.folderRef) return this.labels.ownFolder;
        return state.modelsRoot ? format(this.labels.inRoot, { root: state.modelsRoot.name }) : '';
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

    get dirOptions() {
        const dirs = this.scan?.dirs || [];
        return [
            { id: '', label: this.labels.none, off: false },
            ...dirs.map(d => ({ id: d.name, label: format(d.sell ? this.labels.dirSell : this.labels.dir, { name: d.name, images: d.images, models: d.models }), off: d.sell })),
        ];
    }

    get threeMf() {
        const on = new Set(this.files.threeMf || []);
        return (this.scan?.threeMf || []).map(x => ({ id: x.name, name: x.name, sell: x.sell, on: on.has(x.name) }));
    }

    get sets() {
        return (this.files.extraSets || []).map((s, i) => {
            const on = new Set(s.threeMf || []);
            return { i, key: i, s, tmf: (this.scan?.threeMf || []).filter(x => !x.sell).map(x => ({ id: x.name, name: x.name, on: on.has(x.name) })) };
        });
    }

    get analysis() {
        const a = this.files.analysis;
        if (!a) return '';
        const parts = [format(this.labels.read, { date: fmtDate(a.at), n: (this.files.stlNames || []).length })];
        if (a.bed) parts.push(format(this.labels.biggest, { part: a.biggest, x: a.bed[0], y: a.bed[1] }));
        if (a.diagonal && a.bed && a.diagonal < a.bed[0]) parts.push(format(this.labels.diagonal, { n: a.diagonal }));
        if (a.rotated?.length) parts.push(format(this.labels.rotated, { parts: a.rotated.join(', ') }));
        if (a.printer) parts.push(format(this.labels.printer, { printer: a.printer }));
        return parts.join(' · ');
    }

    get warnings() {
        return (this.files.analysis?.warnings || []).map((w, i) => ({ key: i, text: w }));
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

    pickPhotos(e) {
        this.files.photosDir = e.currentTarget.value;
        this.files.photoOrder = [];
        this.files.photoEdits = {}; // (the other folder's photos; the copies stay there)
    }

    pickStl(e) {
        this.files.stlDir = e.currentTarget.value;
        this.reread();
    }

    toggle3mf(e, { t }) {
        const list = this.files.threeMf || (this.files.threeMf = []);
        if (e.currentTarget.checked) list.push(t.name);
        else list.splice(list.indexOf(t.name), 1);
        this.reread();
    }

    addSet() {
        (this.files.extraSets || (this.files.extraSets = [])).push({ name: '', photosDir: '', stlDir: '', threeMf: [] });
    }

    dropSet(e, { x }) {
        this.files.extraSets.splice(x.i, 1);
    }

    nameSet(e, { x }) {
        this.files.extraSets[x.i].name = e.currentTarget.value;
    }

    setDir(e, { x }) {
        this.files.extraSets[x.i][e.currentTarget.dataset.which] = e.currentTarget.value;
    }

    toggleSet3mf(e, { x, t }) {
        const s = this.files.extraSets[x.i];
        const list = s.threeMf || (s.threeMf = []);
        if (e.currentTarget.checked) list.push(t.name);
        else list.splice(list.indexOf(t.name), 1);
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
    async runAnalysis() {
        const f = this.files;
        if (!f.folder) return;
        try {
            const dir = await modelDir(toRaw(f));
            const r = await analyze(dir, toRaw(f), p => (this.progress = p));
            f.stlNames = r.stlNames;
            const prev = f.auto || {};
            const next = {
                bedX: r.bed?.[0],
                bedY: r.bed?.[1],
                parts: r.parts || '',
                plates: r.plates || '',
                printSettings: r.printSettings,
                // the sliced 3MFs' weight, else the estimate from the meshes ("≈", stats.filamentEstimated)
                filament: r.filamentGrams || r.filamentEstimate || '',
            };
            const st = mp.model.stats;
            for (const [k, v] of Object.entries(next)) {
                if (v === undefined || v === null || v === '') continue;
                const cur = st[k];
                if (!cur || cur === String(prev[k] ?? '')) st[k] = String(v);
            }
            if (st.filament === String(next.filament)) {
                if (!r.filamentGrams && r.filamentEstimate) st.filamentEstimated = true;
                else delete st.filamentEstimated;
            }
            f.auto = Object.fromEntries(Object.entries(next).map(([k, v]) => [k, v === undefined || v === null ? '' : String(v)]));
            f.analysis = {
                bed: r.bed,
                diagonal: r.diagonal,
                biggest: r.biggest,
                rotated: r.rotated || [],
                printer: r.printer,
                warnings: r.warnings,
                at: new Date().toISOString(),
                // the files as they were read: a page opened later notices what changed (checkChanged)
                sig: await filesSignature(dir, toRaw(f)),
            };
            if (!(mp.model.features || []).length && r.stlNames.length) generateFeatures();
            this.progress = '';
        } catch (err) {
            this.progress = '';
            toast(format(this.labels.cantRead, { error: err.message }), 'error');
        }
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
        if (!ch.any) return;
        const what = [
            ch.added.length && format(this.labels.nNew, { n: ch.added.length }),
            ch.changed.length && format(this.labels.nChanged, { n: ch.changed.length }),
            ch.removed.length && format(this.labels.nRemoved, { n: ch.removed.length }),
        ].filter(Boolean);
        toast(format(this.labels.filesChanged, { what: what.join(', ') }));
        await this.runAnalysis();
    }
}
