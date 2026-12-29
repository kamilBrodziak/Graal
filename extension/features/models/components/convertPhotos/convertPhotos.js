// <g-convert-photos kind="models | sell" items={models} rev={rev}>: Convert to WebP for these models' or sale offers'
// photos – shown only while their setting allows WebP and some aren't yet (../../photo-convert.js). While it runs, the button stops it. rev:
// anything that changes when the photos may have.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { rs } from '../../../../app/reactive-state.js';
import { conv, countToConvert, convertPhotos } from '../../photo-convert.js';

export class ConvertPhotos extends Component {
    static css = false;
    kind = prop('models');
    items = prop([]);
    rev = prop(0);
    count = 0;
    asked = 0;

    get running() {
        return conv.running;
    }

    get shown() {
        return !conv.running && this.count > 0;
    }

    get text() {
        return format(this.labels.convert, { n: this.count });
    }

    get progress() {
        return conv.stop ? this.labels.stopping : format(this.labels.progress, { done: conv.done, all: conv.all });
    }

    get mode() {
        return rs.settings.photoEdits[this.kind];
    }

    get hint() {
        return this.labels[`hint_${this.mode}`];
    }

    connectedCallback() {
        this.watch(
            () => [this.mode, conv.rev, this.rev, this.items.map(x => x.id).join()].join('|'),
            () => this.recount(),
            { now: true }
        );
    }

    convert() {
        convertPhotos(this.kind, [...this.items]);
    }

    stop() {
        conv.stop = true;
    }

    async recount() {
        const asked = ++this.asked;
        const n = await countToConvert(this.kind, [...this.items]);
        if (asked === this.asked) this.count = n;
    }
}
