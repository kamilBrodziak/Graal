// <g-tip-jar>: the sidebar's "Tip" button, above ↻ Sync. It opens a short list of places to leave the author a tip;
// each opens in a new tab. The links are the author's own public tip pages (CLAUDE.md › Rules: the one exception to
// "no usernames in the repository"); one left out here isn't shown.
import { Component } from '../../../core/ui/component/component.js';

/** where a tip can go: `key` names its label (`site_<key>`, `sub_<key>`) */
const TIPS = [
    { key: 'buycoffee', url: 'https://buycoffee.to/sortirus' },
    { key: 'revolut', url: 'https://revolut.me/sortirus' },
    { key: 'paypal', url: 'https://www.paypal.com/donate/?hosted_button_id=J2YS7MREH8MU8' },
];

export class TipJar extends Component {
    static sheets = ['../foot.css'];

    get tips() {
        return TIPS.map(t => ({ ...t, name: this.labels[`site_${t.key}`], sub: this.labels[`sub_${t.key}`] }));
    }
}
