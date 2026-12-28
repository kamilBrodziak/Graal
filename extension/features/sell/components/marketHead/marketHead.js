// <g-market-head active="sell">: the top of the Market's two pages, Buy (#/buy: features/buy) and Sell (#/sell) – its name
// and the switch between them, there while both parts are turned on (Settings › Features).
import { Component, prop } from '../../../../core/ui/component/component.js';
import { features } from '../../../../app/reactive-state.js';

export class MarketHead extends Component {
    active = prop('');

    get both() {
        return features().buy && features().sell;
    }

    get tabs() {
        return ['buy', 'sell'].map(id => ({ id, label: this.labels[`side_${id}`] }));
    }

    pickTab(e) {
        location.hash = `#/${e.detail}`;
    }
}
