// <g-slice-dialog script={text} presets>: before slicing starts a script on your computer – what it does, where its code is (and
// the code itself), and Slice (presets: reads your slicers' presets instead), Slice and don't ask again, or Cancel. Fires `answer` with "once", "always" or "" (Esc, ×,
// Cancel). kept: the script stays in the Graal folder (`folder`: its name). askToSlice() (../../slicing.js) puts it on the page.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { SLICERS } from '../../slicers.js';

/** The script's file in Graal's own folder. */
const PATH = 'features/slicing/slice.bat';

export class SliceDialog extends Component {
    script = prop('');
    presets = prop(false);
    kept = prop(false);
    folder = prop('');
    shown = false;
    path = PATH;
    onKey = null;

    /** The script in the version of Graal that's running. */
    get codeUrl() {
        return `${chrome.runtime.getManifest().homepage_url}/blob/v${chrome.runtime.getManifest().version}/extension/${PATH}`;
    }

    get heading() {
        return this.presets ? this.labels.headingPresets : this.labels.heading;
    }

    get why() {
        return this.presets ? this.labels.whyPresets : this.labels.why;
    }

    get onceText() {
        return this.presets ? this.labels.oncePresets : this.labels.once;
    }

    get alwaysText() {
        return this.presets ? this.labels.alwaysPresets : this.labels.always;
    }

    get points() {
        const { labels } = this;
        return (this.presets ? ['saves', 'finds', 'copies', 'shows', 'only'] : ['saves', 'finds', 'slices', 'cleans', 'only']).map(id => ({
            id,
            text: format((this.kept && labels[`kept_${id}`]) || labels[`does_${id}`], { folder: this.folder, slicers: Object.values(SLICERS).join(', ') }),
        }));
    }

    get showText() {
        return this.shown ? this.labels.hideCode : this.labels.showCode;
    }

    connectedCallback() {
        this.onKey = e => e.key === 'Escape' && this.cancel();
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.onKey);
    }

    cancel() {
        this.dispatch('answer', '');
    }

    toggleCode() {
        this.shown = !this.shown;
    }

    always() {
        this.dispatch('answer', 'always');
    }

    once() {
        this.dispatch('answer', 'once');
    }
}
