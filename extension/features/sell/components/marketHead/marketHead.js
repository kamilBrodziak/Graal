// <g-market-head active="sell">: the top of the Market's pages – its name and the switch between Buy (#/buy: features/buy), Sell
// (#/sell) and Sales (#/sales: features/earnings); only the parts turned on have a tab (Settings › Features).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';

export class MarketHead extends Component {
    active = prop('');

    get tabs() {
        const f = features();
        return [f.buy && 'buy', f.sell && 'sell', f.sell && 'sales'].filter(Boolean).map(id => ({ id, label: this.labels[`side_${id}`] }));
    }

    get several() {
        return this.tabs.length > 1;
    }

    pickTab(e) {
        location.hash = `#/${e.detail}`;
    }
}
