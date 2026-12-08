// <g-popup>: a dropdown that keeps its own state, like <details>. Its children: the button that opens it
// (slot="trigger": a click toggles it, aria-expanded follows) and the menu (the default slot, shown while open). It
// closes on a click outside it, on Escape and on a click on anything inside marked data-close (a menu item that's
// done). On opening, an element inside marked autofocus gets the focus.
//
//   <g-popup><button slot="trigger">View</button><div class="menu">…<button data-close onclick={pick}>…</div></g-popup>
//
// Driven from code through a ref: this.refs.x.show() / hide() / toggle(), this.refs.x.open. A parent that needs to
// know (the column menus: the page works out only the open column's options) sets open={…} and keeps it in step from
// `toggle` (detail: open), fired whenever the popup opens or closes by itself. It draws nothing of its own
// (display: contents), so layout and the parent's styles stay as they are.
import { Component, prop } from '../../core/ui/component/component.js';

/** the popups on the page: one pair of document listeners serves them all */
const onPage = new Set();
let listening = false;

function listenOnce() {
    if (listening) return;
    listening = true;
    // capture: a click that a component stops on its way up still closes the others
    document.addEventListener(
        'click',
        e => {
            const path = e.composedPath();
            for (const p of onPage) if (p.open && !path.includes(p)) p.hide();
        },
        true
    );
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') for (const p of onPage) if (p.open) p.hide();
    });
}

export class Popup extends Component {
    open = prop(false);
    /** open when last drawn: focus moves in when it opens */
    wasOpen = false;

    connectedCallback() {
        onPage.add(this);
        listenOnce();
    }

    disconnectedCallback() {
        onPage.delete(this);
    }

    renderedCallback() {
        for (const t of this.querySelectorAll(':scope > [slot="trigger"]')) t.setAttribute('aria-expanded', String(!!this.open));
        if (this.open && !this.wasOpen) this.querySelector('[autofocus]')?.focus();
        this.wasOpen = !!this.open;
    }

    show() {
        this.setOpen(true);
    }

    hide() {
        this.setOpen(false);
    }

    toggle() {
        this.setOpen(!this.open);
    }

    setOpen(on) {
        if (!!this.open === on) return;
        this.open = on;
        this.dispatch('toggle', on);
    }

    /** a click in the menu on something marked data-close (between the click and this popup) */
    closeIfDone(e) {
        for (const n of e.composedPath()) {
            if (n === this) return;
            if (n.dataset && 'close' in n.dataset) return this.hide();
        }
    }
}
