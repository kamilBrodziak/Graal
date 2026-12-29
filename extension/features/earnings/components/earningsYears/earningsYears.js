// <g-earnings-years years={list} year={id}>: the year shown on Market › Sales and Models › Tips (both keep the one
// picked); nothing while there's only one.
import { Component, prop } from '../../../../core/ui/component/component.js';
import { view } from '../../earnings-data.js';

export class EarningsYears extends Component {
    years = prop([]);
    year = prop('');

    get several() {
        return this.years.length > 1;
    }

    get tabs() {
        return [{ id: '', label: this.labels.allYears }, ...this.years.map(y => ({ id: y, label: y }))];
    }

    pickYear(e) {
        view.year = e.detail;
    }
}
