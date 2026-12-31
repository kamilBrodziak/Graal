// <g-capture-tools panel={p}>: the reader's tools in the capture panel's header – what reads the page when the site has
// a profile (it, else the default reader; or one of its layouts only), ↻ (read the page again), and ⋯ (<g-menu-button>): Why? (how the page was
// read), ⊘ Exclude (click a part of the page that isn't the order), the site profile (✎ Edit profile /
// ＋ Teach this site), Mixed currencies (a currency per line, for the shipping and the discount) and ↺ Reset (the
// panel's size and place).
import { Component, prop, format } from '../../../../core/ui/component/component.js';

export class CaptureTools extends Component {
    static sheets = ['../orders.css'];
    panel = prop();

    get hasProfile() {
        return !!this.panel.profile;
    }

    get modes() {
        const p = this.panel.profile;
        if (!p) return [];
        const L = this.labels;
        return [
            { value: 'auto', label: format(L.modeAuto, { name: p.name }) },
            { value: 'default', label: L.modeDefault },
            ...p.layouts.map((name, k) => ({ value: String(k), label: format(L.modeOnly, { name }) })),
        ];
    }

    get actions() {
        const L = this.labels;
        return [
            { key: 'why', name: this.panel.why ? L.hideWhy : L.why },
            { key: 'exclude', name: L.exclude },
            { key: 'profile', name: this.hasProfile ? L.editProfile : L.teachSite },
            ...(this.panel.editor ? [{ key: 'mixed', name: this.panel.editor.s.mixed ? L.mixedOff : L.mixedOn }] : []),
            { key: 'reset', name: L.reset },
        ];
    }

    setMode(e) {
        this.panel.hooks.setMode(e.currentTarget.value);
    }

    refresh() {
        this.panel.hooks.refresh();
    }

    act(e) {
        const h = this.panel.hooks;
        if (e.detail === 'why') this.panel.why = !this.panel.why;
        if (e.detail === 'exclude') h.exclude();
        if (e.detail === 'profile') h.editProfile();
        if (e.detail === 'mixed') this.panel.editor?.s.setMixed(!this.panel.editor.s.mixed);
        if (e.detail === 'reset') h.resetRect();
    }
}
