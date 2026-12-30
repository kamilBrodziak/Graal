// <g-slice-button items={models} rev={rev} retry>: Slice for these models' 3MFs that changed since they were last sliced (../../slicing.js);
// not there when none did. While it runs, the button says how far it is and stops it. retry: a model's own page – also
// tries again a file that couldn't be sliced. rev: anything that changes when the files may have.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { sl, countToSlice, sliceModels, startScript } from '../../slicing.js';

export class SliceButton extends Component {
    static css = false;
    items = prop([]);
    rev = prop('');
    retry = prop(false);
    sl = sl;
    count = 0;
    asked = 0;

    get shown() {
        return !sl.running && this.count > 0;
    }

    get text() {
        return this.retry ? this.labels.slice : format(this.labels.sliceAll, { n: this.count });
    }

    get needsClick() {
        return sl.running && sl.waiting === 'start';
    }

    get progress() {
        if (sl.stop) return this.labels.stopping;
        if (sl.waiting === 'keep') return this.labels.keep;
        if (sl.waiting === 'save') return this.labels.save;
        if (sl.waiting === 'paste') return this.labels.paste;
        if (sl.doing === 'presets') return this.labels.presets;
        if (sl.doing === 'update') return format(this.labels.updating, { done: sl.done, all: sl.all });
        return sl.all ? format(this.labels.progress, { done: sl.done, all: sl.all, now: sl.now }) : this.labels.starting;
    }

    get stopHint() {
        return sl.slow ? `${this.labels.stop}. ${this.labels.slow}` : this.labels.stop;
    }

    connectedCallback() {
        this.watch(
            () => [sl.running, sl.rev, this.retry, this.rev, this.items.map(x => x.id).join()].join('|'),
            () => this.recount(),
            { now: true }
        );
    }

    slice() {
        sliceModels([...this.items], { failed: !!this.retry });
    }

    start() {
        startScript();
    }

    stop() {
        sl.stop = true;
    }

    async recount() {
        const asked = ++this.asked;
        const n = await countToSlice([...this.items], { failed: !!this.retry });
        if (asked === this.asked) this.count = n;
    }
}
