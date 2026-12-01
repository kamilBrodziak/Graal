// <g-model-features>: the What's included list – a feature per holder (name, what it holds; its STL files as chips you
// can detach), on / off, moved up / down; made from the STL names by themselves the first time the files are read,
// "Generate from STL names" adds holders for new files and keeps your edits; tick two or more to merge them.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toast } from '../../../../core/ui/dom.js';
import { BASE, LANGS, ownTr, setTr } from '../../../../core/lang.js';
import { prettyPartName } from '../../../../core/text.js';
import { newId } from '../../../../core/id.js';
import { mp, generateFeatures } from '../../model-data.js';

export class ModelFeatures extends Component {
    static sheets = ['../model.css'];
    sec = prop();
    mp = mp;
    selected = new Set();

    get list() {
        return mp.model.features || [];
    }

    get rows() {
        const n = this.list.length;
        return this.list.map((f, i) => ({
            key: f.id,
            f,
            i,
            cls: f.on === false ? 'feat off' : 'feat',
            picked: this.selected.has(f.id),
            on: f.on !== false,
            first: i === 0,
            last: i === n - 1,
            titleKey: `feat:${f.id}:title`,
            textKey: `feat:${f.id}:text`,
            parts: (f.parts || []).map(p => ({ key: p, name: prettyPartName(p), file: p })),
        }));
    }

    get noStl() {
        return !(mp.model.files.stlNames || []).length;
    }

    get generateHint() {
        return this.noStl ? this.labels.chooseStl : this.labels.generateHint;
    }

    get noMerge() {
        return this.selected.size < 2;
    }

    get mergeLabel() {
        return this.selected.size ? format(this.labels.mergeN, { n: this.selected.size }) : this.labels.merge;
    }

    get unassigned() {
        const used = new Set(this.list.flatMap(x => x.parts || []));
        const left = (mp.model.files.stlNames || []).filter(n => !used.has(n));
        return left.length ? { text: format(this.labels.unassigned, { n: left.length }), files: left.join('\n') } : null;
    }

    generate() {
        const n = generateFeatures();
        toast(n ? format(this.labels.added, { n }) : this.labels.covered);
    }

    addFeature() {
        mp.model.features = [...this.list, { id: newId('f'), title: '', text: '', parts: [], on: true }];
    }

    merge() {
        const fs = this.list;
        const sel = fs.filter(x => this.selected.has(x.id));
        if (sel.length < 2) return;
        const [first, ...rest] = sel;
        first.parts = [...new Set(sel.flatMap(x => x.parts || []))];
        first.text = sel
            .map(x => x.text)
            .filter(Boolean)
            .join(' ');
        for (const l of LANGS.filter(x => x.id !== BASE))
            setTr(
                first,
                'text',
                l.id,
                sel
                    .map(x => ownTr(x, 'text', l.id))
                    .filter(Boolean)
                    .join(' ')
            );
        mp.model.features = fs.filter(x => !rest.includes(x));
        this.selected = new Set();
    }

    pick(e, { r }) {
        const s = new Set(this.selected);
        if (e.currentTarget.checked) s.add(r.f.id);
        else s.delete(r.f.id);
        this.selected = s;
    }

    showIt(e, { r }) {
        r.f.on = e.detail;
    }

    moveUp(e, { r }) {
        const fs = this.list;
        fs.splice(r.i - 1, 0, fs.splice(r.i, 1)[0]);
    }

    moveDown(e, { r }) {
        const fs = this.list;
        fs.splice(r.i + 1, 0, fs.splice(r.i, 1)[0]);
    }

    dropFeature(e, { r }) {
        this.list.splice(r.i, 1);
    }

    detach(e, { r, p }) {
        r.f.parts = r.f.parts.filter(x => x !== p.file);
    }
}
