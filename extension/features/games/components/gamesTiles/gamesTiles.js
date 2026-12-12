// <g-games-tiles>: the cost tiles of a tab with prices – the most expensive game, the average, the total (on
// Universal upgrades: the same for the upgrades).
import { Component, format } from '../../../../core/ui/component/component.js';
import { extrasOf } from '../../bgg.js';
import { tabOf, view } from '../../view.js';
import { raw, itemCost, tabStats, money } from '../../games-data.js';

const tile = (id, k, v, s) => ({ id, k, v, s });

export class GamesTiles extends Component {
    get shown() {
        return tabOf().tiles;
    }

    get tiles() {
        const cur = view.currency;
        const l = this.labels;
        if (tabOf().universal) {
            const ups = extrasOf(raw(), null);
            const costs = ups.map(x => ({ x, c: itemCost(x, 'extra') })).filter(c => c.c);
            const total = costs.reduce((a, c) => a + c.c.total, 0);
            const top = costs.reduce((b, c) => (!b || c.c.total > b.c.total ? c : b), null);
            return [
                tile('top', l.mostExpensive, top ? money(top.c.total, cur) : '–', top ? top.x.name : ''),
                tile('average', l.average, costs.length ? money(total / costs.length, cur) : '–', format(l.ofPriced, { n: costs.length })),
                tile('total', l.total, money(total, cur), format(l.universalCount, { n: ups.length })),
            ];
        }
        const st = tabStats();
        return [
            tile('top', l.mostExpensiveGame, st.top ? money(st.top.total, cur) : '–', st.top ? st.top.game.name : l.withExpansions),
            tile('average', l.averageGame, st.priced ? money(st.average, cur) : '–', format(l.ofGamesPriced, { n: st.priced })),
            tile('total', l.total, money(st.total, cur), format(st.loose ? l.gamesAndLoose : l.gamesInTab, { n: st.games, loose: st.loose })),
        ];
    }
}
