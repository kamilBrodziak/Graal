// <g-insert-files ins={insert}>: a model's files – the ones its page lists, and its own folder in the inserts folder
// (Settings › Folders): Save photos downloads its photos there; MakerWorld's 3MF downloads with your MakerWorld login;
// Printables lets only its own page download (Files page ↗), so Add files… copies what you downloaded (a ZIP is
// unpacked). Analyze reads them for the filament (a sliced 3MF's, else an estimate from the STLs).
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { state } from '../../../../app/state.js';
import { insertDir, savePhotos, downloadMakerworld, addFiles, filesIn, analyzeFiles } from '../../files.js';
import { densityOf } from '../../../filaments/filaments.js';
import { changed } from '../../inserts-data.js';

const size = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n ? `${Math.max(1, Math.round(n / 1024))} KB` : '');

export class InsertFiles extends Component {
    ins = prop();
    working = false;
    progress = '';
    error = '';
    /** the model files in its folder now */
    local = [];

    get siteFiles() {
        return (this.ins.files || []).map(f => ({ key: `${f.kind}:${f.id}:${f.name}`, kind: f.kind, name: f.name, size: size(f.size) }));
    }

    get hasRoot() {
        return !!state.insertsRoot;
    }

    get folderText() {
        return `${state.insertsRoot.name}/${this.ins.folder || this.labels.notYet}`;
    }

    get photosText() {
        const n = this.ins.saved?.images?.length || 0;
        const all = this.ins.images?.length || 0;
        return n && n >= all ? format(this.labels.photosSaved, { n }) : format(this.labels.savePhotos, { n: all });
    }

    get makerworld() {
        return this.ins.source === 'makerworld';
    }

    get printablesHint() {
        return this.ins.source === 'printables' && this.hasRoot;
    }

    get filesPage() {
        if (this.ins.source === 'printables') return `${this.ins.url.replace(/\/$/, '')}/files`;
        return this.ins.profileId ? `${this.ins.url}#profileId-${this.ins.profileId}` : this.ins.url;
    }

    get analysisText() {
        const a = this.ins.analysis;
        if (!a) return '';
        const g = a.grams ? format(a.estimated ? this.labels.gramsEstimated : this.labels.gramsRead, { g: a.grams }) : this.labels.noGrams;
        return [g, a.plates ? format(this.labels.plates, { n: a.plates }) : '', a.parts ? format(this.labels.parts, { n: a.parts }) : ''].filter(Boolean).join(' · ');
    }

    connectedCallback() {
        this.watch(
            () => this.ins?.id,
            () => this.readLocal(),
            { now: true }
        );
    }

    async savePhotos() {
        await this.run(async dir => {
            const n = await savePhotos(dir, this.ins, t => (this.progress = t));
            toast(format(this.labels.photosDone, { n }));
        });
    }

    async download() {
        await this.run(async dir => {
            try {
                const name = await downloadMakerworld(dir, this.ins, t => (this.progress = t));
                toast(format(this.labels.downloaded, { name }));
            } catch (e) {
                if (e.name !== 'NeedsLogin') throw e;
                this.error = e.message;
            }
        });
    }

    async addFiles() {
        let handles;
        try {
            handles = await showOpenFilePicker({ multiple: true, id: 'mg-insert-files' });
        } catch (e) {
            if (e.name !== 'AbortError') this.error = e.message;
            return;
        }
        const files = await Promise.all(handles.map(h => h.getFile()));
        await this.run(async dir => {
            const added = await addFiles(dir, this.ins, files);
            toast(format(this.labels.added, { n: added.length }));
        });
    }

    async analyze() {
        await this.run(async dir => {
            const a = await analyzeFiles(dir, t => (this.progress = t), densityOf(state.settings.filaments, this.ins));
            this.ins.analysis = { ...a, at: new Date().toISOString() };
            if (a.grams) {
                this.ins.grams = a.grams;
                this.ins.gramsOwn = true;
            }
            if (a.warnings.length) this.error = a.warnings.join('\n');
        });
    }

    /** A step on the insert's folder (made the first time; access asked again from this click when needed). */
    async run(step) {
        this.error = '';
        this.working = true;
        try {
            const dir = await insertDir(state.insertsRoot, this.ins, { create: true, ask: true });
            await step(dir);
            changed(this.ins);
            await this.readLocal();
        } catch (e) {
            this.error = e.message;
        } finally {
            this.working = false;
            this.progress = '';
        }
    }

    async readLocal() {
        try {
            this.local = this.ins?.folder && state.insertsRoot ? await filesIn(await insertDir(state.insertsRoot, this.ins)) : [];
        } catch {
            this.local = [];
        }
    }
}
