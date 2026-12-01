// <g-preview-tabs active={id} onpick={handler}>: the preview's tabs – Printables, MakerWorld, the forum, and the
// description as HTML and as BBCode (template.js PREVIEWS); each says which language its site gets (Settings ›
// Languages). Picking one fires `pick` (detail: its id; the tab bar's own event). The model page's and the template
// page's preview.
import { Component, prop, format } from '../../../../core/ui/component/component.js';
import { langLabel } from '../../../../core/lang.js';
import { siteLang } from '../../../../app/state.js';
import { PREVIEWS } from '../../template.js';

export class PreviewTabs extends Component {
    static css = false;
    active = prop('printables');

    get tabs() {
        return PREVIEWS.map(p => ({ id: p.id, label: this.labels[`pv_${p.id}`], title: format(this.labels.inLang, { lang: langLabel(siteLang(p.site)) }) }));
    }
}
