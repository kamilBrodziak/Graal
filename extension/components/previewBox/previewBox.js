// <g-preview-box what={text} dot="sdot printables" text={html} look="pv printables" code={bool} oncopytext={handler}>:
// a listing as a site would show it – a header (the site's dot, what it shows, Copy) over the body: `text` as the
// app's own HTML in the `look` box (core/ui/richText), or as code (HTML, BBCode) with `code`. Copy fires `copytext`:
// the page knows what to copy (rich HTML or BBCode). Its body scrolls inside the window's height.
import { Component, prop } from '../../core/ui/component/component.js';

export class PreviewBox extends Component {
    what = prop('');
    dot = prop('');
    text = prop('');
    look = prop('pv');
    code = prop(false);

    copy() {
        this.dispatch('copytext');
    }
}
