// <g-posts-page>: the Posts page (#/stats/posts) – a month's or a year's summary: which one, what goes in it (bought,
// sold, played; this year and the next: what you're waiting for – one ticked alone makes a post of its own), prices or not,
// and the post itself (<g-post-view>). ../../posts-data.js.
import { Component } from '../../../../core/ui/component/component.js';
import { periodName } from '../../period.js';
import { view, period, periodList, parts, setPart, canPrice, showPrices, setPrices, playsUnread } from '../../posts-data.js';
import { rs } from '../../../../app/reactive-state.js';
import { bggSync, syncNote } from '../../../../app/bgg-sync.js';

export class PostsPage extends Component {
    static uses = { 'g-stats-head': '../../../stats/components/statsHead/statsHead.js' };
    view = view;

    get kinds() {
        return ['month', 'year'].map(id => ({ id, label: this.labels[`kind_${id}`] }));
    }

    get period() {
        return period();
    }

    get periods() {
        return periodList().map(id => ({ id, name: periodName(id, rs.settings.uiLanguage || 'en') }));
    }

    get parts() {
        return parts().map(p => ({ ...p, label: this.labels[`part_${p.id}`], cls: `sw-${p.id}` }));
    }

    get canPrice() {
        return canPrice();
    }

    get showPrices() {
        return showPrices();
    }

    /** Said while the plays weren't read: when Played is ticked, or can't be offered at all. */
    get noPlays() {
        const wanted = !bggSync() || this.parts.some(p => p.id === 'played' && p.on);
        return playsUnread() && wanted ? syncNote('played', this.labels.noPlays) : '';
    }

    pickKind(e) {
        view.kind = e.detail;
    }

    pickPeriod(e) {
        view.picked[view.kind] = e.currentTarget.value;
    }

    flipPart(e, { p }) {
        setPart(p.id, e.detail);
    }

    flipPrices(e) {
        setPrices(e.detail);
    }
}
