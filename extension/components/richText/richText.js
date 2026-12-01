// <g-rich-text html={text} look="pv printables">: HTML the app made itself (a description rendered from the template,
// a markdown line made safe by core/md.js) shown as it is – a template binding sets text, never markup. `look`: the
// classes of the box (app.css styles it: the preview's site looks). Never pass it what a page or a file brought in
// without escaping it first.
import { Component, prop } from '../../core/ui/component/component.js';

export class RichText extends Component {
    static css = false;
    html = prop('');
    look = prop('');
    shown = null;

    renderedCallback() {
        const box = this.refs.box;
        if (!box || this.shown === this.html) return;
        this.shown = this.html;
        box.innerHTML = this.html || '';
    }
}
