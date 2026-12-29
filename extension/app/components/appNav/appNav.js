// <g-app-nav>: the sidebar's pages – an icon and a name each (narrow: the icon, its name on hover), the one shown marked,
// those of the parts turned off left out (Settings › Features). Models is your models, other people's and tips, Market the
// Buy, Sell and Sales pages (each opens the one you were on last); Settings counts the Log entries that want a look (the Log is in there). Narrow or wide:
// app/menu.js.
import { Component } from '../../../core/ui/component/component.js';
import { rs } from '../../reactive-state.js';
import { routeOn } from '../../features.js';
import { menu } from '../../menu.js';
import { waiting } from '../../../features/log/log-data.js';

/** `routes`: the item's pages (app/routes.js patterns); the first one turned on is where it goes. */
const ITEMS = [
    { id: 'games', routes: ['games'] },
    { id: 'library', icon: 'models', routes: ['', 'model/:id', 'plans', 'inserts', 'insert/:id', 'tips'] },
    { id: 'stats', routes: ['stats', 'stats/plays', 'stats/posts'] },
    { id: 'orders', routes: ['orders'] },
    { id: 'market', routes: ['buy', 'sell', 'sell/:id', 'sales'] },
    { id: 'templates', routes: ['templates', 'templates/model', 'templates/sell', 'templates/list', 'templates/month', 'templates/year', 'templates/want'] },
    { id: 'settings', routes: ['settings/:tab?', 'log', 'import'] },
];

export class AppNav extends Component {
    menu = menu;

    get items() {
        const on = route => routeOn(rs.settings, route);
        return ITEMS.filter(it => it.routes.some(on)).map(it => {
            const label = this.labels[it.id];
            const count = it.id === 'settings' ? waiting.n : 0;
            return {
                id: it.id,
                icon: it.icon || it.id,
                label,
                tip: menu.narrow ? label : '',
                href: this.hrefOf(it, on),
                cls: it.routes.includes(menu.page) ? 'active' : '',
                count,
            };
        });
    }

    get navCls() {
        return menu.narrow ? 'narrow' : '';
    }

    hrefOf(it, on) {
        const last = menu.last[it.id];
        const route = last !== undefined && on(last) ? last : it.routes.find(on);
        return `#/${route.replace(/\/:.*/, '')}`;
    }
}
