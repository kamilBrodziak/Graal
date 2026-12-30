// <g-filament-field obj={model} read={fn} onchange={handler}>: what a model, or someone else's insert, was printed
// with, from your filaments (Settings › Materials). `read` (async) gives the filaments its 3MF prints with: a row each –
// its grams (a sliced 3MF's), colour and name, a search of yours (the closest colours first, the preferred brand's before
// the others; the suggested one shown in it, grey), a button using that one, × taking it off. Others are added under them. `change`: they changed.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { toRaw } from '../../../../core/vendor/reactivity.js';
import { norm } from '../../../../core/search.js';
import { filamentName, grouped, pickFor, picksOf, rankFor, suggestions, swatchOf, usedKey } from '../../filaments.js';
import { myBrand, myFilaments, openSearch } from '../../filaments-data.js';

export class FilamentField extends Component {
    static sheets = ['../filaments.css'];
    obj = prop();
    read = prop(null);
    /** changes when the 3MF was read again */
    rev = prop('');
    used = [];
    usedFor = null;

    get picks() {
        return picksOf(this.obj);
    }

    /** What the 3MF prints with, each with yours that stands for it, or the one suggested. */
    get rows() {
        const mine = id => myFilaments().find(f => f.id === id);
        const pickOf = u => this.picks.find(p => p.from === usedKey(u) && mine(p.id));
        const open = this.used.filter(u => !pickOf(u));
        const suggested = suggestions(
            open,
            myFilaments(),
            myBrand(),
            this.picks.map(p => p.id)
        );
        return this.used.map(u => {
            const f = mine(pickOf(u)?.id);
            const s = f ? null : suggested.get(usedKey(u));
            return {
                key: usedKey(u),
                u,
                f,
                s,
                grams: u.grams ? format(this.labels.grams, { g: `${u.estimated ? '~' : ''}${Math.round(u.grams) || '<1'}` }) : '',
                swatch: swatchOf([u.color]),
                name: filamentName(u) || u.color,
                hint: [u.profile, u.color].filter(Boolean).join(' · '),
                note: u.painted ? this.labels.painted : '',
                value: f ? filamentName(f) : '',
                // the picked one's colour, or the suggested one's
                yours: swatchOf((f || s)?.colors),
                placeholder: s ? format(this.labels.maybe, { name: filamentName(s) }) : this.labels.look,
                find: q => this.search(u, q),
                useHint: s ? format(this.labels.useHint, { name: filamentName(s) }) : '',
            };
        });
    }

    get hasGrams() {
        return this.used.some(u => u.grams);
    }

    get gramsHint() {
        return this.used.some(u => u.estimated) ? this.labels.gramsEstimated : this.labels.gramsHint;
    }

    get rowsCls() {
        return this.hasGrams ? 'rows weighed' : 'rows';
    }

    /** Several suggested: one button for them all. */
    get canUseAll() {
        return this.rows.filter(r => r.s).length > 1;
    }

    /** The ones that stand for none of the 3MF's. */
    get others() {
        const keys = this.used.map(usedKey);
        return this.picks
            .filter(p => !keys.includes(p.from))
            .map(p => ({ p, f: myFilaments().find(f => f.id === p.id) }))
            .filter(x => x.f)
            .map(({ p, f }) => ({ key: `${p.from || ''}:${f.id}`, p, name: filamentName(f), swatch: swatchOf(f.colors), removeHint: format(this.labels.drop, { name: filamentName(f) }) }));
    }

    /** Yours that aren't picked, by brand and material. */
    get choices() {
        const on = this.picks.map(p => p.id);
        return grouped(myFilaments(), myBrand())
            .flatMap(b =>
                b.materials.map(m => ({ key: m.key, label: `${b.name} ${m.name}`.trim(), rows: m.filaments.filter(f => !on.includes(f.id)).map(f => ({ id: f.id, name: f.name || filamentName(f) })) }))
            )
            .filter(g => g.rows.length);
    }

    get none() {
        return !myFilaments().length;
    }

    connectedCallback() {
        this.watch(
            () => `${this.obj?.id}|${this.rev}`,
            () => this.readUsed(),
            { now: true }
        );
    }

    useAll() {
        const more = this.rows.filter(r => r.s).map(r => pickFor(toRaw(r.u), r.s.id));
        this.set([...this.picks, ...more]);
    }

    use(e, { r }) {
        this.pickRow(r, r.s.id);
    }

    choose(e, { r }) {
        this.pickRow(r, e.detail.id);
    }

    /** The search emptied: it's taken off; anything else typed without picking is dropped. */
    typed(e, { r }) {
        if (!e.detail.trim() && r.f) this.takeOff(e, { r });
        else e.currentTarget.resetField();
    }

    takeOff(e, { r }) {
        this.set(this.picks.filter(p => p.from !== r.key));
    }

    /** Settings › Materials, looking for one like it. */
    findOne(e, { r }) {
        openSearch(filamentName({ brand: myBrand() || r.u.brand, material: r.u.material }));
        location.hash = '#/settings/materials';
    }

    drop(e, { x }) {
        this.set(this.picks.filter(p => p !== x.p));
    }

    add(e) {
        const id = e.currentTarget.value;
        e.currentTarget.value = '';
        if (id) this.set([...this.picks, { id }]);
    }

    pickRow(r, id) {
        this.set([...this.picks.filter(p => p.from !== r.key), pickFor(toRaw(r.u), id)]);
    }

    /** Yours for one of the 3MF's: the likeliest first; typed words narrow them down. */
    search(u, q) {
        const now = this.rows.find(r => r.u === u)?.value;
        // the field still has its value: all of them, to pick another
        const words = q === now ? [] : norm(q).split(' ').filter(Boolean);
        return rankFor(toRaw(u), toRaw(myFilaments()), myBrand())
            .map(({ f }) => ({ id: f.id, name: filamentName(f), swatch: swatchOf(f.colors) }))
            .filter(x => words.every(w => norm(x.name).includes(w)));
    }

    set(picks) {
        if (picks.length) this.obj.filaments = picks.map(p => ({ ...toRaw(p) }));
        else delete this.obj.filaments;
        this.dispatch('change');
    }

    async readUsed() {
        const id = this.obj?.id;
        // (read again: the rows stay until it's done)
        if (this.usedFor !== id) this.used = [];
        this.usedFor = id;
        if (!this.read || !this.obj) return;
        try {
            const used = await this.read();
            if (this.obj?.id === id) this.used = used;
        } catch {
            // the folder isn't there or needs a click first: what's picked shows without the 3MF's rows
        }
    }
}
