// <g-bgg-credit>: "Powered by BGG", BGG's own logo linked to it, a footnote where BGG's data is shown (its API's terms
// ask for it, large enough to read): its light letters on the dark theme. In the app's shell (app.html) it's under the pages in PAGES; with `always` it's
// wherever it's put (Settings › Accounts).
import { Component, prop } from '../../../core/ui/component/component.js';
import { menu } from '../../menu.js';

const LOGO = {
    light: new URL('../../../icons/powered-by-bgg.svg', import.meta.url).href,
    dark: new URL('../../../icons/powered-by-bgg-reversed.svg', import.meta.url).href,
};
/** The pages showing BGG's data (app/routes.js patterns). */
const PAGES = ['games', 'model/:id', 'stats', 'stats/plays', 'stats/posts', 'buy', 'sell', 'sell/:id'];

export class BggCredit extends Component {
    always = prop(false);
    dark = false;
    system = matchMedia('(prefers-color-scheme: dark)');
    look = null;

    get shown() {
        return this.always || PAGES.includes(menu.page);
    }

    get logo() {
        return this.dark ? LOGO.dark : LOGO.light;
    }

    /** The theme shown: Settings › Look (core/ui/theme.js), else the system's; followed as either changes. */
    connectedCallback() {
        const root = document.documentElement;
        const read = () => (this.dark = root.dataset.theme ? root.dataset.theme === 'dark' : this.system.matches);
        this.look = new MutationObserver(read);
        this.look.observe(root, { attributeFilter: ['data-theme'] });
        this.system.onchange = read;
        read();
    }

    disconnectedCallback() {
        this.look?.disconnect();
        this.system.onchange = null;
    }
}
